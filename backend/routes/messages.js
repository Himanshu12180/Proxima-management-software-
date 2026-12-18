const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');
const { sendMessage, getSettings } = require('../messaging');

const router = express.Router();
router.use(auth);

router.get('/', async (req, res) => {
  try {
    const [logs, pend] = await Promise.all([
      pool.query(
        `select id, phone, channel, recipient, message_type, status, error, sent_at
         from message_log order by id desc limit 50`),
      pool.query("select count(*)::int as n from reminders where status = 'pending'"),
    ]);
    res.json({
      pendingReminders: pend.rows[0].n,
      logs: logs.rows.map((l) => ({
        id: l.id, phone: l.phone, channel: l.channel || 'telegram', recipient: l.recipient, type: l.message_type,
        status: l.status, error: l.error || '', at: l.sent_at,
      })),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/', async (req, res) => {
  try {
    const requestedIds = req.body && req.body.ids;
    if (!Array.isArray(requestedIds) || requestedIds.length === 0 || requestedIds.length > 500) {
      return res.status(400).json({ error: 'Delete karva mate 1 thi 500 message logs pasand karo' });
    }
    const ids = requestedIds.map(Number);
    if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
      return res.status(400).json({ error: 'Message log id khoto chhe' });
    }
    const uniqueIds = [...new Set(ids)];
    const result = await pool.query(
      'delete from message_log where id = any($1::bigint[]) returning id',
      [uniqueIds]
    );
    res.json({
      ok: true,
      deletedCount: result.rowCount,
      deletedIds: result.rows.map((row) => row.id),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Message logs delete na thaya' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Message log id khoto chhe' });
    }
    const result = await pool.query('delete from message_log where id = $1 returning id', [id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Message log malyo nahi' });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Message log delete na thayo' });
  }
});

router.post('/test', async (req, res) => {
  try {
    const s = await getSettings();
    if (!s || !s.telegram_chat_id) {
      return res.status(400).json({ error: 'Pehla Settings ma Telegram jodo' });
    }
    const r = await sendMessage({
      body: `Test message: ${s.salon_name} app thi Telegram barobar chale chhe.`,
      type: 'test',
      recipient: 'owner',
      channel: 'telegram',
    });
    if (!r.ok) return res.status(502).json({ error: 'Message na gayo: ' + r.error });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;