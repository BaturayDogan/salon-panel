// Trusted worker entry point; no browser parameters, no live sends by default.
// Claim once, attempt once. An uncertain result must never be retried automatically.
export async function dispatchBookingNotifications({client, transport, enabled = false, limit = 10, conversation = false}) {
  if (!enabled) return {processed: 0, disabled: true};
  if (!Number.isInteger(limit) || limit < 1 || limit > 25) throw new Error('invalid_batch');
  let processed = 0;
  while (processed < limit) {
    const {data: item, error} = await client.rpc(conversation ? 'claim_whatsapp_conversation_reply' : 'claim_whatsapp_booking_notification');
    if (error) throw new Error('outbox_unavailable');
    if (!item) break;
    processed++;
    if (item.skipped) continue;
    let result;
    try { result = await transport.send(item); }
    catch (error) {
      const known = ['sending_disabled','transport_not_configured','channel_not_configured','reply_window_closed','reply_forbidden','invalid_recipient','invalid_text'];
      const reason = known.includes(error?.message) ? error.message : 'worker_error';
      result = {status: reason === 'worker_error' ? 'unknown' : 'blocked', reason};
    }
    const {error: saveError} = await client.rpc(conversation ? 'finish_whatsapp_conversation_reply' : 'finish_whatsapp_booking_notification', {
      p_id: item.id, p_token: item.token, p_state: result.status,
      p_message_id: result.messageId ?? null, p_reason: result.reason ?? null,
    });
    // The claim remains sending on DB failure; recovery marks it unknown, never queued.
    if (saveError) throw new Error('outbox_result_unavailable');
  }
  return {processed, disabled: false};
}
