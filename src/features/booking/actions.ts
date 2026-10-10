"use server";
import {headers} from "next/headers";
import {revalidatePath} from "next/cache";
import {env} from "@/server/env";
import {requireMembership} from "@/server/auth/session";
import {publicBookingClient} from "@/server/booking/public-client";
import {validUUID} from "@/lib/validation.mjs";
import {parseBookingRequest} from "./validation.mjs";
export type BookingState = {error?: string; success?: string};

export async function submitBooking(_: BookingState, form: FormData): Promise<BookingState> {
  if ((await headers()).get("origin") !== env.appUrl) return {error: "İstek doğrulanamadı. Sayfayı yenileyin."};
  const input = parseBookingRequest(Object.fromEntries(["id", "page", "employee", "service", "date", "time", "name", "phone", "price", "duration", "consent", "website"].map(key => [key, String(form.get(key) ?? "")])));
  if (!input) return {error: "Bilgilerinizi ve seçtiğiniz saati kontrol edin."};
  try {
    const {data, error} = await publicBookingClient().rpc("submit_booking_request", {
      p_id: input.id, p_page_id: input.page, p_employee_id: input.employee, p_service_id: input.service,
      p_date: input.date, p_minute: input.minute, p_name: input.name, p_phone: input.phone, p_price: input.price, p_duration: input.duration,
    });
    if (error?.code === "23P01") return {error: "Bu saat artık uygun değil. Uygun saatleri yenileyip tekrar seçin."};
    if (error?.code === "40001") return {error: "Hizmet bilgileri veya talep değişti. Sayfayı yenileyip yeniden deneyin."};
    if (error?.code === "P0001") return {error: "Şu anda yeni talep alınamıyor. Lütfen işletmeyle doğrudan iletişime geçin."};
    if (error || data !== input.id) return {error: "Talep alınamadı. Sayfayı yenileyin veya işletmeyle iletişime geçin."};
    return {success: "Talebiniz alındı. Randevunuz henüz kesinleşmedi. İşletme, belirttiğiniz numaradan sizinle iletişime geçerek onaylayacak."};
  } catch { return {error: "Bağlantı kesildi. Aynı formdan yeniden deneyebilirsiniz; aynı talep iki kez kaydedilmez."}; }
}

export async function saveBookingPage(_: BookingState, form: FormData): Promise<BookingState> {
  if ((await headers()).get("origin") !== env.appUrl) return {error: "İstek doğrulanamadı."};
  const org = String(form.get("organization_id") ?? ""), loc = String(form.get("location_id") ?? "");
  const version = String(form.get("version") ?? ""), enabled = form.get("enabled") === "yes";
  if (![org, loc].every(validUUID) || !/^\d{1,9}$/.test(version) || (enabled && form.get("publish_consent") !== "yes")) return {error: "Bilgilerin herkese açık yayınlanmasını onaylayın."};
  const {supabase, membership} = await requireMembership(org);
  if (membership.role !== "owner") return {error: "Yalnızca işletme sahibi bağlantıyı yönetebilir."};
  const {error} = await supabase.rpc("save_booking_page", {p_organization_id: org, p_location_id: loc, p_enabled: enabled, p_version: Number(version)});
  if (error) return {error: error.code === "40001" ? "Ayarlar değişti. Sayfayı yenileyin." : "Ayar kaydedilemedi. Kurulumu ve şubeyi kontrol edin."};
  revalidatePath(`/workspace/${org}/booking`);
  return {success: enabled ? "Randevu talep bağlantısı açıldı." : "Bağlantı kapatıldı. Yeni talepler alınmayacak."};
}

export async function reviewBooking(_: BookingState, form: FormData): Promise<BookingState> {
  if ((await headers()).get("origin") !== env.appUrl) return {error: "İstek doğrulanamadı."};
  const org = String(form.get("organization_id") ?? ""), id = String(form.get("id") ?? ""), decision = form.get("decision");
  if (![org, id].every(validUUID) || !["approve", "reject"].includes(String(decision))) return {error: "Geçersiz talep."};
  const {supabase, membership} = await requireMembership(org);
  if (membership.role !== "owner") return {error: "Yalnızca işletme sahibi talepleri yönetebilir."};
  const {error} = await supabase.rpc("review_booking_request", {p_id: id, p_organization_id: org, p_approve: decision === "approve", p_contact_confirmed: form.get("contact_confirmed") === "yes"});
  if (error?.code === "23P01") return {error: "Bu saat dolmuş veya çalışma saatleri değişmiş. Müşteriyle başka bir saat belirleyin."};
  if (error?.code === "40001") return {error: "Talep veya hizmet bilgileri değişti. Sayfayı yenileyin; fiyat/süre değiştiyse müşteriyle yeni talep oluşturun."};
  if (error) return {error: "İşlem tamamlanamadı. Müşteriyi aradığınızı, talebin süresinin dolmadığını ve kayıtların aktif olduğunu kontrol edin."};
  revalidatePath(`/workspace/${org}/booking`); revalidatePath(`/workspace/${org}/calendar`); revalidatePath(`/workspace/${org}/customers`);
  return {success: decision === "approve" ? "Randevu takvime kaydedildi. WhatsApp taleplerinde bildirim durumunu aşağıdan takip edin; web taleplerinde müşteriye sonucu bildirin." : "Talep reddedildi. WhatsApp taleplerinde bildirim durumunu aşağıdan takip edin; web taleplerinde müşteriye sonucu bildirin."};
}
