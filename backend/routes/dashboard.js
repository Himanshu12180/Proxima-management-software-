const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');
const { todayIST } = require('../utils/time');

const router = express.Router();
router.use(auth);

const r2 = (n) => Math.round(Number(n) * 100) / 100;

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function serverError(res, e) {
  console.error(e);
  res.status(500).json({ error: 'Server error' });
}

// Dashboard cards
router.get('/', async (req, res) => {
  try {
    const today = todayIST();
    const tomorrow = addDays(today, 1);

    const [bk, staff, pay, bill, tom, exp, pend, upcoming] = await Promise.all([
      pool.query(
        `select count(*) filter (where status <> 'cancelled')::int as active,
                count(*) filter (where status = 'booked')::int as booked,
                count(*) filter (where status = 'completed')::int as completed
         from bookings where booking_date = $1`, [today]),
      pool.query('select count(*)::int as n from staff where is_active = true'),
      pool.query('select coalesce(sum(amount),0) as amt from payments where paid_on = $1', [today]),
      pool.query('select coalesce(sum(total),0) as amt from bills where bill_date = $1', [today]),
      pool.query(
        `select count(distinct b.id)::int as cnt, coalesce(sum(i.price),0) as amt
         from bookings b left join booking_items i on i.booking_id = b.id
         where b.booking_date = $1 and b.status = 'booked'`, [tomorrow]),
      pool.query('select coalesce(sum(amount),0) as amt from expenses where expense_date = $1', [today]),
      pool.query('select coalesce(sum(total - paid),0) as amt from bills where total > paid'),
      pool.query(
        `select b.id, to_char(b.booking_time, 'HH24:MI') as t, c.name as client_name,
                s.name as staff_name
         from bookings b
         left join clients c on c.id = b.client_id
         left join staff s on s.id = b.staff_id
         where b.booking_date = $1 and b.status = 'booked'
         order by b.booking_time limit 6`, [today]),
    ]);

    res.json({
      today,
      tomorrow,
      bookings: bk.rows[0],
      staffCount: staff.rows[0].n,
      revenue: { collected: r2(pay.rows[0].amt), billed: r2(bill.rows[0].amt) },
      tomorrowExpected: { count: tom.rows[0].cnt, amount: r2(tom.rows[0].amt) },
      expensesToday: r2(exp.rows[0].amt),
      totalPending: r2(pend.rows[0].amt),
      upcoming: upcoming.rows.map((u) => ({
        id: u.id, time: u.t, clientName: u.client_name, staffName: u.staff_name,
      })),
    });
  } catch (e) {
    serverError(res, e);
  }
});

// Chart: darek mahina nu jama ane kharch
router.get('/chart', async (req, res) => {
  try {
    const months = req.query.months === '12' ? 12 : 6;
    const [y, m] = todayIST().split('-').map(Number);
    const first = (offset) => new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 10);
    const start = first(-(months - 1));
    const end = first(0);

    const r = await pool.query(
      `with months as (select generate_series($1::date, $2::date, interval '1 month')::date as m)
       select to_char(m, 'YYYY-MM') as ym,
         coalesce((select sum(amount) from payments
                   where paid_on >= m and paid_on < m + interval '1 month'), 0) as revenue,
         coalesce((select sum(amount) from expenses
                   where expense_date >= m and expense_date < m + interval '1 month'), 0) as expenses
       from months order by m`,
      [start, end]
    );
    res.json(
      r.rows.map((x) => ({ ym: x.ym, revenue: r2(x.revenue), expenses: r2(x.expenses) }))
    );
  } catch (e) {
    serverError(res, e);
  }
});

module.exports = router;