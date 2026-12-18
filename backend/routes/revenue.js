const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');
const { todayIST } = require('../utils/time');

const router = express.Router();
router.use(auth);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MODES = ['cash', 'card', 'online'];
const getDate = (q) => (DATE_RE.test(q || '') ? q : todayIST());
const cents = (n) => Math.round(Number(n) * 100);
const r2 = (n) => Math.round(Number(n) * 100) / 100;

function serverError(res, e) {
  console.error(e);
  res.status(500).json({ error: 'Server error' });
}

// ---------- Summary ----------
router.get('/summary', async (req, res) => {
  try {
    const date = getDate(req.query.date);
    const [bills, pay, exp, out] = await Promise.all([
      pool.query(
        `select count(*)::int as cnt, coalesce(sum(total),0) as billed,
                coalesce(sum(total - paid),0) as pending
         from bills where bill_date = $1`, [date]),
      pool.query(
        'select mode, coalesce(sum(amount),0) as amt from payments where paid_on = $1 group by mode', [date]),
      pool.query('select coalesce(sum(amount),0) as amt from expenses where expense_date = $1', [date]),
      pool.query('select coalesce(sum(total - paid),0) as amt from bills where total > paid'),
    ]);
    const collected = { cash: 0, card: 0, online: 0 };
    pay.rows.forEach((r) => { collected[r.mode] = r2(r.amt); });
    const collectedTotal = r2(collected.cash + collected.card + collected.online);
    const expenses = r2(exp.rows[0].amt);
    res.json({
      date,
      billCount: bills.rows[0].cnt,
      billed: r2(bills.rows[0].billed),
      pendingToday: r2(bills.rows[0].pending),
      totalPending: r2(out.rows[0].amt),
      collected: { ...collected, total: collectedTotal },
      expenses,
      net: r2(collectedTotal - expenses),
    });
  } catch (e) {
    serverError(res, e);
  }
});

// ---------- Staff-wise ----------
router.get('/staff', async (req, res) => {
  try {
    const date = getDate(req.query.date);
    const [t, sv] = await Promise.all([
      pool.query(
        `select s.id, s.name, count(b.id)::int as bill_count, coalesce(sum(b.total),0) as total
         from bills b join staff s on s.id = b.staff_id
         where b.bill_date = $1 group by s.id, s.name order by total desc`, [date]),
      pool.query(
        `select b.staff_id, i.service_name, count(*)::int as n
         from bill_items i join bills b on b.id = i.bill_id
         where b.bill_date = $1 group by b.staff_id, i.service_name order by n desc`, [date]),
    ]);
    res.json(
      t.rows.map((r) => ({
        id: r.id,
        name: r.name,
        billCount: r.bill_count,
        total: r2(r.total),
        services: sv.rows
          .filter((x) => x.staff_id === r.id)
          .map((x) => ({ name: x.service_name, count: x.n })),
      }))
    );
  } catch (e) {
    serverError(res, e);
  }
});

// ---------- Bills ----------
router.get('/bills', async (req, res) => {
  try {
    const date = getDate(req.query.date);
    const r = await pool.query(
      `select b.id, b.total, b.paid, c.name as client_name, c.phone as client_phone, s.name as staff_name,
        (select coalesce(json_agg(json_build_object('serviceName', service_name, 'price', price) order by id), '[]')
           from bill_items where bill_id = b.id) as items,
        (select coalesce(json_agg(json_build_object('amount', amount, 'mode', mode, 'paidOn', paid_on) order by id), '[]')
           from payments where bill_id = b.id) as payments
       from bills b
       left join clients c on c.id = b.client_id
       left join staff s on s.id = b.staff_id
       where b.bill_date = $1
       order by b.id desc`, [date]);
    res.json(
      r.rows.map((b) => ({
        id: b.id,
        total: r2(b.total),
        paid: r2(b.paid),
        pending: r2(Number(b.total) - Number(b.paid)),
        clientName: b.client_name,
        clientPhone: b.client_phone,
        staffName: b.staff_name,
        items: b.items,
        payments: b.payments,
      }))
    );
  } catch (e) {
    serverError(res, e);
  }
});

