"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase/server";
import { env, supabaseConfig } from "@/server/env";
import { validEmail, validName, validPassword, validUUID } from "@/lib/validation.mjs";
import { requireUser } from "./session";

export type FormState = { error?: string; message?: string };
const unavailable = { error: "Bağlantı kurulamadı. Lütfen biraz sonra yeniden deneyin." };

async function trustedRequest() {
  const origin = (await headers()).get("origin");
  return origin === env.appUrl;
}

export async function authenticate(_: FormState, form: FormData): Promise<FormState> {
  if (!(await trustedRequest())) return { error: "İstek doğrulanamadı. Sayfayı yenileyip tekrar deneyin." };
  if (!supabaseConfig) return { error: "Giriş bağlantısı henüz hazırlanmadı. Demo panelini inceleyebilirsiniz." };
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const mode = String(form.get("mode") ?? "");
  if (!validEmail(email) || !["login", "signup", "forgot"].includes(mode)) return { error: "Geçerli bir e-posta adresi girin." };
  if (mode !== "forgot" && (password.length === 0 || password.length > 128)) return { error: "Geçerli bir parola girin." };
  if (mode === "signup" && !validPassword(password)) return { error: "Parolanız 12–128 karakter arasında olmalı." };
  try {
    const supabase = await createSupabaseClient();
    if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.appUrl}/auth/callback?flow=recovery` });
      if (error && error.status && error.status >= 500) return unavailable;
      return { message: "Bu adresle kayıtlı bir hesap varsa parola yenileme yönergelerini e-postanızda bulabilirsiniz." };
    }
    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${env.appUrl}/auth/callback` } });
      if (error) return { error: "Kayıt tamamlanamadı. Bilgileri kontrol edin veya biraz sonra yeniden deneyin." };
      return { message: "Hesabınızı doğrulamak için e-postanızı kontrol edin. Zaten hesabınız varsa giriş yapabilir veya parolanızı yenileyebilirsiniz." };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: "Giriş yapılamadı. E-posta, parola ve e-posta doğrulamanızı kontrol edin." };
  } catch { return unavailable; }
  redirect("/dashboard");
}

export async function logout(): Promise<void> {
  if (!(await trustedRequest())) throw new Error("İstek doğrulanamadı.");
  if (supabaseConfig) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw new Error("Çıkış tamamlanamadı. Yeniden deneyin.");
  }
  redirect("/login");
}

export async function createOrganization(_: FormState, form: FormData): Promise<FormState> {
  if (!(await trustedRequest())) return { error: "İstek doğrulanamadı." };
  const { supabase } = await requireUser();
  const name = String(form.get("business_name") ?? "").trim();
  const location = String(form.get("location_name") ?? "").trim();
  const requestId = String(form.get("request_id") ?? "");
  if (!validName(name) || !validName(location) || !validUUID(requestId)) return { error: "İşletme ve şube adları 2–100 karakter olmalıdır." };
  let organizationId: string;
  try {
    const { data, error } = await supabase.rpc("create_organization", { p_request_id: requestId, p_business_name: name, p_location_name: location });
    if (error || !validUUID(data)) return { error: "İşletme oluşturulamadı. Lütfen tekrar deneyin. Aynı talep ikinci bir işletme oluşturmaz." };
    organizationId = data;
  } catch { return unavailable; }
  redirect(`/workspace/${organizationId}`);
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  if (!(await trustedRequest())) return { error: "İstek doğrulanamadı." };
  const { supabase } = await requireUser();
  const password = String(form.get("password") ?? "");
  if (!validPassword(password) || password !== form.get("password_confirm")) return { error: "Parolalar eşleşmeli ve 12–128 karakter arasında olmalıdır." };
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: "Parola güncellenemedi. Yeni bir yenileme bağlantısı isteyin." };
    const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
    if (signOutError) return { error: "Parola değişti ancak oturumları kapatma tamamlanamadı. Yeniden çıkış yapın." };
  } catch { return unavailable; }
  redirect("/login?notice=password-updated");
}
