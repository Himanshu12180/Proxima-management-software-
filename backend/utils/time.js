// India ni aaj ni date (YYYY-MM-DD)
function todayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

// India no atyar no samay (HH:MM)
function nowTimeIST() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date());
}

module.exports = { todayIST, nowTimeIST };