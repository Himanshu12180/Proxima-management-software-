const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const dayLabel = (d) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });

// Booking confirmation / cancel / restore
function bookingMessage(event, who, b, salon) {
  const when = `${dayLabel(b.date)}, ${b.time}`;
  const lines = [];

  if (who === 'customer') {
    const head = {
      created: `Namaste ${b.client_name}! ✅ ${salon} ma tamaru booking confirm thayu chhe.`,
      cancelled: `Namaste ${b.client_name}, ❌ ${salon} ma tamaru booking cancel thayu chhe.`,
      restored: `Namaste ${b.client_name}, ✅ ${salon} ma tamaru booking pachu chalu thayu chhe.`,
    }[event];
    lines.push(head, '', `Date: ${when}`, `Service: ${b.services}`, `Staff: ${b.staff_name}`, `Total: ${inr(b.total)}`);
    if (event === 'cancelled') lines.push('', 'Navu booking mate amne sampark karo.');
  } else {
    const head = {
      created: '🆕 Navu booking',
      cancelled: '❌ Booking cancel thayu',
      restored: '✅ Booking pachu chalu thayu',
    }[event];
    lines.push(
      head,
      `Client: ${b.client_name} (${b.client_phone})`,
      `Date: ${when}`,
      `Service: ${b.services} (${inr(b.total)})`,
      `Staff: ${b.staff_name}`
    );
  }
  return lines.join('\n');
}

function emailBookingText(event, booking, salonName) {
  const when = `${dayLabel(booking.date)}, ${booking.time}`;
  if (event === 'cancelled') {
    return [
      `Namaste ${booking.client_name},`,
      '',
      `${salonName} ma tamaru booking cancel thayu chhe.`,
      `Date: ${when}`,
      `Service: ${booking.services}`,
      `Staff: ${booking.staff_name}`,
      '',
      'Navu booking mate amne sampark karo.',
    ].join('\n');
  }
  return [
    `Namaste ${booking.client_name},`,
    '',
    event === 'restored'
      ? `${salonName} ma tamaru booking pachu chalu thayu chhe.`
      : `${salonName} ma tamaru booking confirm thayu chhe.`,
    `Date: ${when}`,
    `Service: ${booking.services}`,
    `Staff: ${booking.staff_name}`,
    `Total: ${inr(booking.total)}`,
  ].join('\n');
}

// Reminder: 1 divas ane 2 kalak pahela
function reminderMessage(recipient, kind, b, salon) {
  const lead = kind === 'one_day' ? 'kal' : '2 kalak ma';
  return [
    `⏰ Reminder: ${lead} (${b.time}) appointment`,
    `Client: ${b.client_name} (${b.client_phone})`,
    `Service: ${b.services} (${inr(b.total)})`,
    `Staff: ${b.staff_name}`,
  ].join('\n');
}

// Roj nu revenue (owner ne)
function dailyReportMessage(salon, date, d) {
  return [
    `📊 ${salon}: ${dayLabel(date)}`,
    '',
    `Bill: ${d.billCount} · ${inr(d.billed)}`,
    `Jama: ${inr(d.collected.total)}`,
    `  Cash ${inr(d.collected.cash)} · Card ${inr(d.collected.card)} · Online ${inr(d.collected.online)}`,
    `Udhar (aaj na bill ma): ${inr(d.pendingToday)}`,
    `Kul udhar: ${inr(d.totalPending)}`,
    `Kharch: ${inr(d.expenses)}`,
    `Net (jama - kharch): ${inr(d.net)}`,
    '',
    `Bookings: ${d.bookings.active} (pura ${d.bookings.completed}, cancel ${d.bookings.cancelled})`,
  ].join('\n');
}

module.exports = { bookingMessage, reminderMessage, dailyReportMessage, emailBookingText };