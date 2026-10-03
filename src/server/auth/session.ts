import "server-only";
import { redirect, notFound } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase/server";
import { supabaseConfig } from "@/server/env";
import { validUUID } from "@/lib/validation.mjs";

export async function requireUser() {
  if (!supabaseConfig) redirect("/setup");
  const supabase = await createSupabaseClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");
  if (!data.user.email_confirmed_at) redirect("/login?notice=verify");
  return { supabase, user: data.user };
}

export async function requireMembership(organizationId: string) {
  if (!validUUID(organizationId)) notFound();
  const { supabase, user } = await requireUser();
  const { data: membership, error } = await supabase.from("business_members")
    .select("id, role, organization_id")
    .eq("organization_id", organizationId).eq("user_id", user.id).eq("active", true).maybeSingle();
  if (error) throw new Error("Üyelik bilgisi şu anda okunamıyor.");
  if (!membership) notFound();
  return { supabase, user, membership };
}
