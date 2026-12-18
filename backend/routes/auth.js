const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const pool = require('../db');
const auth = require('../middleware/auth');
const { sendMessage } = require('../messaging');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Ghana vadhu prayas. 15 minute pachi try karo.' },
});
const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Ghana vadhu prayas. 15 minute pachi try karo.' },
});
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { error: 'Ghana vadhu prayas. 15 minute pachi try karo.' },
});

function makeToken(salon) {
  return jwt.sign({ salonId: salon.id }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

// Login
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { salonName, password } = req.body;
    if (!salonName || !password) {
      return res.status(400).json({ error: 'Salon nu naam ane password nakho' });
    }
    const r = await pool.query(
      'select * from salon_settings where lower(salon_name) = lower($1) limit 1',
      [salonName.trim()]
    );
    const salon = r.rows[0];
    const ok = salon && (await bcrypt.compare(password, salon.password_hash || ''));
    if (!ok) return res.status(401).json({ error: 'Salon nu naam ke password khotu chhe' });

    res.json({
      token: makeToken(salon),
      mustChangePassword: salon.must_change_password,
      salon: { name: salon.salon_name, logo: salon.logo_url, theme: salon.theme },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Password badlo
router.post('/change-password', auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Navo password ochha ma ochha 8 akshar no rakho' });
    }
    const r = await pool.query('select * from salon_settings where id = $1', [req.user.salonId]);
    const salon = r.rows[0];
    if (!salon || !(await bcrypt.compare(currentPassword || '', salon.password_hash))) {
      return res.status(401).json({ error: 'Jooni password khoti chhe' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await pool.query(
      'update salon_settings set password_hash = $1, must_change_password = false where id = $2',
      [hash, salon.id]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Hu koun chhu
router.get('/me', auth, async (req, res) => {
  try {
    const r = await pool.query(
      'select salon_name, logo_url, theme, must_change_password from salon_settings where id = $1',
      [req.user.salonId]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Salon malyu nahi' });
    const s = r.rows[0];
    res.json({ name: s.salon_name, logo: s.logo_url, theme: s.theme, mustChangePassword: s.must_change_password });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Step 1: OTP Telegram ke email par moklo
router.post('/forgot-password', forgotLimiter, async (req, res) => {
  try {
    const salonName = (req.body.salonName || '').trim();
    const channel = req.body.channel === 'email' ? 'email' : 'telegram';
    if (!salonName) return res.status(400).json({ error: 'Salon nu naam nakho' });

    const r = await pool.query(
      `select id, owner_email, telegram_chat_id from salon_settings
       where lower(salon_name) = lower($1) limit 1`,
      [salonName]
    );
    const salon = r.rows[0];
    const dest = salon ? (channel === 'email' ? salon.owner_email : salon.telegram_chat_id) : null;

    if (dest) {
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      const hash = await bcrypt.hash(code, 10);
      await pool.query('update password_resets set used = true where salon_id = $1 and used = false', [salon.id]);
      await pool.query(
        `insert into password_resets (salon_id, code_hash, expires_at)
         values ($1, $2, now() + interval '10 minutes')`,
        [salon.id, hash]
      );
      const text = `Salon App OTP: ${code}. Aa 10 minute mate j valid chhe. Koi ne share na karo.`;
      if (channel === 'email') {
        await sendMessage({
          to: dest,
          body: text + '\n\nTame na maangyo hoy to aa email ignore karo.',
          subject: 'Password reset OTP',
          type: 'otp',
          recipient: 'owner',
          redact: true,
          channel: 'email',
        });
      } else {
        const sent = await sendMessage({
          body: text, type: 'otp', recipient: 'owner', redact: true, channel: 'telegram',
        });
        if (!sent.ok) console.error('Forgot password OTP Telegram:', sent.error);
      }
    }
    // Hamesha sarkho jawab (salon chhe ke nahi te na khule)
    res.json({ ok: true });
  } catch (e) {
    console.error('Forgot password:', e.message);
    res.json({ ok: true });
  }
});

// Step 2: OTP check karo ane navo password rakho
router.post('/reset-password', resetLimiter, async (req, res) => {
  try {
    const salonName = (req.body.salonName || '').trim();
    const code = String(req.body.code || '').trim();
    const newPassword = req.body.newPassword || '';

    if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'OTP 6 ank no hovo joiye' });
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Navo password ochha ma ochha 8 akshar no rakho' });
    }
    const bad = { error: 'OTP khoto chhe ke pura thai gayo chhe' };

    const s = await pool.query(
      'select id from salon_settings where lower(salon_name) = lower($1) limit 1', [salonName]
    );
    if (!s.rows[0]) return res.status(400).json(bad);

    const pr = await pool.query(
      `select * from password_resets
       where salon_id = $1 and used = false and expires_at > now()
       order by id desc limit 1`,
      [s.rows[0].id]
    );
    const reset = pr.rows[0];
    if (!reset) return res.status(400).json(bad);

    if (reset.attempts >= 5) {
      await pool.query('update password_resets set used = true where id = $1', [reset.id]);
      return res.status(400).json({ error: 'Ghana khota prayas. Navo OTP mangavo.' });
    }
    if (!(await bcrypt.compare(code, reset.code_hash))) {
      await pool.query('update password_resets set attempts = attempts + 1 where id = $1', [reset.id]);
      return res.status(400).json(bad);
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await pool.query(
      'update salon_settings set password_hash = $1, must_change_password = false where id = $2',
      [hash, s.rows[0].id]
    );
    await pool.query('update password_resets set used = true where id = $1', [reset.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;