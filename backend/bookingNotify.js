const pool = require('./db');
const { sendMessage, getSettings, getBooking } = require('./messaging');
const { sendMail } = require('./mailer');
const { bookingMessage, emailBookingText } = require('./messageTemplates');
const { buildIcs } = require('./ics');

async function scheduleReminders(b) {
  const start = new Date(`${b.date}T${b.time}:00+05:30`).getTime();
  const defs = [['one_day', 24 * 3600 * 1000], ['two_hours', 2 * 3600 * 1000]];
  for (const recipient of ['owner']) {
    for (const [kind, ms] of defs) {
      const sendAt = new Date(start - ms);
      if (sendAt.getTime() <= Date.now()) continue; // samay nikli gayo
      await pool.query(
        `insert into reminders (booking_id, recipient, kind, send_at) values ($1, $2, $3, $4)
         on conflict (booking_id, recipient, kind)
         do update set send_at = excluded.send_at, status = 'pending', attempts = 0, sent_at = null`,
        [b.id, recipient, kind, sendAt]
      );
    }
  }
}

async function cancelReminders(id) {
  await pool.query("update reminders set status = 'cancelled' where booking_id = $1 and status = 'pending'", [id]);
}

async function notify(id, event) {
  const [b, s] = await Promise.all([getBooking(id), getSettings()]);
  if (!b || !s || !s.notifications_enabled) return;
  const base = { bookingId: id, type: `booking_${event}` };

  if (s.telegram_chat_id) {
    await sendMessage({
      ...base, recipient: 'owner', channel: 'telegram',
      body: bookingMessage(event, 'owner', b, s.salon_name),
    });
  }

  if (b.client_email) {
    try {
      let icsAttachments = [];
      if (event !== 'cancelled') {
        const ics = await buildIcs(id);
        if (ics) {
          icsAttachments = [{
            filename: `booking-${id}.ics`,
            content: ics.content,
            contentType: 'text/calendar',
          }];
        }
      }
      await sendMessage({
        ...base,
        to: b.client_email,
        recipient: 'customer',
        channel: 'email',
        subject: event === 'cancelled'
          ? `${s.salon_name}: Booking cancel thayu`
          : event === 'restored'
            ? `${s.salon_name}: Booking restore thayu`
            : `${s.salon_name}: Booking confirmation`,
        body: emailBookingText(event, b, s.salon_name),
        attachments: icsAttachments,
      });
    } catch (e) {
      console.error('Client email:', e.message);
    }
  }
}

// Navu booking thayu
async function onBookingCreated(id) {
  try {
    const b = await getBooking(id);
    if (b) await scheduleReminders(b);
    await notify(id, 'created');
  } catch (e) {
    console.error('onBookingCreated:', e.message);
  }
}

// Status badlayo (booked = restore, cancelled, completed)
async function onBookingStatusChanged(id, status) {
  try {
    if (status === 'booked') {
      const b = await getBooking(id);
      if (b) await scheduleReminders(b);
      await notify(id, 'restored');
    } else {
      await cancelReminders(id);
      if (status === 'cancelled') await notify(id, 'cancelled');
    }
  } catch (e) {
    console.error('onBookingStatusChanged:', e.message);
  }
}

module.exports = { onBookingCreated, onBookingStatusChanged };