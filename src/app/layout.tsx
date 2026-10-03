import type { Metadata } from "next";
import { env } from "@/server/env";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${env.appName} · İşletme paneli`, template: `%s · ${env.appName}` },
  description: "Berber ve kuaförler için randevu ve işletme yönetimi. Geliştirme önizlemesi.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="tr"><body><a className="skip-link" href="#main-content">İçeriğe geç</a>{children}</body></html>;
}
