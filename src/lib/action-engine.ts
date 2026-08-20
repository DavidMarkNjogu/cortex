import { getSupabaseAdmin } from './supabase';
import { sendTelegramMessage } from './telegram';

export interface ActionPayload {
  type: string;
  payload: Record<string, any>;
  risk: 'SAFE' | 'RISKY';
}

export async function proposeAction(action: ActionPayload, source: string = 'system') {
  const db = getSupabaseAdmin();
  
  // 1. Log the action as PROPOSED
  const { data: inserted, error } = await db.from('toolkit_action_log').insert({
    type: action.type,
    payload: action.payload,
    status: 'PROPOSED',
    source,
  }).select().single();

  if (error || !inserted) {
    throw new Error(`Failed to propose action: ${error?.message}`);
  }

  // 2. If SAFE, auto-execute
  if (action.risk === 'SAFE') {
    return executeAction(inserted.id);
  }

  // 3. If RISKY, notify Telegram to await manual confirmation
  await sendTelegramMessage(
    `⚠️ *Action Proposed*\n\n*Type:* ${action.type}\n*Source:* ${source}\n\nReply with \`/y\` to confirm or \`/n\` to cancel.`
  );

  return inserted;
}

export async function confirmAction(actionId: string) {
  const db = getSupabaseAdmin();
  const { data: action, error } = await db.from('toolkit_action_log').select('*').eq('id', actionId).single();
  
  if (error || !action) throw new Error('Action not found');
  if (action.status !== 'PROPOSED') throw new Error(`Cannot confirm action in state ${action.status}`);

  return executeAction(actionId);
}

export async function cancelAction(actionId: string) {
  const db = getSupabaseAdmin();
  await db.from('toolkit_action_log').update({ status: 'CANCELLED' }).eq('id', actionId);
  await sendTelegramMessage(`🚫 Action Cancelled.`);
}

async function executeAction(actionId: string) {
  const db = getSupabaseAdmin();
  const { data: action } = await db.from('toolkit_action_log').select('*').eq('id', actionId).single();
  if (!action) return;

  try {
    // ACTUAL EXECUTION LOGIC GOES HERE (Routing to specific handlers)
    // Example: if (action.type === 'GMAIL_DRAFT') { await createDraft(action.payload); }
    let result = { success: true, notes: 'executed successfully' };
    
    // Simulate execution for now
    if (action.type === 'TEST_ERROR') throw new Error("Simulated failure");

    // Log success
    await db.from('toolkit_action_log').update({ 
      status: 'EXECUTED',
      result
    }).eq('id', actionId);

    if (action.status === 'PROPOSED') {
       await sendTelegramMessage(`✅ Action \`${action.type}\` executed successfully.`);
    }
    
    return { success: true, actionId };

  } catch (err: any) {
    // Log failure
    await db.from('toolkit_action_log').update({ 
      status: 'FAILED',
      result: { error: err.message }
    }).eq('id', actionId);

    await sendTelegramMessage(`❌ Action \`${action.type}\` failed: ${err.message}`);
    throw err;
  }
}
