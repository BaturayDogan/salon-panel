import "server-only";
import {requireMembership} from "@/server/auth/session";
import {prepareTextReply} from "./cloud-client.mjs";

// Server integration seam for the future outbox. No Server Action / HTTP route.
// Authenticated, tenant-scoped reads supply the recipient; callers never supply a phone number.
export async function ownerReplyPreview(organizationId: string, inboxId: string, text: string) {
  const {supabase, membership} = await requireMembership(organizationId);
  if (membership.role !== "owner") throw new Error("reply_forbidden");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(inboxId)) throw new Error("invalid_message");
  const {data: incoming, error: inboxError} = await supabase.from("whatsapp_inbox")
    .select("organization_id,channel_id,message_id,sender,sent_at")
    .eq("organization_id", organizationId).eq("id", inboxId).maybeSingle();
  if (inboxError || !incoming) throw new Error("message_unavailable");
  const {data: channel, error: channelError} = await supabase.from("whatsapp_channels")
    .select("id,organization_id,waba_id,phone_number_id,active")
    .eq("organization_id", organizationId).eq("id", incoming.channel_id).maybeSingle();
  if (channelError || !channel) throw new Error("channel_unavailable");
  return prepareTextReply({organizationId, channel, incoming, text});
}
