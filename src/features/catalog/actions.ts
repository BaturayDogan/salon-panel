"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { env } from "@/server/env";
import { requireMembership } from "@/server/auth/session";
import { validName, validUUID } from "@/lib/validation.mjs";
import { parsePriceKurus, parseDuration } from "./validation.mjs";
export type CatalogState = { error?: string };
export async function saveCatalog(_: CatalogState, form: FormData): Promise<CatalogState> {
  if ((await headers()).get("origin") !== env.appUrl) return {error:"İstek doğrulanamadı. Sayfayı yenileyin."};
  const kind = String(form.get("kind") ?? "");
  const org = String(form.get("organization_id") ?? "");
  const id = String(form.get("id") ?? "");
  const location = String(form.get("location_id") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const revision = String(form.get("version") ?? "");
  const active = form.get("active");
  if (!["employees","services"].includes(kind) || !validUUID(org) || !validUUID(id) || !validUUID(location)
    || !validName(name) || !/^\d{1,9}$/.test(revision) || !["true","false"].includes(String(active)))
    return {error:"Ad, şube ve kayıt bilgilerini kontrol edin. Ad 2–100 karakter olmalıdır."};
  const {supabase,membership} = await requireMembership(org);
  if (membership.role !== "owner") return {error:"Bu değişikliği yalnızca işletme sahibi yapabilir."};
  const duration = kind === "services" ? parseDuration(String(form.get("duration") ?? "")) : null;
  const price = kind === "services" ? parsePriceKurus(String(form.get("price") ?? "")) : null;
  if (kind === "services" && (duration === null || price === null)) return {error:"Süre 5–480 dakika, fiyat 0–100.000 TL olmalıdır. Fiyatı 450,50 biçiminde yazın."};
  try {
    const {data,error} = await supabase.rpc("save_catalog_item", {
      p_kind:kind,p_id:id,p_organization_id:org,p_location_id:location,p_name:name,p_active:active === "true",
      p_version:Number(revision),p_duration_minutes:duration,p_price_kurus:price,
    });
    if (error?.code === "40001") return {error:"Bu kayıt başka bir işlemde değişti. Sayfayı yenileyip güncel bilgilerle tekrar deneyin."};
    if (error || data !== id) return {error:"Kayıt kaydedilemedi. Yetkinizi ve şubenizi kontrol edip yeniden deneyin."};
  } catch { return {error:"Bağlantı kurulamadı. Bilgileriniz bu formda duruyor; yeniden deneyebilirsiniz."}; }
  revalidatePath(`/workspace/${org}`);
  revalidatePath(`/workspace/${org}/${kind}`);
  redirect(`/workspace/${org}/${kind}?saved=1`);
}
