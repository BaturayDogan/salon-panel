import Link from "next/link";
import {notFound} from "next/navigation";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
import {validUUID} from "@/lib/validation.mjs";
import {appointmentDate,appointmentClock} from "@/features/appointments/validation.mjs";
import {APPOINTMENT_STATUSES} from "@/features/payments/validation.mjs";

export const dynamic = "force-dynamic";
export const metadata = {title: "Müşteri geçmişi"};
const PAGE_SIZE = 20;
type Entry = {id: string; location_id: string; service_name: string; start_at: string; end_at: string; status: string; employees: {name: string; locations: {name: string} | null} | null};
function dateLabel(timestamp: string) {
  return new Intl.DateTimeFormat("tr-TR", {dateStyle: "medium", timeZone: "Europe/Istanbul"}).format(new Date(timestamp));
}
function Entries({items,base}: {items: Entry[]; base: string}) {
  return <ol className="customer-history-list">{items.map(item => <li key={item.id}>
    <div className="customer-history-date"><strong>{dateLabel(item.start_at)}</strong><small>{appointmentClock(item.start_at)}–{appointmentClock(item.end_at)}</small></div>
    <div className="customer-history-service"><strong>{item.service_name}</strong><span>{item.employees?.name ?? "Çalışan"} · {item.employees?.locations?.name ?? "Şube"}</span></div>
    <span className={`catalog-status ${["cancelled", "no_show"].includes(item.status) ? "is-inactive" : ""}`}>{APPOINTMENT_STATUSES[item.status as keyof typeof APPOINTMENT_STATUSES] ?? item.status}</span>
    <Link href={`${base}/calendar?date=${appointmentDate(item.start_at)}&location=${item.location_id}&edit=${item.id}#appointment-editor`}>Takvimde gör</Link>
  </li>)}</ol>;
}
export default async function CustomerHistory({params,searchParams}: {params: Promise<{organizationId: string; customerId: string}>; searchParams: Promise<{page?: string}>}) {
  const {organizationId,customerId} = await params, query = await searchParams;
  const {supabase,membership} = await requireMembership(organizationId);
  // No customer/history reads for non-owners, including manually entered URLs.
  if (membership.role !== "owner" || !validUUID(customerId)) notFound();
  const page = query.page === undefined ? 1 : Number(query.page);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || (query.page !== undefined && !/^[1-9]\d*$/.test(query.page))) notFound();
  const customerResult = await supabase.from("customers").select("id,name,phone,active").eq("organization_id", organizationId).eq("id", customerId).maybeSingle();
  if (customerResult.error) throw new Error("Müşteri bilgisi okunamıyor.");
  if (!customerResult.data) notFound();
  const customer = customerResult.data, base = `/workspace/${organizationId}`, now = new Date().toISOString();
  const scoped = () => supabase.from("appointments").select("id,location_id,service_name,start_at,end_at,status,employees(name,locations(name))", {count: "exact"}).eq("organization_id", organizationId).eq("customer_id", customerId);
  const completed = () => supabase.from("appointments").select("start_at", {count: "exact"}).eq("organization_id", organizationId).eq("customer_id", customerId).eq("status", "completed");
  const [history,upcoming,first,last] = await Promise.all([
    scoped().order("start_at", {ascending: false}).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    scoped().eq("status", "confirmed").gt("end_at", now).order("start_at").order("id").limit(5),
    completed().order("start_at").limit(1),
    completed().order("start_at", {ascending: false}).limit(1),
  ]);
  const results = [history,upcoming,first,last];
  const setup = results.some(result => result.error?.code === "PGRST205");
  if (results.some(result => result.error && result.error.code !== "PGRST205")) throw new Error("Müşterinin randevu geçmişi okunamıyor.");
  if (!setup && (history.count === null || first.count === null)) throw new Error("Ziyaret sayıları doğrulanamadı.");
  const pages = Math.max(1, Math.ceil((history.count ?? 0) / PAGE_SIZE));
  if (!setup && page > pages) notFound();
  const entries = (history.data ?? []) as unknown as Entry[], next = (upcoming.data ?? []) as unknown as Entry[];
  return <main id="main-content" className="workspace-page catalog-page customer-history-page">
    <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
    <WorkspaceNav organizationId={organizationId} active="customers"/>
    <div className="page-heading"><div><p className="eyebrow">MÜŞTERİ KARTI</p><h1>{customer.name}</h1><p><a href={`tel:${customer.phone}`}>{customer.phone}</a> · {customer.active ? "Aktif müşteri" : "Pasif müşteri"}</p></div><div className="setup-actions"><Link className="button secondary" href={`${base}/customers`}>Rehbere dön</Link><Link className="button primary" href={`${base}/customers?edit=${customer.id}#customer-editor`}>Bilgileri düzenle</Link></div></div>
    {setup ? <section className="card catalog-empty"><h2>Randevu geçmişi kurulum bekliyor.</h2><p>Takvim kurulduğunda müşteri ziyaretleri burada görünecek.</p></section> : <>
      <div className="revenue-metrics customer-visit-metrics">
        <section className="card"><p>Tamamlanan ziyaret</p><strong>{first.count}</strong><small>İptal ve gelmedi dahil değil</small></section>
        <section className="card"><p>İlk ziyaret</p><strong>{first.data?.[0] ? dateLabel(first.data[0].start_at) : "Henüz yok"}</strong><small>İlk tamamlanan randevu</small></section>
        <section className="card"><p>Son ziyaret</p><strong>{last.data?.[0] ? dateLabel(last.data[0].start_at) : "Henüz yok"}</strong><small>Son tamamlanan randevu</small></section>
      </div>
      <section className="card customer-history-section"><div className="catalog-list-heading"><h2>Devam eden ve yaklaşan</h2><span>En yakın 5 randevu</span></div>{next.length ? <Entries items={next} base={base}/> : <div className="catalog-empty"><p>Bu müşterinin yaklaşan onaylı randevusu yok.</p></div>}</section>
      <section className="card customer-history-section"><div className="catalog-list-heading"><h2>Tüm randevular</h2><span>{history.count} kayıt</span></div>{entries.length ? <Entries items={entries} base={base}/> : <div className="catalog-empty"><h3>Henüz randevu yok</h3><p>Bu müşteri için oluşturulan randevular burada listelenir.</p></div>}
        {pages > 1 && <nav className="customer-history-pagination" aria-label="Randevu geçmişi sayfaları">{page > 1 && <Link className="button secondary" href={`${base}/customers/${customerId}?page=${page - 1}`}>Önceki</Link>}<span>Sayfa {page} / {pages}</span>{page < pages && <Link className="button secondary" href={`${base}/customers/${customerId}?page=${page + 1}`}>Sonraki</Link>}</nav>}
      </section>
      <p className="workspace-note">Ziyaret bilgileri yalnızca tamamlanan randevulara dayanır. Tüm randevular en yeni tarihten eskiye sıralanır. Saatler İstanbul saatidir.</p>
    </>}
  </main>;
}
