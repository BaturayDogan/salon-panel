import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
export const dynamic = "force-dynamic";
export default async function DashboardEntry() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("business_members").select("organization_id")
    .eq("user_id", user.id).eq("active", true).order("created_at").limit(1);
  if (error) throw new Error("İşletme bilgileri şu anda okunamıyor.");
  redirect(data?.[0] ? `/workspace/${data[0].organization_id}` : "/onboarding");
}
