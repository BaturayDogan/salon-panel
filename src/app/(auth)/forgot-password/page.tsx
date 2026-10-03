import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { supabaseConfig } from "@/server/env";
export const metadata = { title: "Parola yenile" };
export const dynamic = "force-dynamic";
export default function ForgotPassword() {
  return <><p className="eyebrow">HESABINIZA YENİDEN ULAŞIN</p><h1>Parolanızı yenileyin.</h1><p className="auth-description">Hesabınızın e-posta adresini girin; yenileme yönergelerini iletelim.</p><AuthForm mode="forgot" configured={Boolean(supabaseConfig)} /><p className="auth-switch"><Link href="/login">Giriş sayfasına dön</Link></p></>;
}
