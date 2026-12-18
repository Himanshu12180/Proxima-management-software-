const express = require('express');
const pool = require('../db');

const router = express.Router();

router.get('/branding', async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  try {
    const result = await pool.query(
      'select logo_url from salon_settings order by id limit 1'
    );
    res.json({ logoUrl: result.rows[0] ? result.rows[0].logo_url : null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
