import Link from "next/link";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {env} from "@/server/env";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
import {BookingPageForm, BookingReviewForm} from "@/features/booking/forms";
export const dynamic = "force-dynamic";
export const metadata = {title: "Randevu talepleri"};
export default async function BookingPage({params, searchParams}: {params: Promise<{organizationId: string}>; searchParams: Promise<{status?: string; page?: string}>}) {
  const {organizationId} = await params, query = await searchParams;
  const {supabase, membership} = await requireMembership(organizationId);
  const owner = membership.role === "owner", status = ["approved", "rejected"].includes(query.status ?? "") ? query.status! : "pending";
  const page = /^\d{1,5}$/.test(query.page ?? "") ? Math.max(1, Number(query.page)) : 1;
  const [locations, pages, requests] = owner ? await Promise.all([
    supabase.from("locations").select("id,name,active").eq("organization_id", organizationId).order("name"),
    supabase.from("booking_pages").select("id,location_id,enabled,version").eq("organization_id", organizationId),
    supabase.from("booking_requests").select("id,location_id,customer_name,phone,service_name,price_kurus,duration_minutes,start_at,created_at,status,source,appointment_id,employees(name),whatsapp_outbox(event,state,reason)", {count: "exact"}).eq("organization_id", organizationId).eq("status", status).order("created_at", {ascending: false}).order("id").range((page - 1) * 20, page * 20 - 1),
  ]) : [{data: [], error: null}, {data: [], error: null}, {data: [], error: null, count: 0}];
  const setup = [pages, requests].some(result => ["PGRST205", "PGRST200", "42703"].includes(result.error?.code ?? ""));
  if ([locations, pages, requests].some(result => result.error && !["PGRST205", "PGRST200", "42703"].includes(result.error.code))) throw new Error("Online randevu bilgileri okunamıyor.");
  return <main id="main-content" className="workspace-page catalog-page">
    <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
    <WorkspaceNav organizationId={organizationId} active="booking"/>
    <div className="page-heading"><div><p className="eyebrow">RANDEVU TALEPLERİ</p><h1>Randevu talepleri</h1><p>Web ve WhatsApp taleplerini tek yerden değerlendirin.</p></div></div>
    {!owner ? <section className="card catalog-empty"><h2>Bu bölüm işletme sahibine açık.</h2></section> : setup ? <section className="card workspace-ready"><h2>Randevu talepleri kurulumu bekleniyor</h2><p>009 kurulumu tamamlandıysa yalnızca yeni 010 numaralı WhatsApp talep güncellemesini uygulayın.</p></section> : <>
      <section className="card customer-history-section"><h2>Web bağlantıları · İsteğe bağlı</h2><p>Bağlantılar siz açana kadar kapalıdır. Talepler takvimi doldurmaz; onay sırasında müsaitlik tekrar kontrol edilir.</p>
        <p className="workspace-note">Yerel adres yalnızca uygulamanın çalıştığı bilgisayarda açılır. Müşterilerle paylaşmak için internetten erişilebilir yayın adresi gerekir.</p>
        {locations.data?.map(location => {const item = pages.data?.find(p => p.location_id === location.id); return <article key={location.id} className="booking-location"><h3>{location.name}{!location.active && " · Pasif"}</h3>
          {item?.enabled && <p><Link href={`/book/${item.id}`} target="_blank" rel="noopener noreferrer">{env.appUrl}/book/{item.id}</Link></p>}
          {(location.active || item?.enabled) && <BookingPageForm key={`${location.id}-${item?.version ?? 0}`} organizationId={organizationId} locationId={location.id} enabled={item?.enabled ?? false} version={item?.version ?? 0}/>}

          </article>;})}
      </section>
      <section className="card customer-history-section"><h2>Randevu talepleri</h2><p className="workspace-note">Bu ekran açıkken talepler 15 saniyede bir otomatik kontrol edilir.</p><nav className="booking-buttons" aria-label="Talep durumu">{[{id: "pending", label: "Bekleyen"}, {id: "approved", label: "Onaylanan"}, {id: "rejected", label: "Reddedilen"}].map(item => <Link key={item.id} aria-current={status === item.id ? "page" : undefined} className="button secondary" href={`?status=${item.id}`}>{item.label}</Link>)}</nav>
        <p className="workspace-note">Web taleplerinde telefon doğrulanmaz; müşteriyi arayıp teyit edin. WhatsApp taleplerinde numara gelen mesajdan alınır. 24 saatten eski veya başlangıcı geçmiş talepler onaylanamaz. WhatsApp bildirimlerinin durumu talebin altında görünür; web taleplerinde sonucu kendiniz bildirin.</p>
        {!requests.data?.length && <div className="catalog-empty"><h3>Bu listede talep yok</h3></div>}
        {requests.data?.map(request => {const expired = Date.parse(request.start_at) <= Date.now() || Date.parse(request.created_at) <= Date.now() - 86400000; const employee = Array.isArray(request.employees) ? request.employees[0] : request.employees;
          return <article className="booking-location" key={request.id}><p className="eyebrow">{request.source === "whatsapp" ? "WhatsApp" : "Web"}</p><h3>{request.customer_name}</h3><p><a href={`tel:${request.phone}`}>{request.phone}</a> · {request.service_name} · {employee?.name}</p><p>{locations.data?.find(loc => loc.id === request.location_id)?.name} · {new Intl.DateTimeFormat("tr-TR", {dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul"}).format(new Date(request.start_at))}</p><p>{request.duration_minutes} dakika · {new Intl.NumberFormat("tr-TR", {style: "currency", currency: "TRY"}).format(request.price_kurus / 100)}</p>
            {request.status === "pending" ? <>{expired && <p className="form-info">Talebin onay süresi doldu.</p>}<BookingReviewForm organizationId={organizationId} id={request.id} expired={expired} whatsapp={request.source === "whatsapp"}/></> : <p>{request.status === "approved" ? "Takvime işlendi" : "Reddedildi"}</p>}
          {request.source === "whatsapp" && <div className="workspace-note" aria-live="polite">{request.whatsapp_outbox?.filter(message => message.event === request.status).map(message => <p key={message.event}>WhatsApp: {message.state === "queued" ? "Gönderim bekliyor (bağlantı ve gönderim servisi gerekli)" : message.state === "sending" ? "Gönderiliyor" : message.state === "accepted" ? "Meta kabul etti; teslim bilgisi henüz yok" : message.state === "unknown" ? "Gönderim sonucu belirsiz; tekrar göndermeden kontrol edin" : message.reason === "template_required" ? "Yanıt süresi doldu; onaylı mesaj şablonu gerekli" : "Gönderilemedi; müşteriye ayrıca bilgi verin"}</p>)}</div>}
          </article>;})}
        <nav className="booking-buttons" aria-label="Talep sayfaları">{page > 1 && <Link href={`?status=${status}&page=${page - 1}`}>Önceki</Link>}{page * 20 < (requests.count ?? 0) && <Link href={`?status=${status}&page=${page + 1}`}>Sonraki</Link>}</nav>
      </section>
    </>}
  </main>;
}
