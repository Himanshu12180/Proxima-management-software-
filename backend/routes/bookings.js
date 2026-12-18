const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');
const { onBookingCreated, onBookingStatusChanged } = require('../bookingNotify');
const { buildIcs } = require('../ics');

const router = express.Router();
router.use(auth);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// India no atyar no samay (server kyay hoy to pan)
function nowIST() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const g = (t) => parts.find((p) => p.type === t).value;
  const hour = g('hour') === '24' ? '00' : g('hour');
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${hour}:${g('minute')}` };
}

function serverError(res, e) {
  console.error(e);
  res.status(500).json({ error: 'Server error' });
}

// Service suggestions
router.get('/services', async (req, res) => {
  try {
    const r = await pool.query('select name, default_price from services order by name');
    res.json(r.rows.map((s) => ({ name: s.name, defaultPrice: Number(s.default_price) })));
  } catch (e) {
    serverError(res, e);
  }
});

// Aa staff nu aa divas na booked time
router.get('/slots', async (req, res) => {
  try {
    const { date, staffId } = req.query;
    if (!DATE_RE.test(date || '') || !Number(staffId)) return res.json([]);
    const r = await pool.query(
      `select to_char(booking_time, 'HH24:MI') as t from bookings
       where booking_date = $1 and staff_id = $2 and status <> 'cancelled'`,
      [date, Number(staffId)]
    );
    res.json(r.rows.map((x) => x.t));
  } catch (e) {
    serverError(res, e);
  }
});

// Aa mahina na darek divas na booking counts
router.get('/calendar', async (req, res) => {
  try {
    const match = MONTH_RE.exec(req.query.month || '');
    if (!match || Number(match[1]) < 1 || Number(match[2]) < 1 || Number(match[2]) > 12) {
      return res.status(400).json({ error: 'Month YYYY-MM format ma nakho' });
    }
    const result = await pool.query(
      `with days as (
         select generate_series(
           $1::date,
           ($1::date + interval '1 month' - interval '1 day')::date,
           interval '1 day'
         )::date as date
       ), counts as (
         select booking_date,
                count(*) filter (where status = 'booked')::int as booked,
                count(*) filter (where status = 'completed')::int as completed,
                count(*) filter (where status = 'cancelled')::int as cancelled
         from bookings
         where booking_date >= $1::date and booking_date < $1::date + interval '1 month'
         group by booking_date
       )
       select to_char(days.date, 'YYYY-MM-DD') as date,
              coalesce(counts.booked, 0)::int as booked,
              coalesce(counts.completed, 0)::int as completed,
              coalesce(counts.cancelled, 0)::int as cancelled
       from days
       left join counts on counts.booking_date = days.date
       order by days.date`,
      [`${match[1]}-${match[2]}-01`]
    );
    res.json(result.rows);
  } catch (e) {
    serverError(res, e);
  }
});

// Aa divas na badha bookings
router.get('/', async (req, res) => {
  try {
    const date = DATE_RE.test(req.query.date || '') ? req.query.date : nowIST().date;
    const r = await pool.query(
      `select b.id, b.booking_date, to_char(b.booking_time, 'HH24:MI') as booking_time,
              b.status, b.notes, c.name as client_name, c.phone as client_phone, c.email as client_email,
              s.id as staff_id, s.name as staff_name,
              coalesce(
                json_agg(json_build_object('serviceName', i.service_name, 'price', i.price) order by i.id)
                filter (where i.id is not null), '[]') as items
       from bookings b
       left join clients c on c.id = b.client_id
       left join staff s on s.id = b.staff_id
       left join booking_items i on i.booking_id = b.id
       where b.booking_date = $1
       group by b.id, c.id, s.id
       order by b.booking_time`,
      [date]
    );
    res.json(
      r.rows.map((b) => ({
        id: b.id,
        date: b.booking_date,
        time: b.booking_time,
        status: b.status,
        notes: b.notes || '',
        clientName: b.client_name,
        clientPhone: b.client_phone,
        clientEmail: b.client_email || '',
        staffId: b.staff_id,
        staffName: b.staff_name,
        items: b.items,
      }))
    );
  } catch (e) {
    serverError(res, e);
  }
});

// Navu booking
router.post('/', async (req, res) => {
  const b = req.body;
  const clientName = (b.clientName || '').trim();
  const phone = (b.clientPhone || '').replace(/[\s-]/g, '');
  const clientEmail = typeof b.clientEmail === 'string'
    ? b.clientEmail.trim().toLowerCase().slice(0, 120)
    : '';
  if (clientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
    return res.status(400).json({ error: 'Client no email address khoto chhe' });
  }
  const staffId = Number(b.staffId);
  const items = (Array.isArray(b.items) ? b.items : [])
    .map((i) => ({ name: String(i.serviceName || '').trim(), price: Number(i.price) }))
    .filter((i) => i.name);

  if (!clientName) return res.status(400).json({ error: 'Client nu naam nakho' });
  if (!/^\+?[0-9]{10,15}$/.test(phone)) {
    return res.status(400).json({ error: 'Client no phone number khoto chhe (10 thi 15 ank)' });
  }
  if (!Number.isInteger(staffId) || staffId <= 0) {
    return res.status(400).json({ error: 'Staff pasand karo' });
  }
  if (!DATE_RE.test(b.date || '') || !TIME_RE.test(b.time || '')) {
    return res.status(400).json({ error: 'Date ane time pasand karo' });
  }
  if (items.length === 0) return res.status(400).json({ error: 'Ochha ma ochhi ek service nakho' });
  if (items.some((i) => !Number.isFinite(i.price) || i.price < 0)) {
    return res.status(400).json({ error: 'Service no price khoto chhe' });
  }
  const now = nowIST();
  if (b.date < now.date || (b.date === now.date && b.time <= now.time)) {
    return res.status(400).json({ error: 'Pachhla samay nu booking na thay' });
  }

  const db = await pool.connect();
  try {
    await db.query('begin');

    const st = await db.query('select id from staff where id = $1 and is_active = true', [staffId]);
    if (!st.rows[0]) {
      await db.query('rollback');
      return res.status(400).json({ error: 'Staff malyo nahi' });
    }

    let clientId;
    const c = await db.query('select id from clients where phone = $1 limit 1', [phone]);
    if (c.rows[0]) {
      clientId = c.rows[0].id;
      await db.query(
        `update clients set name = $1,
         email = case when $2 <> '' then $2 else email end
         where id = $3`,
        [clientName, clientEmail, clientId]
      );
    } else {
      const n = await db.query(
        'insert into clients (name, phone, email) values ($1, $2, $3) returning id',
        [clientName, phone, clientEmail || null]
      );
      clientId = n.rows[0].id;
    }

    const bk = await db.query(
      `insert into bookings (client_id, staff_id, booking_date, booking_time, notes)
       values ($1, $2, $3, $4, $5) returning id`,
      [clientId, staffId, b.date, b.time, (b.notes || '').trim() || null]
    );

    for (const i of items) {
      await db.query(
        'insert into booking_items (booking_id, service_name, price) values ($1, $2, $3)',
        [bk.rows[0].id, i.name, i.price]
      );
      // Service yaad rakho (suggestion mate), chhella vaparela price sathe
      await db.query(
        `insert into services (name, default_price) values ($1, $2)
         on conflict (name) do update set default_price = excluded.default_price`,
        [i.name, i.price]
      );
    }

    await db.query('commit');
    onBookingCreated(bk.rows[0].id); // Owner notification + reminders (background ma)
    res.status(201).json({ id: bk.rows[0].id });
  } catch (e) {
    await db.query('rollback').catch(() => {});
    if (e.code === '23505') {
      return res.status(409).json({ error: 'Aa time e aa staff pehla thi booked chhe' });
    }
    serverError(res, e);
  } finally {
    db.release();
  }
});

// Status badlo (booked / completed / cancelled)
router.patch('/:id/status', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;
    if (!['booked', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Status khoto chhe' });
    }

    const current = await pool.query(
      `select status, booking_date, to_char(booking_time, 'HH24:MI') as booking_time
       from bookings where id = $1`,
      [id]
    );
    const prev = current.rows[0];
    if (!prev) return res.status(404).json({ error: 'Booking malyu nahi' });

    if (status === 'booked') {
      const now = nowIST();
      const bookingDate = String(prev.booking_date).slice(0, 10);
      if (bookingDate < now.date || (bookingDate === now.date && prev.booking_time <= now.time)) {
        return res.status(400).json({ error: 'Pachhla samay nu booking pachu chalu na thay' });
      }
    }

    await pool.query('update bookings set status = $1 where id = $2', [status, id]);

    if (prev.status !== status) {
      onBookingStatusChanged(id, status); // cancel/restore message + reminders (background ma)
    }
    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23505') {
      return res.status(409).json({ error: 'Aa time e aa staff pehla thi booked chhe' });
    }
    serverError(res, e);
  }
});

// Calendar file (.ics)
router.get('/:id/ics', async (req, res) => {
  try {
    const f = await buildIcs(Number(req.params.id));
    if (!f) return res.status(404).json({ error: 'Booking malyu nahi' });
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
    res.send(f.content);
  } catch (e) {
    serverError(res, e);
  }
});

module.exports = router;