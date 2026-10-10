import {createSupabaseClient} from "@/lib/supabase/server";
import {validUUID} from "@/lib/validation.mjs";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => Response.json(body, {status, headers: {"Cache-Control": "private, no-store"}});
export async function GET(_request: Request, {params}: {params: Promise<{organizationId: string}>}) {
  const {organizationId} = await params;
  if (!validUUID(organizationId)) return reply({}, 404);
  try {
    const supabase = await createSupabaseClient();
    const {data: {user}, error: authError} = await supabase.auth.getUser();
    if (authError || !user?.email_confirmed_at) return reply({}, 401);
    const {data: member, error: memberError} = await supabase.from("business_members").select("role")
      .eq("organization_id", organizationId).eq("user_id", user.id).eq("active", true).maybeSingle();
    if (memberError) return reply({}, 503);
    if (member?.role !== "owner") return reply({}, 403);
    const [pending, overdue, created, reviewed, notification] = await Promise.all([
      supabase.from("booking_requests").select("id", {count: "exact", head: true}).eq("organization_id", organizationId).eq("status", "pending"),
      supabase.from("booking_requests").select("id", {count: "exact", head: true}).eq("organization_id", organizationId).eq("status", "pending").lte("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString()),
      supabase.from("booking_requests").select("id,created_at").eq("organization_id", organizationId).order("created_at", {ascending: false}).order("id").limit(1),
      supabase.from("booking_requests").select("id,reviewed_at").eq("organization_id", organizationId).not("reviewed_at", "is", null).order("reviewed_at", {ascending: false}).order("id").limit(1),
      supabase.from("whatsapp_outbox").select("id,state,finished_at,claimed_at").eq("organization_id", organizationId).order("finished_at", {ascending: false, nullsFirst: false}).order("claimed_at", {ascending: false, nullsFirst: false}).limit(1),
    ]);
    if ([pending, overdue, created, reviewed, notification].some(r => r.error)) return reply({}, 503);
    return reply({count: pending.count ?? 0, overdue: overdue.count ?? 0, revision: JSON.stringify([pending.count, created.data, reviewed.data, notification.data])});
  } catch { return reply({}, 503); }
}
