const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const pool = require('../db');
const supabase = require('../supabase');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

function toApi(s) {
  return {
    salonName: s.salon_name,
    logoUrl: s.logo_url,
    theme: s.theme,
    notificationsEnabled: s.notifications_enabled,
    ownerEmail: s.owner_email || '',
    telegramConnected: !!s.telegram_chat_id,
    dailyReportEnabled: s.daily_report_enabled,
    dailyReportTime: String(s.daily_report_time).slice(0, 5),
    mustChangePassword: s.must_change_password,
  };
}

// Settings vancho
router.get('/', async (req, res) => {
  const r = await pool.query('select * from salon_settings where id = $1', [req.user.salonId]);
  if (!r.rows[0]) return res.status(404).json({ error: 'Salon malyu nahi' });
  res.json(toApi(r.rows[0]));
});

// Settings save karo
router.put('/', async (req, res) => {
  try {
    const b = req.body;
    const name = (b.salonName || '').trim();
    if (!name) return res.status(400).json({ error: 'Salon nu naam khali na hoy' });
    if (!['light', 'dark'].includes(b.theme)) {
      return res.status(400).json({ error: 'Theme light ke dark hovi joiye' });
    }
    const email = (b.ownerEmail || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Owner nu email address khotu chhe' });
    }
    if (!/^\d{2}:\d{2}$/.test(b.dailyReportTime || '')) {
      return res.status(400).json({ error: 'Time khotu chhe' });
    }
    const r = await pool.query(
      `update salon_settings set
         salon_name = $1, theme = $2, notifications_enabled = $3,
         owner_email = $4, daily_report_enabled = $5, daily_report_time = $6
       where id = $7 returning *`,
      [name, b.theme, !!b.notificationsEnabled, email || null,
       !!b.dailyReportEnabled, b.dailyReportTime, req.user.salonId]
    );
    res.json(toApi(r.rows[0]));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/telegram/link', async (req, res) => {
  try {
    const code = crypto.randomBytes(12).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
    if (code.length !== 10) return res.status(500).json({ error: 'Telegram link no thayu' });
    const r = await pool.query(
      `update salon_settings
       set telegram_link_code = $1, telegram_link_expires = now() + interval '15 minutes'
       where id = $2 returning id`,
      [code, req.user.salonId]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Salon malyu nahi' });
    const username = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim();
    if (!username) return res.status(500).json({ error: 'Telegram bot username set nathi' });
    res.json({
      url: `https://t.me/${username}?start=${code}`,
      expiresInMinutes: 15,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Telegram link banavi na shakayu' });
  }
});

router.post('/telegram/disconnect', async (req, res) => {
  try {
    await pool.query(
      `update salon_settings
       set telegram_chat_id = null, telegram_link_code = null, telegram_link_expires = null
       where id = $1`,
      [req.user.salonId]
    );
    res.json({ ok: true, telegramConnected: false });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Telegram jodan kadhi na shakayu' });
  }
});

// Logo upload
router.post('/logo', (req, res) => {
  upload.single('logo')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: 'Photo 2MB thi nano joiye' });
    try {
      const file = req.file;
      if (!file || !EXT[file.mimetype]) {
        return res.status(400).json({ error: 'Sirf PNG, JPG ke WEBP photo nakho' });
      }
      const path = `logo/logo-${Date.now()}.${EXT[file.mimetype]}`;
      const { error } = await supabase.storage
        .from('salon-files')
        .upload(path, file.buffer, { contentType: file.mimetype, upsert: true });
      if (error) throw error;

      const { data } = supabase.storage.from('salon-files').getPublicUrl(path);
      await pool.query('update salon_settings set logo_url = $1 where id = $2', [
        data.publicUrl, req.user.salonId,
      ]);
      res.json({ logoUrl: data.publicUrl });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Logo upload na thayo' });
    }
  });
});

module.exports = router;