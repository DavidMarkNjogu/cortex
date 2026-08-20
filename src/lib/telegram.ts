export async function sendTelegramMessage(text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID;

  if (!token || !chatId || token === 'your_telegram_bot_token') {
    console.log('[TELEGRAM MOCK]', text);
    return false; // Silently fail if not configured
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: 'Markdown'
      })
    });
    return res.ok;
  } catch (err) {
    console.error('Failed to send telegram message', err);
    return false;
  }
}
