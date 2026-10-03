import Link from "next/link";
export default function NotFound() {
  return <main id="main-content" className="standalone-state"><span className="eyebrow">404</span><h1>Bu sayfa bulunamadı.</h1><p>Adresi kontrol edebilir veya çalışma alanına dönebilirsiniz.</p><Link href="/dashboard" className="button primary">Genel bakışa dön</Link></main>;
}
