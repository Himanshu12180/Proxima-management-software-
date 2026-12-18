require('dotenv').config();
const pool = require('./db');

let polling = false;

async function sendTelegram(chatId, text) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) return { ok: false, error: 'Telegram bot token set nathi' };
  if (!chatId) return { ok: false, error: 'Telegram haju jodayu nathi' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: String(chatId), text }),
      signal: controller.signal,
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok && data.ok) return { ok: true, error: null };
    return { ok: false, error: data.description || `Telegram error (${r.status})` };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e).slice(0, 300) };
  } finally {
    clearTimeout(timer);
  }
}

async function reply(token, chatId, text) {
  await sendTelegram(chatId, text);
}

async function startPolling() {
  if (polling) return;
  polling = true;
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) {
    console.error('Telegram polling start na thayu:', 'Telegram bot token set nathi');
    polling = false;
    return;
  }

  let offset = 0;
  (async () => {
    while (polling) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ offset, timeout: 25, allowed_updates: ['message'] }),
          signal: controller.signal,
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok && data.ok && Array.isArray(data.result)) {
          for (const update of data.result) {
            offset = Math.max(offset, Number(update.update_id || 0) + 1);
            const message = update.message;
            const text = message && typeof message.text === 'string' ? message.text.trim() : '';
            const chatId = message && message.chat ? String(message.chat.id) : '';
            if (!chatId || !text) continue;

            const match = /^\/start\s+(\S+)$/.exec(text);
            if (match) {
              const code = match[1];
              const found = await pool.query(
                `select id, salon_name from salon_settings
                 where telegram_link_code = $1 and telegram_link_expires > now() limit 1`,
                [code]
              );
              if (found.rows[0]) {
                await pool.query(
                  `update salon_settings set telegram_chat_id = $1,
                   telegram_link_code = null, telegram_link_expires = null
                   where id = $2`,
                  [chatId, found.rows[0].id]
                );
                await reply(token, chatId,
                  `${found.rows[0].salon_name}... Telegram jodayu ✅ Have navu booking, reminders ane daily revenue ahi aavshe.`);
              } else {
                await reply(token, chatId, 'Link khoto chhe ke pura thai gayo chhe. Settings ma thi navo link banavo.');
              }
            } else if (/^\/start(?:@\S+)?$/.test(text)) {
              await reply(token, chatId, 'Aa bot sirf salon owner mate chhe. Settings ma thi Telegram jodo.');
            }
          }
        } else {
          await new Promise((resolve) => setTimeout(resolve, 5000));
        }
      } catch (e) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
      } finally {
        clearTimeout(timer);
      }
    }
  })();
}

module.exports = { sendTelegram, startPolling };
