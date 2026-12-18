require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const scheduler = require('./scheduler');
const { startPolling } = require('./telegram');

const app = express();
app.use(cors());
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

async function startServer() {
  try {
    const migration = await fs.readFile(
      path.join(__dirname, 'migrations', '20261216_add_owner_email.sql'),
      'utf8'
    );
    await pool.query(migration);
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