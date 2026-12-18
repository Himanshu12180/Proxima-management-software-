require('dotenv').config();
const nodemailer = require('nodemailer');

let transporter;

function getTransporter() {
  const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
  const missing = required.filter((key) => !process.env[key] || !process.env[key].trim());
  if (missing.length) {
    throw new Error(`Email delivery is not configured. Set ${missing.join(', ')} in backend/.env.`);
  }

  const port = Number(process.env.SMTP_PORT || 465);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid port number.');
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST.trim(),
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER.trim(),
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

async function sendMail(to, subject, text, attachments = []) {
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    attachments,
  });
}

module.exports = { sendMail };