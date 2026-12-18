const express = require('express');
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

function parseForm(req, res, next) {
  upload.single('photo')(req, res, (err) => {
    if (err) return res.status(400).json({ error: 'Photo 2MB thi nano joiye' });
    next();
  });
}

function toApi(s) {
  return {
    id: s.id,
    name: s.name,
    phone: s.phone || '',
    address: s.address || '',
    photoUrl: s.photo_url,
  };
}

function validate(body) {
  const name = (body.name || '').trim();
  if (!name) return { error: 'Staff nu naam nakho' };
  const phone = (body.phone || '').replace(/[\s-]/g, '');
  if (phone && !/^\+?[0-9]{10,15}$/.test(phone)) {
    return { error: 'Phone number khotu chhe (10 thi 15 ank)' };
  }
  return {
    name,
    phone: phone || null,
    address: (body.address || '').trim() || null,
  };
}

async function uploadPhoto(file) {
  if (!EXT[file.mimetype]) {
    const e = new Error('Sirf PNG, JPG ke WEBP photo nakho');
    e.code = 'BAD_TYPE';
    throw e;
  }
  const path = `staff/staff-${Date.now()}-${Math.floor(Math.random() * 1e6)}.${EXT[file.mimetype]}`;
  const { error } = await supabase.storage
    .from('salon-files')
    .upload(path, file.buffer, { contentType: file.mimetype });
  if (error) throw error;
  return supabase.storage.from('salon-files').getPublicUrl(path).data.publicUrl;
}

function fail(res, e) {
  if (e.code === 'BAD_TYPE') return res.status(400).json({ error: e.message });
  console.error(e);
  res.status(500).json({ error: 'Server error' });
}

// Badha active staff
router.get('/', async (req, res) => {
  try {
    const r = await pool.query('select * from staff where is_active = true order by name');
    res.json(r.rows.map(toApi));
  } catch (e) {
    fail(res, e);
  }
});

// Navo staff
router.post('/', parseForm, async (req, res) => {
  try {
    const v = validate(req.body);
    if (v.error) return res.status(400).json({ error: v.error });
    const photoUrl = req.file ? await uploadPhoto(req.file) : null;
    const r = await pool.query(
      'insert into staff (name, phone, address, photo_url) values ($1,$2,$3,$4) returning *',
      [v.name, v.phone, v.address, photoUrl]
    );
    res.status(201).json(toApi(r.rows[0]));
  } catch (e) {
    fail(res, e);
  }
});

// Staff badlo
router.put('/:id', parseForm, async (req, res) => {
  try {
    const v = validate(req.body);
    if (v.error) return res.status(400).json({ error: v.error });
    const photoUrl = req.file ? await uploadPhoto(req.file) : null;
    const r = await pool.query(
      `update staff set name = $1, phone = $2, address = $3,
         photo_url = coalesce($4, photo_url)
       where id = $5 and is_active = true returning *`,
      [v.name, v.phone, v.address, photoUrl, req.params.id]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Staff malyo nahi' });
    res.json(toApi(r.rows[0]));
  } catch (e) {
    fail(res, e);
  }
});

// Staff delete (list ma thi chhupai jashe, data bills ma rahe chhe)
router.delete('/:id', async (req, res) => {
  try {
    const r = await pool.query(
      'update staff set is_active = false where id = $1 and is_active = true returning id',
      [req.params.id]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Staff malyo nahi' });
    res.json({ ok: true });
  } catch (e) {
    fail(res, e);
  }
});

module.exports = router;