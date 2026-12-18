const express = require('express');
const jwt = require('jsonwebtoken');
const { buildIcs } = require('../ics');

const router = express.Router();

router.get('/:token', async (req, res) => {
  try {
    const p = jwt.verify(req.params.token, process.env.JWT_SECRET + '-ics');
    if (p.p !== 'ics') throw new Error('bad');
    const f = await buildIcs(Number(p.bookingId));
    if (!f) return res.status(404).send('Booking malyu nahi');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
    res.send(f.content);
  } catch {
    res.status(404).send('Link khoto chhe ke pura thai gayo chhe');
  }
});

module.exports = router;