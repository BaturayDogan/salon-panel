import Link from "next/link";
import { notFound } from "next/navigation";
import { navigation } from "@/lib/navigation";
import { Icon } from "@/components/ui/icon";

export const dynamicParams = false;
export function generateStaticParams() { return navigation.filter(item => item.href !== "/dashboard").map(item => ({ section: item.href.slice(1) })); }
export async function generateMetadata({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return { title: navigation.find(item => item.href === `/${section}`)?.label ?? "Sayfa bulunamadı" };
}
export default async function Section({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = navigation.find(item => item.href === `/${section}`);
  if (!item) notFound();
  return <><div className="page-heading"><div><p className="eyebrow">ÇALIŞMA ALANINIZ</p><h1>{item.label}<span>.</span></h1><p>{item.description}</p></div></div><section className="card empty-state"><span className="empty-icon"><Icon name={item.icon} size={34} /></span><span className="soon-pill">Yakında</span><h2>Bu bölüm hazırlanıyor.</h2><p>İşletmenizi yönetmek için ihtiyaç duyacağınız araçlar burada yer alacak. Şimdilik genel bakış sayfasında örnek bir günü keşfedebilirsiniz.</p><Link href="/demo/dashboard" className="button primary">Genel bakışa dön <Icon name="arrow" size={18} /></Link></section></>;
}
