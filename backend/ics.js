const pool = require('./db');

const esc = (t) => String(t).replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n');
const icsDate = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

async function buildIcs(bookingId) {
  const r = await pool.query(
    `select to_char(b.booking_date, 'YYYY-MM-DD') as d, to_char(b.booking_time, 'HH24:MI') as t,
            c.name as client_name, s.name as staff_name,
            (select string_agg(service_name, ', ' order by id) from booking_items where booking_id = b.id) as services
     from bookings b
     left join clients c on c.id = b.client_id
     left join staff s on s.id = b.staff_id
     where b.id = $1`,
    [bookingId]
  );
  const b = r.rows[0];
  if (!b) return null;

  const sr = await pool.query('select salon_name from salon_settings order by id limit 1');
  const salon = sr.rows[0] ? sr.rows[0].salon_name : 'Salon';

  const start = new Date(`${b.d}T${b.t}:00+05:30`);
  const end = new Date(start.getTime() + 30 * 60000);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Salon App//EN', 'BEGIN:VEVENT',
    `UID:booking-${bookingId}@salon-app`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${esc(`${salon}: ${b.services || 'Appointment'}`)}`,
    `DESCRIPTION:${esc(`Client: ${b.client_name}\nStaff: ${b.staff_name}`)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return { filename: `booking-${bookingId}.ics`, content: lines.join('\r\n') };
}

module.exports = { buildIcs };