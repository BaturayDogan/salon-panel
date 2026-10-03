import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { supabaseConfig } from "@/server/env";
export const metadata = { title: "Giriş yap" };
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const messages: Record<string, string> = { verify: "Giriş yapmadan önce e-posta adresinizi doğrulayın.", "password-updated": "Parolanız güncellendi. Yeni parolanızla giriş yapabilirsiniz.", "link-expired": "Bağlantı geçersiz veya süresi dolmuş. Yeni bir bağlantı isteyin." };
  return <><p className="eyebrow">TEKRAR HOŞ GELDİNİZ</p><h1>Çalışma alanınıza giriş yapın.</h1><p className="auth-description">Programınız ve ekibiniz sizi bekliyor.</p>{notice && messages[notice] && <p className="form-info" role="status">{messages[notice]}</p>}<AuthForm mode="login" configured={Boolean(supabaseConfig)} /><p className="auth-switch">Henüz hesabınız yok mu? <Link href="/signup">Hesap oluşturun</Link></p></>;
}
