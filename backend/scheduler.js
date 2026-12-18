const cron = require('node-cron');
const pool = require('./db');
const { sendMessage, getSettings, getBooking } = require('./messaging');
const { reminderMessage, dailyReportMessage } = require('./messageTemplates');
const { todayIST, nowTimeIST } = require('./utils/time');

const r2 = (n) => Math.round(Number(n) * 100) / 100;

// ---------- Reminders ----------
async function processReminders() {
  // Appointment no samay nikli gayo to reminder expire
  await pool.query(
    `update reminders r set status = 'expired' from bookings b
     where r.booking_id = b.id and r.status = 'pending' and b.status = 'booked'
       and (b.booking_date + b.booking_time) at time zone 'Asia/Kolkata' <= now()`
  );
  // Booking chalu nathi to reminder rad
  await pool.query(
    `update reminders r set status = 'cancelled' from bookings b
     where r.booking_id = b.id and r.status = 'pending' and b.status <> 'booked'`
  );
  await pool.query(
    "update reminders set status = 'cancelled' where status = 'pending' and recipient <> 'owner'"
  );

  const s = await getSettings();
  if (!s || !s.notifications_enabled || !s.telegram_chat_id) return;

  // Moklva na reminders (ek vaar ma ek j scheduler e le, attempts +1)
  const claim = await pool.query(
    `update reminders set attempts = attempts + 1
     where id in (
       select id from reminders
       where status = 'pending' and recipient = 'owner' and send_at <= now() and attempts < 3
       order by send_at limit 20 for update skip locked
     )
     returning id, booking_id, recipient, kind, attempts`
  );

  for (const r of claim.rows) {
    const b = await getBooking(r.booking_id);
    if (!b || b.status !== 'booked' || r.recipient !== 'owner') {
      await pool.query("update reminders set status = 'cancelled' where id = $1", [r.id]);
      continue;
    }
    const res = await sendMessage({
      body: reminderMessage(r.recipient, r.kind, b, s.salon_name),
      type: `reminder_${r.kind}`,
      bookingId: b.id,
      recipient: r.recipient,
      channel: 'telegram',
    });
    if (res.ok) {
      await pool.query("update reminders set status = 'sent', sent_at = now() where id = $1", [r.id]);
    } else if (r.attempts >= 3) {
      await pool.query("update reminders set status = 'failed' where id = $1", [r.id]);
    } else {
      await pool.query(
        "update reminders set send_at = now() + make_interval(mins => $2) where id = $1",
        [r.id, r.attempts * 2]
      );
    }
  }
}

// ---------- Daily revenue ----------
async function buildReportData(date) {
  const [bills, pay, exp, out, bk] = await Promise.all([
    pool.query(
      `select count(*)::int as cnt, coalesce(sum(total),0) as billed, coalesce(sum(total - paid),0) as pending
       from bills where bill_date = $1`, [date]),
    pool.query('select mode, coalesce(sum(amount),0) as amt from payments where paid_on = $1 group by mode', [date]),
    pool.query('select coalesce(sum(amount),0) as amt from expenses where expense_date = $1', [date]),
    pool.query('select coalesce(sum(total - paid),0) as amt from bills where total > paid'),
    pool.query(
      `select count(*) filter (where status <> 'cancelled')::int as active,
              count(*) filter (where status = 'completed')::int as completed,
              count(*) filter (where status = 'cancelled')::int as cancelled
       from bookings where booking_date = $1`, [date]),
  ]);
  const collected = { cash: 0, card: 0, online: 0 };
  pay.rows.forEach((r) => { collected[r.mode] = r2(r.amt); });
  const total = r2(collected.cash + collected.card + collected.online);
  const expenses = r2(exp.rows[0].amt);
  return {
    billCount: bills.rows[0].cnt,
    billed: r2(bills.rows[0].billed),
    pendingToday: r2(bills.rows[0].pending),
    totalPending: r2(out.rows[0].amt),
    collected: { ...collected, total },
    expenses,
    net: r2(total - expenses),
    bookings: bk.rows[0],
  };
}

const dailyFail = { date: '', n: 0 };

async function processDailyReport() {
  const s = await getSettings();
  if (!s || !s.daily_report_enabled || !s.notifications_enabled || !s.telegram_chat_id) return;

  const today = todayIST();
  if (nowTimeIST() < String(s.daily_report_time).slice(0, 5)) return;
  if (dailyFail.date === today && dailyFail.n >= 3) return;

  // Aaj no report pehla moklyo hoy to pachho na moklo
  const claim = await pool.query(
    'insert into daily_report_log (report_date) values ($1) on conflict do nothing returning report_date',
    [today]
  );
  if (!claim.rows[0]) return;

  const data = await buildReportData(today);
  const res = await sendMessage({
    body: dailyReportMessage(s.salon_name, today, data),
    type: 'daily_report',
    recipient: 'owner',
    channel: 'telegram',
  });
  if (!res.ok) {
    await pool.query('delete from daily_report_log where report_date = $1', [today]);
    dailyFail.n = dailyFail.date === today ? dailyFail.n + 1 : 1;
    dailyFail.date = today;
  }
}

// ---------- Start ----------
let running = false;

function start() {
  cron.schedule(
    '* * * * *',
    async () => {
      if (running) return;
      running = true;
      try {
        await processReminders();
        await processDailyReport();
      } catch (e) {
        console.error('scheduler:', e.message);
      } finally {
        running = false;
      }
    },
    { timezone: 'Asia/Kolkata' }
  );
  console.log('Scheduler chalu (reminders + daily revenue)');
}

module.exports = { start };