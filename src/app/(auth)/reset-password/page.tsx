import { AuthForm } from "@/components/auth/auth-form";
import { requireUser } from "@/server/auth/session";
export const metadata = { title: "Yeni parola" };
export const dynamic = "force-dynamic";
export default async function ResetPassword() {
  await requireUser();
  return <><p className="eyebrow">GÜVENLİ BİR BAŞLANGIÇ</p><h1>Yeni parolanızı belirleyin.</h1><p className="auth-description">Başka hesaplarınızda kullanmadığınız bir parola seçin.</p><AuthForm mode="reset" configured /></>;
}
