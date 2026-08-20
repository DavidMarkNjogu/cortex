import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { confirmAction, cancelAction } from '@/lib/action-engine';
import { sendTelegramMessage } from '@/lib/telegram';
import { callAI } from '@/lib/ai-router';

export async function POST(req: NextRequest) {
  try {
    const update = await req.json();
    
    // Ignore updates without messages
    if (!update.message || !update.message.text) {
      return NextResponse.json({ ok: true });
    }

    const chatId = update.message.chat.id.toString();
    const text = update.message.text.trim();
    const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;

    // Security: Only process messages from the admin
    if (chatId !== adminChatId) {
      console.warn(`Unauthorized telegram message from chat ${chatId}`);
      return NextResponse.json({ ok: true });
    }

    const db = getSupabaseAdmin();

    // Command Router
    if (text === '/y' || text.toLowerCase() === 'y') {
      // Find latest PROPOSED action
      const { data: actions } = await db.from('toolkit_action_log')
        .select('id')
        .eq('status', 'PROPOSED')
        .order('created_at', { ascending: false })
        .limit(1);

      if (actions && actions.length > 0) {
        await confirmAction(actions[0].id);
      } else {
        await sendTelegramMessage('No pending actions to confirm.');
      }
    } 
    else if (text === '/n' || text.toLowerCase() === 'n') {
      const { data: actions } = await db.from('toolkit_action_log')
        .select('id')
        .eq('status', 'PROPOSED')
        .order('created_at', { ascending: false })
        .limit(1);

      if (actions && actions.length > 0) {
        await cancelAction(actions[0].id);
      } else {
        await sendTelegramMessage('No pending actions to cancel.');
      }
    } 
    else if (text === '/start') {
      await sendTelegramMessage('AI Toolkit Standalone router online.');
    }
    else {
      // Default: treat as AI chat input
      const result = await callAI(text);
      if (result.startsWith('ALL KEYS FAILED') || result.startsWith('NO KEY') || result.startsWith('BUG:')) {
         await sendTelegramMessage(`❌ AI Error: ${result}`);
      } else {
         await sendTelegramMessage(result);
      }
    }

    return NextResponse.json({ ok: true });

  } catch (err: any) {
    console.error('Telegram webhook error:', err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
