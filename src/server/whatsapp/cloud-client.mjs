/* global AbortSignal */
// Low-level transport used by the opt-in authenticated outbox worker.
// API acceptance is not delivery; delivery webhook handling remains separate.
import {channelCredentials} from './channel-config.mjs';

export function prepareTextReply({channel, incoming, organizationId, text, now = Date.now()}) {
  if (!channel?.active || channel.organization_id !== organizationId || incoming?.organization_id !== organizationId
    || incoming.channel_id !== channel.id) throw new Error('reply_forbidden');
  if (typeof incoming.sender !== 'string' || !/^[0-9]{5,20}$/.test(incoming.sender)
    || typeof incoming.message_id !== 'string' || incoming.message_id.length < 1 || incoming.message_id.length > 512) throw new Error('invalid_recipient');
  const sentAt = Date.parse(incoming.sent_at);
  // Never use received_at: an old webhook can arrive much later.
  if (!Number.isFinite(now) || !Number.isFinite(sentAt) || sentAt > now || now - sentAt >= 24 * 60 * 60 * 1000) throw new Error('reply_window_closed');
  if (typeof text !== 'string' || !text.trim() || text.length > 4096) throw new Error('invalid_text');
  return {
    messaging_product: 'whatsapp', recipient_type: 'individual', to: incoming.sender,
    context: {message_id: incoming.message_id}, type: 'text', text: {preview_url: false, body: text.trim()},
  };
}

export function cloudReplyTransport({enabled = false, graphVersion, credentials, fetchImpl}) {
  return {
    async send(input) {
      if (!enabled) throw new Error('sending_disabled');
      if (typeof graphVersion !== 'string' || !/^v[0-9]{2,3}\.0$/.test(graphVersion) || typeof fetchImpl !== 'function') throw new Error('transport_not_configured');
      const body = prepareTextReply(input);
      const identity = channelCredentials(credentials, input.channel);
      if (!identity) throw new Error('channel_not_configured');
      let response;
      try {
        response = await fetchImpl(`https://graph.facebook.com/${graphVersion}/${identity.phoneNumberId}/messages`, {
          method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
          headers: {'Authorization': `Bearer ${identity.accessToken}`, 'Content-Type': 'application/json'},
          body: JSON.stringify(body),
        });
      } catch {
        // Network timeouts may happen AFTER Meta accepted the message. Never retry automatically.
        return {status: 'unknown', reason: 'network_error'};
      }
      if (!response.ok) {
        // Do not log or surface raw Meta responses (they may contain PII or credentials).
        return {status: response.status >= 500 ? 'unknown' : 'rejected', reason: 'provider_error'};
      }
      let result;
      try { result = await response.json(); } catch { return {status: 'unknown', reason: 'invalid_response'}; }
      const id = result?.messages?.[0]?.id;
      if (!Array.isArray(result?.messages) || result.messages.length !== 1 || typeof id !== 'string' || !id || id.length > 512) {
        return {status: 'unknown', reason: 'invalid_response'};
      }
      return {status: 'accepted', messageId: id}; // Accepted is NOT delivered/read.
    },
  };
}
