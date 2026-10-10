import "server-only";
import {channelReadiness} from "./channel-config.mjs";

export function whatsappReadiness(channel: {id: string; organization_id: string; waba_id: string; phone_number_id: string; active: boolean}) {
  // Only non-secret status text leaves this module.
  return channelReadiness({
    channel,
    credentials: process.env.WHATSAPP_CHANNEL_CREDENTIALS_JSON,
    webhookEnabled: process.env.WHATSAPP_WEBHOOK_ENABLED === "true",
    webhookConfigured: (process.env.WHATSAPP_VERIFY_TOKEN?.length ?? 0) >= 32
      && (process.env.META_APP_SECRET?.length ?? 0) >= 16 && !!process.env.SUPABASE_SECRET_KEY,
  });
}
