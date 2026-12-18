require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const scheduler = require('./scheduler');
const { startPolling } = require('./telegram');

const app = express();

// Render jevi service ni pachhal chale tyare sacho client IP malva mate (rate limit mate jaruri)
app.set('trust proxy', 1);

// Sirf tamari frontend site ne chhut (live ma FRONTEND_URL set karo). Local ma khali hoy to badha ne chhut.
const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return cb(null, true);
      }
      cb(new Error('CORS: aa site ne chhut nathi'));
    },
  })
);
app.use(express.json());

// Public (login vagar)
app.use('/api/public/ics', require('./routes/publicIcs'));
app.use('/api/public', require('./routes/public'));
app.use('/api/auth', require('./routes/auth'));

// Login jaruri
app.use('/api/messages', require('./routes/messages'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/staff', require('./routes/staff'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/revenue', require('./routes/revenue'));
app.use('/api/dashboard', require('./routes/dashboard'));

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('select 1 from salon_settings limit 1');
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

const port = process.env.PORT || 5000;

async function runMigration() {
  const file = path.join(__dirname, 'migrations', '20261216_add_owner_email.sql');
  let sql;
  try {
    sql = await fs.readFile(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') {
      console.warn('Migration file malyi nahi, skip kari:', file);
      return;
    }
    throw e;
  }
  await pool.query(sql);
}

async function startServer() {
  try {
    await runMigration();
  } catch (error) {
    console.error('Database migration failed:', error);
    await pool.end();
    process.exitCode = 1;
    return;
  }

  app.listen(port, () => {
    console.log('Server chalu: http://localhost:' + port);
    scheduler.start();
    startPolling();
  });
}

startServer();