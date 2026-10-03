import { randomUUID } from "node:crypto";
import Link from "next/link";
import { requireUser } from "@/server/auth/session";
import { logout } from "@/server/auth/actions";
import { OnboardingForm } from "@/components/auth/onboarding-form";
export const metadata = { title: "İşletme oluştur" };
export const dynamic = "force-dynamic";
export default async function Onboarding() {
  await requireUser();
  return <main id="main-content" className="onboarding-page"><div className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></div><div className="onboarding-card card"><p className="eyebrow">ÇALIŞMA ALANINIZI HAZIRLAYALIM</p><h1>İşletmenizin adıyla başlayalım.</h1><p className="auth-description">Bir işletme, ilk şube ve size ait yönetici erişimi birlikte oluşturulacak.</p><OnboardingForm requestId={randomUUID()} /></div><p className="workspace-note">Çalışan olarak katılıyorsanız <Link href="/team/join">işletme sahibinin bağlantı kodunu girin</Link>.</p></main>;
}
