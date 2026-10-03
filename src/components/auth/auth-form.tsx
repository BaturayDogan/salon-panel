"use client";
import Link from "next/link";
import { useActionState } from "react";
import { authenticate, updatePassword, type FormState } from "@/server/auth/actions";

export function AuthForm({ mode, configured }: { mode: "login" | "signup" | "forgot" | "reset"; configured: boolean }) {
  const [state, action, pending] = useActionState(mode === "reset" ? updatePassword : authenticate, {} as FormState);
  const labels = { login: "Giriş yap", signup: "Hesap oluştur", forgot: "Yenileme bağlantısı iste", reset: "Parolayı güncelle" };
  return (
    <form action={action} className="account-form">
      <input type="hidden" name="mode" value={mode} />
      {mode !== "reset" && <label>E-posta adresi<input name="email" type="email" autoComplete="email" placeholder="siz@isletmeniz.com" required maxLength={254} /></label>}
      {mode !== "forgot" && <label>{mode === "reset" ? "Yeni parola" : "Parola"}<input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? 1 : 12} maxLength={128} />{mode !== "login" && <small>En az 12 karakter kullanın.</small>}</label>}
      {mode === "reset" && <label>Yeni parola (tekrar)<input name="password_confirm" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label>}
      {mode === "login" && <Link className="auth-forgot" href="/forgot-password">Parolamı unuttum</Link>}
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      {state.message && <p className="form-success" role="status">{state.message}</p>}
      {!configured && <p className="form-info">E-posta ve parolanızı yazabilirsiniz. Gerçek hesapla giriş için Supabase bağlantısı henüz kurulmadı. <Link href="/setup">Kurulum bilgilerini gör</Link>.</p>}
      <button className="button primary" disabled={!configured || pending} type="submit">{pending ? "İşlem yapılıyor…" : !configured ? "Hesap bağlantısı bekleniyor" : labels[mode]}</button>
      {!configured && <Link className="button secondary" href="/demo/dashboard">Demo panelini aç</Link>}
    </form>
  );
}
