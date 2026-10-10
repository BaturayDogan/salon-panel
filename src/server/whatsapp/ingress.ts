import "server-only";
import {createClient} from "@supabase/supabase-js";
import {supabaseConfig} from "@/server/env";
import {webhookHandlers} from "./webhook.mjs";

export function handlers() {
  return webhookHandlers({
    enabled: process.env.WHATSAPP_WEBHOOK_ENABLED === "true",
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
    appSecret: process.env.META_APP_SECRET,
    store: async (messages: unknown[]) => {
      const key = process.env.SUPABASE_SECRET_KEY;
      if (!supabaseConfig || !key) throw new Error("Webhook storage unavailable");
      // Dedicated cookie-free server client. Never imported by client components.
      const client = createClient(supabaseConfig.url, key, {
        auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
      });
      const {error} = await client.rpc("receive_whatsapp_messages", {p_messages: messages});
      if (error) throw new Error("Webhook storage failed");
    },
  });
}
