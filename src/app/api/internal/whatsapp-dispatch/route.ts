import {createClient} from "@supabase/supabase-js";
import {supabaseConfig} from "@/server/env";
import {bookingDispatchHandler} from "@/server/whatsapp/dispatch-handler.mjs";
import {dispatchBookingNotifications} from "@/server/whatsapp/booking-dispatch.mjs";
import {processBookingConversations} from "@/server/whatsapp/conversation-worker.mjs";
import {cloudReplyTransport} from "@/server/whatsapp/cloud-client.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(request: Request) {
  return bookingDispatchHandler({
    enabled: process.env.WHATSAPP_SENDING_ENABLED === "true",
    secret: process.env.WHATSAPP_DISPATCH_SECRET,
    run: async () => {
      const key = process.env.SUPABASE_SECRET_KEY;
      const graphVersion = process.env.WHATSAPP_GRAPH_VERSION;
      if (!supabaseConfig || !key || !graphVersion || !/^v[0-9]{2,3}\.0$/.test(graphVersion)) throw new Error("not_configured");
      const client = createClient(supabaseConfig.url, key, {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}});
      const transport = cloudReplyTransport({enabled: true, graphVersion, credentials: process.env.WHATSAPP_CHANNEL_CREDENTIALS_JSON, fetchImpl: fetch});
      const automation = process.env.WHATSAPP_AUTOMATION_ENABLED === "true";
      const conversations = await processBookingConversations({client, enabled: automation, limit: 3});
      const replies = await dispatchBookingNotifications({client, transport, enabled: automation, conversation: true, limit: 2});
      const notifications = await dispatchBookingNotifications({client, transport, enabled: true, limit: 2});
      return {conversations: conversations.processed, replies: replies.processed, notifications: notifications.processed};
    },
  })(request);
}