// Bill vagar na bookings (prefill mate)
router.get('/unbilled', async (req, res) => {
  try {
    const date = getDate(req.query.date);
    const r = await pool.query(
      `select b.id, to_char(b.booking_time, 'HH24:MI') as t, b.staff_id,
              c.name as client_name, c.phone as client_phone,
        (select coalesce(json_agg(json_build_object('serviceName', service_name, 'price', price) order by id), '[]')
           from booking_items where booking_id = b.id) as items
       from bookings b
       left join clients c on c.id = b.client_id
       where b.booking_date = $1 and b.status in ('booked', 'completed')
         and not exists (select 1 from bills where booking_id = b.id)
       order by b.booking_time`, [date]);
    res.json(
      r.rows.map((b) => ({
        id: b.id, time: b.t, staffId: b.staff_id,
        clientName: b.client_name, clientPhone: b.client_phone, items: b.items,
      }))
    );
  } catch (e) {
    serverError(res, e);
  }
});

// Navu bill
router.post('/bills', async (req, res) => {
  const b = req.body;
  const clientName = (b.clientName || '').trim();
  const phone = (b.clientPhone || '').replace(/[\s-]/g, '');
  const staffId = Number(b.staffId);
  const bookingId = b.bookingId ? Number(b.bookingId) : null;
  const date = DATE_RE.test(b.date || '') ? b.date : todayIST();
  const items = (Array.isArray(b.items) ? b.items : [])
    .map((i) => ({ name: String(i.serviceName || '').trim(), price: Number(i.price) }))
    .filter((i) => i.name);
  const paid = b.paid === undefined || b.paid === null || b.paid === '' ? 0 : Number(b.paid);

  if (!clientName) return res.status(400).json({ error: 'Client nu naam nakho' });
  if (phone && !/^\+?[0-9]{10,15}$/.test(phone)) {
    return res.status(400).json({ error: 'Phone number khoto chhe (10 thi 15 ank)' });
  }
  if (!Number.isInteger(staffId) || staffId <= 0) return res.status(400).json({ error: 'Staff pasand karo' });
  if (date > todayIST()) return res.status(400).json({ error: 'Bill ni date aaj thi aagal na hoy' });
  if (items.length === 0) return res.status(400).json({ error: 'Ochha ma ochhi ek service nakho' });
  if (items.some((i) => !Number.isFinite(i.price) || i.price < 0)) {
    return res.status(400).json({ error: 'Service no price khoto chhe' });
  }
  const total = r2(items.reduce((t, i) => t + i.price, 0));
  if (total <= 0) return res.status(400).json({ error: 'Total 0 thi vadhu hovu joiye' });
  if (!Number.isFinite(paid) || paid < 0 || cents(paid) > cents(total)) {
    return res.status(400).json({ error: 'Jama rakam total thi vadhu na hoy' });
  }
  if (paid > 0 && !MODES.includes(b.mode)) {
    return res.status(400).json({ error: 'Payment mode pasand karo (cash / card / online)' });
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
    if (phone) {
      const c = await db.query('select id from clients where phone = $1 limit 1', [phone]);
      if (c.rows[0]) {
        clientId = c.rows[0].id;
        await db.query('update clients set name = $1 where id = $2', [clientName, clientId]);
      }
    }
    if (!clientId) {
      const n = await db.query('insert into clients (name, phone) values ($1, $2) returning id', [
        clientName, phone || null,
      ]);
      clientId = n.rows[0].id;
    }

    if (bookingId) {
      const bk = await db.query('select id from bookings where id = $1', [bookingId]);
      if (!bk.rows[0]) {
        await db.query('rollback');
        return res.status(400).json({ error: 'Booking malyu nahi' });
      }
    }

    const bill = await db.query(
      `insert into bills (booking_id, client_id, staff_id, total, paid, bill_date)
       values ($1, $2, $3, $4, $5, $6) returning id`,
      [bookingId, clientId, staffId, total, paid, date]
    );
    const billId = bill.rows[0].id;

    for (const i of items) {
      await db.query('insert into bill_items (bill_id, service_name, price) values ($1, $2, $3)', [
        billId, i.name, i.price,
      ]);
      await db.query(
        `insert into services (name, default_price) values ($1, $2)
         on conflict (name) do update set default_price = excluded.default_price`,
        [i.name, i.price]
      );
    }

    if (paid > 0) {
      await db.query('insert into payments (bill_id, amount, mode, paid_on) values ($1, $2, $3, $4)', [
        billId, paid, b.mode, date,
      ]);
    }
    if (bookingId) await db.query("update bookings set status = 'completed' where id = $1", [bookingId]);

    await db.query('commit');
    res.status(201).json({ id: billId });
  } catch (e) {
    await db.query('rollback').catch(() => {});
    if (e.code === '23505') {
      return res.status(409).json({ error: 'Aa booking nu bill pehla thi banyu chhe' });
    }
    serverError(res, e);
  } finally {
    db.release();
  }
});

