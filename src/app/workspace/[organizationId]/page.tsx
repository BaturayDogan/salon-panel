import Link from "next/link";
import {notFound} from "next/navigation";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {appointmentDate,appointmentClock,shiftDate} from "@/features/appointments/validation.mjs";
import {money,monthBounds,validRevenueReport} from "@/features/payments/validation.mjs";

export const metadata = {title: "Genel bakış"};
export const dynamic = "force-dynamic";

export default async function Workspace({params}: {params: Promise<{organizationId: string}>}) {
  const {organizationId} = await params;
  const {supabase, membership} = await requireMembership(organizationId);
  const owner = membership.role === "owner";
  const now = new Date().toISOString(), today = appointmentDate(now), month = monthBounds(today);
  const base = `/workspace/${organizationId}`;
  const dayStart = `${today}T00:00:00+03:00`, dayEnd = `${shiftDate(today, 1)}T00:00:00+03:00`;
  // All appointment reads retain tenant filters and the caller's RLS visibility.
  const dayCount = (status?: string) => {
    let query = supabase.from("appointments").select("id", {count: "exact", head: true})
      .eq("organization_id", organizationId).gte("start_at", dayStart).lt("start_at", dayEnd);
    if (status) query = query.eq("status", status);
    return query;
  };
  const [org, branches, total, confirmed, completed, cancelled, absent, upcoming, daily, monthly] = await Promise.all([
    supabase.from("organizations").select("name").eq("id", organizationId).maybeSingle(),
    supabase.from("locations").select("id,name").eq("organization_id", organizationId).order("name"),
    dayCount(), dayCount("confirmed"), dayCount("completed"), dayCount("cancelled"), dayCount("no_show"),
    supabase.from("appointments").select("id,location_id,customer_name,service_name,start_at,end_at,employees(name)")
      .eq("organization_id", organizationId).eq("status", "confirmed").gt("end_at", now).order("start_at").order("id").limit(5),
    owner ? supabase.rpc("get_revenue_report", {p_organization_id: organizationId, p_date_from: today, p_date_through: today}) : Promise.resolve({data: null, error: null}),
    owner ? supabase.rpc("get_revenue_report", {p_organization_id: organizationId, p_date_from: month.from, p_date_through: month.through}) : Promise.resolve({data: null, error: null}),
  ]);
  if (org.error || branches.error) throw new Error("İşletme bilgileri okunamıyor.");
  if (!org.data) notFound();
  const appointmentResults = [total, confirmed, completed, cancelled, absent, upcoming];
  const calendarSetup = appointmentResults.some(result => result.error?.code === "PGRST205");
  if (appointmentResults.some(result => result.error && result.error.code !== "PGRST205")) throw new Error("Günlük randevu özeti okunamıyor.");
  if (!calendarSetup && [total, confirmed, completed, cancelled, absent].some(result => result.count === null)) throw new Error("Randevu sayıları doğrulanamadı.");
  const revenueSetup = [daily, monthly].some(result => result.error?.code === "PGRST202");
  if ([daily, monthly].some(result => result.error && result.error.code !== "PGRST202")) throw new Error("Tahsilat özeti okunamıyor.");
  if (owner && !revenueSetup && (!validRevenueReport(daily.data) || !validRevenueReport(monthly.data))) throw new Error("Tahsilat özeti doğrulanamadı.");
  type NextAppointment = {id: string; location_id: string; customer_name: string; service_name: string; start_at: string; end_at: string; employees: {name: string} | null};
  const next = (upcoming.data ?? []) as unknown as NextAppointment[];
  const dateLabel = new Intl.DateTimeFormat("tr-TR", {dateStyle: "full", timeZone: "Europe/Istanbul"}).format(new Date(now));
  const roles: Record<string, string> = {owner: "İşletme sahibi", manager: "Yönetici", employee: "Çalışan"};
  return <main id="main-content" className="workspace-page catalog-page overview-page">
    <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
    <WorkspaceNav organizationId={organizationId} active="overview"/>
    <div className="page-heading"><div><p className="eyebrow">{dateLabel}</p><h1>{org.data.name}</h1><p>{roles[membership.role]} · {owner ? "İşletmenizin günlük özeti" : "Erişebildiğiniz randevuların özeti"}</p></div><Link className="button primary" href={`${base}/calendar?date=${today}`}>{owner ? "Randevu ekle" : "Takvimimi aç"}</Link></div>
    {calendarSetup ? <section className="card catalog-empty"><h2>Takvim kurulumu bekleniyor.</h2><p>Randevu yönetimi kurulduğunda günlük özet burada görünecek.</p></section> : <>
      <div className="revenue-metrics overview-metrics">
        {[{label: "Bugünkü kayıtlar", value: total.count, note: "İptal ve gelmedi dahil"}, {label: "Onaylı", value: confirmed.count, note: "Henüz sonuçlandırılmadı"}, {label: "Tamamlanan", value: completed.count, note: "Bugünkü hizmetler"}, {label: "İptal / gelmedi", value: `${cancelled.count ?? 0} / ${absent.count ?? 0}`, note: "Bugünkü randevular"}].map(metric => <section className="card" key={metric.label}><p>{metric.label}</p><strong>{metric.value ?? 0}</strong><small>{metric.note}</small></section>)}
      </div>
      <div className="overview-columns">
        <section className="card overview-agenda"><div className="catalog-list-heading"><div><p className="eyebrow">GÜNÜN DEVAMI</p><h2>Devam eden ve yaklaşan</h2></div><Link href={`${base}/calendar?date=${today}`}>Takvimi gör →</Link></div>
          {next.length ? <ol className="overview-appointments">{next.map((item, index) => {
            const ongoing = Date.parse(item.start_at) <= Date.parse(now);
            const date = appointmentDate(item.start_at);
            return <li key={item.id} className={index === 0 ? "overview-first" : undefined}><div className="overview-time"><strong>{appointmentClock(item.start_at)}</strong><small>{date === today ? "Bugün" : new Intl.DateTimeFormat("tr-TR", {day: "numeric", month: "short", timeZone: "Europe/Istanbul"}).format(new Date(item.start_at))}</small></div><div className="overview-person"><strong>{item.customer_name}</strong><span>{item.service_name} · {item.employees?.name ?? "Çalışan"}</span><small>{branches.data?.find(branch => branch.id === item.location_id)?.name ?? "Şube"} · {ongoing ? "Saat aralığı devam ediyor" : index === 0 ? "Sıradaki randevu" : "Onaylı"}</small></div><Link className="button secondary" href={`${base}/calendar?date=${date}&location=${item.location_id}${owner ? `&edit=${item.id}#appointment-editor` : ""}`}>Görüntüle</Link></li>;
          })}</ol> : <div className="catalog-empty"><h3>Yaklaşan randevu yok</h3><p>Yeni onaylı randevular burada görünecek.</p></div>}
          <p className="workspace-note">En yakın 5 randevu gösterilir. Süresi geçmiş onaylı kayıtları takvimden kontrol edebilirsiniz.</p>
        </section>
        <aside className="card overview-shortcuts"><p className="eyebrow">HIZLI ERİŞİM</p><h2>Günü yönet</h2><Link href={`${base}/blocks`}><strong>Zamanı kapat</strong><span>Mola veya beklenmedik bir durum için</span></Link>{owner && <><Link href={`${base}/customers`}><strong>Müşteriler</strong><span>Müşteri ekle veya bilgilerini düzenle</span></Link><Link href={`${base}/hours`}><strong>Çalışma saatleri</strong><span>Program, molalar ve izinler</span></Link></>}<Link href={`${base}/calendar?date=${today}`}><strong>Uygun saatleri gör</strong><span>{owner ? "Takvimde çalışan ve hizmet seç" : "Kendi randevularını kontrol et"}</span></Link></aside>
      </div>
    </>}
    {owner && <section className="card overview-revenue"><div><p className="eyebrow">KAYDEDİLEN TAHSİLAT</p><h2>İşletmenin hasılatı</h2><p>İptaller ve molalar hasılata eklenmez.</p></div>{revenueSetup ? <p>Tahsilat kurulumu bekleniyor.</p> : <><div><span>Bugün</span><strong>{money(daily.data.total_kurus)}</strong></div><div><span>Bu ay</span><strong>{money(monthly.data.total_kurus)}</strong></div><Link className="button secondary" href={`${base}/revenue`}>Detayları gör</Link></>}</section>}
    <p className="workspace-note">Saatler İstanbul saatidir. Bilgiler sayfa açıldığında güncellenir.{owner && " Tahsilat, sisteme kaydedildiği güne göre hesaplanır; randevunun tamamlanması tek başına gelir oluşturmaz."}</p>
  </main>;
}
