"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { navigation } from "@/lib/navigation";

export function Sidebar({ appName }: { appName: string }) {
  const pathname = usePathname().replace(/^\/demo(?=\/)/, "");
  const [moreOpen, setMoreOpen] = useState(false);
  const mobilePrimary = navigation.slice(0, 4);
  const mobileMore = navigation.slice(4);

  useEffect(() => {
    if (moreOpen) document.querySelector<HTMLAnchorElement>("#mobile-more a")?.focus();
  }, [moreOpen]);

  return (
    <>
      <aside className="sidebar">
        <Link href="/demo/dashboard" className="brand" aria-label={`${appName} ana sayfa`}><span className="brand-mark"><Icon name="scissors" size={23} /></span>{appName}<span className="brand-dot">.</span></Link>
        <span className="mobile-brand-caption">İşletme paneli</span>
        <div className="workspace"><span className="workspace-avatar">S</span><div><strong>Studio 34</strong><small>Örnek işletme</small></div><Icon name="chevron" size={14} /></div>
        <p className="nav-caption">ÇALIŞMA ALANI</p>
        <nav aria-label="Ana menü" className="nav-list">
          {navigation.map(item => (
            <Link key={item.href} href={`/demo${item.href}`} className={`nav-link ${pathname === item.href ? "active" : ""}`} aria-current={pathname === item.href ? "page" : undefined}>
              <Icon name={item.icon} /><span>{item.label}</span>{pathname === item.href && <span className="active-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="setup-card"><span className="setup-icon"><Icon name="spark" /></span><strong>İşinize daha çok zaman.</strong><p>Randevular, müşteriler ve ekibiniz. Hepsi aynı yerde.</p><Link href="/demo/settings">Çalışma alanını keşfet <Icon name="arrow" size={16} /></Link></div>
          <div className="profile"><span className="profile-avatar">SK</span><div><strong>Salon kurucusu</strong><small>Panel önizlemesi</small></div><span className="profile-demo">DEMO</span></div>
        </div>
      </aside>

      <div className="mobile-navigation" onKeyDown={event => {
        if (event.key === "Escape") {
          setMoreOpen(false);
          document.getElementById("mobile-more-toggle")?.focus();
        }
      }}>
        {moreOpen && (
          <nav className="mobile-more" id="mobile-more" aria-label="Diğer bölümler">
            <div className="mobile-more-heading"><strong>Çalışma alanı</strong><button type="button" className="icon-button" aria-label="Diğer bölümleri kapat" onClick={() => { setMoreOpen(false); document.getElementById("mobile-more-toggle")?.focus(); }}><Icon name="close" /></button></div>
            {mobileMore.map(item => <Link href={`/demo${item.href}`} key={item.href} onClick={() => setMoreOpen(false)} aria-current={pathname === item.href ? "page" : undefined}><Icon name={item.icon} /><span>{item.label}</span><Icon name="chevron" size={16} /></Link>)}
          </nav>
        )}
        <nav className="mobile-bottom" aria-label="Mobil menü">
          {mobilePrimary.map(item => <Link key={item.href} href={`/demo${item.href}`} className={pathname === item.href ? "active" : ""} aria-current={pathname === item.href ? "page" : undefined} onClick={() => setMoreOpen(false)}><Icon name={item.icon} size={21} /><span>{item.href === "/dashboard" ? "Özet" : item.label}</span></Link>)}
          <button type="button" id="mobile-more-toggle" aria-expanded={moreOpen} aria-controls="mobile-more" className={mobileMore.some(item => item.href === pathname) || moreOpen ? "active" : ""} onClick={() => setMoreOpen(!moreOpen)}><Icon name={moreOpen ? "close" : "menu"} size={21} /><span>Diğer</span></button>
        </nav>
      </div>
    </>
  );
}