// Udhar bill ma baki rakam jama karo
router.post('/bills/:id/payments', async (req, res) => {
  const id = Number(req.params.id);
  const amount = Number(req.body.amount);
  const mode = req.body.mode;
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Rakam khoti chhe' });
  if (!MODES.includes(mode)) return res.status(400).json({ error: 'Payment mode pasand karo' });

  const db = await pool.connect();
  try {
    await db.query('begin');
    const r = await db.query('select total, paid from bills where id = $1 for update', [id]);
    if (!r.rows[0]) {
      await db.query('rollback');
      return res.status(404).json({ error: 'Bill malyu nahi' });
    }
    const remaining = cents(r.rows[0].total) - cents(r.rows[0].paid);
    if (remaining <= 0) {
      await db.query('rollback');
      return res.status(400).json({ error: 'Aa bill pehla thi pura jama chhe' });
    }
    if (cents(amount) > remaining) {
      await db.query('rollback');
      return res.status(400).json({ error: 'Rakam baki rakam thi vadhu chhe' });
    }
    await db.query('insert into payments (bill_id, amount, mode, paid_on) values ($1, $2, $3, $4)', [
      id, r2(amount), mode, todayIST(),
    ]);
    await db.query(
      `update bills set paid = (select coalesce(sum(amount),0) from payments where bill_id = $1) where id = $1`,
      [id]
    );
    await db.query('commit');
    res.json({ ok: true });
  } catch (e) {
    await db.query('rollback').catch(() => {});
    serverError(res, e);
  } finally {
    db.release();
  }
});

// Bill delete
router.delete('/bills/:id', async (req, res) => {
  try {
    const r = await pool.query('delete from bills where id = $1 returning id', [Number(req.params.id)]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Bill malyu nahi' });
    res.json({ ok: true });
  } catch (e) {
    serverError(res, e);
  }
});

// ---------- Expenses (sirf owner ne) ----------
router.get('/expenses', async (req, res) => {
  try {
    const date = getDate(req.query.date);
    const r = await pool.query(
      'select id, amount, note from expenses where expense_date = $1 order by id desc', [date]);
    res.json(r.rows.map((x) => ({ id: x.id, amount: r2(x.amount), note: x.note || '' })));
  } catch (e) {
    serverError(res, e);
  }
});

router.post('/expenses', async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    const note = (req.body.note || '').trim();
    const date = DATE_RE.test(req.body.date || '') ? req.body.date : todayIST();
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
      return res.status(400).json({ error: 'Kharch ni rakam khoti chhe' });
    }
    if (date > todayIST()) return res.status(400).json({ error: 'Date aaj thi aagal na hoy' });
    await pool.query('insert into expenses (expense_date, amount, note) values ($1, $2, $3)', [
      date, r2(amount), note || null,
    ]);
    res.status(201).json({ ok: true });
  } catch (e) {
    serverError(res, e);
  }
});

router.delete('/expenses/:id', async (req, res) => {
  try {
    const r = await pool.query('delete from expenses where id = $1 returning id', [Number(req.params.id)]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Kharch malyo nahi' });
    res.json({ ok: true });
  } catch (e) {
    serverError(res, e);
  }
});

// ---------- Calendar (mahina nu) ----------
router.get('/calendar', async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : todayIST().slice(0, 7);
    const r = await pool.query(
      `with d as (
         select generate_series($1::date, ($1::date + interval '1 month')::date - 1, interval '1 day')::date as day
       )
       select to_char(day, 'YYYY-MM-DD') as date,
         (select count(*)::int from bills where bill_date = day) as bill_count,
         coalesce((select sum(total) from bills where bill_date = day), 0) as billed,
         coalesce((select sum(total - paid) from bills where bill_date = day), 0) as pending,
         coalesce((select sum(amount) from payments where paid_on = day), 0) as collected,
         coalesce((select sum(amount) from expenses where expense_date = day), 0) as expenses
       from d order by day`,
      [month + '-01']
    );
    res.json(
      r.rows.map((x) => ({
        date: x.date,
        billCount: x.bill_count,
        billed: r2(x.billed),
        pending: r2(x.pending),
        collected: r2(x.collected),
        expenses: r2(x.expenses),
      }))
    );
  } catch (e) {
    serverError(res, e);
  }
});

module.exports = router;