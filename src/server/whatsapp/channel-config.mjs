// Import through a server-only module in application code. Never return credentials to the UI.
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const metaId = value => typeof value === 'string' && /^[0-9]{1,32}$/.test(value);

export function channelCredentials(raw, channel) {
  if (!uuid(channel?.id) || !uuid(channel?.organization_id) || !metaId(channel?.waba_id) || !metaId(channel?.phone_number_id)) {
    throw new Error('invalid_channel');
  }
  let entries;
  try { entries = JSON.parse(raw || '[]'); } catch { throw new Error('invalid_credentials'); }
  if (!Array.isArray(entries) || entries.length > 100) throw new Error('invalid_credentials');
  const ids = new Set(), phones = new Set();
  for (const entry of entries) {
    if (!uuid(entry?.channel_id) || !uuid(entry?.organization_id) || !metaId(entry?.waba_id) || !metaId(entry?.phone_number_id)
      || typeof entry?.access_token !== 'string' || !/^[A-Za-z0-9._|-]{20,4096}$/.test(entry.access_token)
      || ids.has(entry.channel_id.toLowerCase()) || phones.has(entry.phone_number_id)) throw new Error('invalid_credentials');
    ids.add(entry.channel_id.toLowerCase()); phones.add(entry.phone_number_id);
  }
  const entry = entries.find(item => item.channel_id.toLowerCase() === channel.id.toLowerCase());
  if (!entry) return null;
  if (entry.organization_id.toLowerCase() !== channel.organization_id.toLowerCase()
    || entry.waba_id !== channel.waba_id || entry.phone_number_id !== channel.phone_number_id) throw new Error('channel_mismatch');
  return {accessToken: entry.access_token, phoneNumberId: entry.phone_number_id};
}

export function channelReadiness({channel, credentials, webhookEnabled, webhookConfigured}) {
  if (!channel.active) return {state: 'inactive', label: 'İşletme numarası onayı bekleniyor'};
  if (!webhookEnabled || !webhookConfigured) return {state: 'setup', label: 'Mesaj alma ayarları bekleniyor'};
  try {
    if (!channelCredentials(credentials, channel)) return {state: 'receive_only', label: 'Mesaj alımı açık · Gönderim bilgileri bekleniyor'};
  } catch {
    return {state: 'configuration_error', label: 'Bağlantı bilgileri kontrol edilmeli'};
  }
  return {state: 'configured', label: 'Bağlantı bilgileri hazır · Canlı test gerekli'};
}
