import {randomUUID} from "node:crypto";
import {notFound} from "next/navigation";
import {validUUID} from "@/lib/validation.mjs";
import {publicBookingClient} from "@/server/booking/public-client";
import {appointmentDate, appointmentClock, shiftDate} from "@/features/appointments/validation.mjs";
import {validDateRange} from "@/features/hours/validation.mjs";
import {BookingRequestForm} from "@/features/booking/forms";
export const dynamic = "force-dynamic";
export const metadata = {title: "Online randevu talebi"};
type Service = {id: string; name: string; duration: number; price: number; employees: {id: string; name: string}[]};
type Catalog = {name: string; location: string; services: Service[]};

export default async function PublicBookingPage({params, searchParams}: {params: Promise<{pageId: string}>; searchParams: Promise<{service?: string; employee?: string; date?: string}>}) {
  const {pageId} = await params, query = await searchParams;
  if (!validUUID(pageId)) notFound();
  const client = publicBookingClient();
  const {data, error} = await client.rpc("booking_catalog", {p_page_id: pageId});
  if (error) throw new Error("Randevu sayfası şu anda açılamıyor. Lütfen daha sonra deneyin.");
  if (!data) notFound();
  const catalog = data as Catalog;
  const service = catalog.services.find(item => item.id === query.service) ?? catalog.services[0];
  const employee = service?.employees.find(item => item.id === query.employee) ?? service?.employees[0];
  const today = appointmentDate(Date.now()), maxDate = shiftDate(today, 30);
  const date = typeof query.date === "string" && validDateRange(query.date, query.date) && query.date >= today && query.date <= maxDate ? query.date : today;
  const {data: slots, error: slotError} = employee && service ? await client.rpc("booking_slots", {p_page_id: pageId, p_employee_id: employee.id, p_service_id: service.id, p_date: date}) : {data: [], error: null};
  if (slotError) throw new Error("Uygun saatler şu anda okunamıyor. Lütfen daha sonra deneyin.");
  const times = (slots ?? []).map((slot: {start_at: string}) => appointmentClock(slot.start_at));
  return <main id="main-content" className="public-booking">
    <header className="booking-hero"><p className="eyebrow">{catalog.location} · ONLINE RANDEVU</p><h1>{catalog.name}</h1><p>Size uygun zamanı seçin, işletme sizinle iletişime geçerek randevunuzu onaylasın.</p><span className="booking-badge">İşletme onaylı · Ödeme alınmaz</span></header>
    {!service || !employee ? <section className="card catalog-empty"><h2>Şu anda online talep alınamıyor</h2><p>Lütfen işletmeyle doğrudan iletişime geçin.</p></section> : <div className="public-booking-grid">
      <section className="card booking-choice"><p className="eyebrow">01 · PLANLAYIN</p><h2>Hizmet ve tarih</h2>
        <form method="get" className="account-form">
          <label>Hizmet<select name="service" defaultValue={service.id}>{catalog.services.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Çalışan<select name="employee" key={service.id} defaultValue={employee.id}>{service.employees.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Tarih<input type="date" name="date" defaultValue={date} min={today} max={maxDate} required/></label>
          <button className="button secondary">Uygun saatleri göster</button>
        </form>
        <p className="workspace-note">Hizmeti değiştirdikten sonra uygun saatleri gösterin; o hizmeti veren çalışanlar listelenecektir. Tüm saatler Türkiye saatidir.</p>
        <div className="form-info"><strong>{service.name}</strong><p>{employee.name} · {service.duration} dakika</p><strong>{new Intl.NumberFormat("tr-TR", {style: "currency", currency: "TRY"}).format(service.price / 100)}</strong><p>Seçilen tarih: {date.split("-").reverse().join(".")}</p></div>
      </section>
      <section className="card booking-choice"><p className="eyebrow">02 · TALEP BIRAKIN</p><h2>Randevunuzu planlayalım</h2>
        {!times.length ? <div className="catalog-empty"><h3>Bu gün için uygun saat yok</h3><p>Başka bir tarih veya çalışan seçin.</p></div> : <BookingRequestForm key={`${service.id}-${employee.id}-${date}`} id={randomUUID()} page={pageId} service={service.id} employee={employee.id} date={date} price={service.price} duration={service.duration} times={times}/>}
      </section>
    </div>}
    <footer className="booking-footer">Salon. ile randevu talebi · Talepler saat ayırmaz; kesinleşmesi için işletme onayı gerekir.</footer>
  </main>;
}
