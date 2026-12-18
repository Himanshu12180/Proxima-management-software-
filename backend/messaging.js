const pool = require('./db');
const { sendTelegram } = require('./telegram');
const { sendMail } = require('./mailer');

async function getSettings() {
  const r = await pool.query('select * from salon_settings order by id limit 1');
  return r.rows[0] || null;
}

async function getBooking(id) {
  const r = await pool.query(
    `select b.id, b.status,
            to_char(b.booking_date, 'YYYY-MM-DD') as date,
            to_char(b.booking_time, 'HH24:MI') as time,
            c.name as client_name, c.phone as client_phone, c.email as client_email, s.name as staff_name,
            coalesce((select string_agg(service_name, ', ' order by id)
                      from booking_items where booking_id = b.id), '') as services,
            coalesce((select sum(price) from booking_items where booking_id = b.id), 0) as total
     from bookings b
     left join clients c on c.id = b.client_id
     left join staff s on s.id = b.staff_id
     where b.id = $1`,
    [id]
  );
  const b = r.rows[0];
  return b ? { ...b, total: Number(b.total) } : null;
}

// Message moklo + hamesha log ma save karo. redact = true hoy to body (jem ke OTP) log ma chhupai jay.
async function sendMessage({
  to = null,
  body,
  type,
  bookingId = null,
  recipient = null,
  redact = false,
  channel,
  subject = null,
  attachments = [],
}) {
  let ok = false;
  let error = null;
  const resolvedChannel = channel || (recipient === 'owner' ? 'telegram' : 'email');
  try {
    if (resolvedChannel === 'telegram') {
      const s = await getSettings();
      const chatId = s && s.telegram_chat_id;
      if (!chatId) {
        error = 'Telegram haju jodayu nathi';
      } else {
        const result = await sendTelegram(chatId, body);
        ok = result.ok;
        error = result.error;
      }
    } else {
      if (!to) error = 'Email address nathi';
      else {
        await sendMail(to, subject || type || 'Salon App', body, attachments);
        ok = true;
      }
    }
  } catch (e) {
    error = String(e && e.message ? e.message : e).slice(0, 300);
  }
  const logPhone = resolvedChannel === 'telegram' ? 'telegram' : String(to || '');
  try {
    await pool.query(
      `insert into message_log (booking_id, recipient, phone, channel, message_type, body, status, error)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [bookingId, recipient, logPhone, resolvedChannel, type, redact ? '[hidden]' : body, ok ? 'sent' : 'failed', error]
    );
  } catch (e) {
    console.error('message_log save na thayu:', e.message);
  }
  return { ok, error };
}

module.exports = { sendMessage, getSettings, getBooking };