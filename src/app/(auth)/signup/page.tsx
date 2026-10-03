import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { supabaseConfig } from "@/server/env";
export const metadata = { title: "Hesap oluştur" };
export const dynamic = "force-dynamic";
export default function Signup() {
  return <><p className="eyebrow">YENİ BİR BAŞLANGIÇ</p><h1>İşletmenize yer açın.</h1><p className="auth-description">Önce hesabınızı oluşturun. E-posta doğrulamasının ardından işletmenizi ekleyebilirsiniz.</p><AuthForm mode="signup" configured={Boolean(supabaseConfig)} /><p className="auth-switch">Hesabınız var mı? <Link href="/login">Giriş yapın</Link></p></>;
}
