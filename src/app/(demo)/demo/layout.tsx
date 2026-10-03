import { Sidebar } from "@/components/layout/sidebar";
import { env } from "@/server/env";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return <div className="app-shell"><Sidebar appName={env.appName} /><div className="main-shell"><header className="topbar"><span>İşletme paneli <span className="topbar-slash">/</span> <strong>Studio 34</strong></span><span className="preview-pill"><span />Önizleme</span></header><main id="main-content" tabIndex={-1}>{children}</main><footer className="page-footer"><span>Salon · İşinize daha çok zaman.</span><span>Örnek çalışma alanı</span></footer></div></div>;
}
