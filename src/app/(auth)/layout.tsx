import Link from "next/link";
import { Icon } from "@/components/ui/icon";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="auth-shell"><aside className="auth-story"><Link href="/login" className="brand"><span className="brand-mark"><Icon name="scissors" size={25} /></span>Salon.</Link><div className="auth-story-copy"><span className="eyebrow">İŞİNİZE DAHA ÇOK ZAMAN.</span><h1>Bir sonraki güzel gün,<br />düzenli bir programla başlar.</h1><p>Randevularınızı, müşterilerinizi ve ekibinizi aynı çalışma alanında buluşturun.</p><div className="auth-story-note"><Icon name="check" size={18} /><span>İşletmenize ait, size özel bir çalışma alanı.</span></div></div><span className="auth-story-footer">Berber ve kuaförler için tasarlandı.</span></aside><main id="main-content" className="auth-content"><div className="auth-card">{children}<div className="auth-demo-link"><Link href="/demo/dashboard">Önce örnek paneli keşfet <Icon name="arrow" size={16} /></Link><small>Demo paneli gerçek müşteri verisi içermez.</small></div></div></main></div>;
}
