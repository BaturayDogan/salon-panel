import Link from "next/link";
import {notFound} from "next/navigation";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
import {appointmentDate,appointmentClock,shiftDate} from "@/features/appointments/validation.mjs";
import {validDateRange} from "@/features/hours/validation.mjs";
import {PAYMENT_METHODS,money,monthBounds,validRevenueReport} from "@/features/payments/validation.mjs";
export const dynamic="force-dynamic";
export const metadata={title:"Hasılat"};
type Group={id?:string;name:string;total_kurus:number;count:number};
type Report={total_kurus:number;count:number;methods:Group[];employees:Group[];services:Group[]};
type Receipt={id:string;appointment_id:string;amount_kurus:number;payment_method:string;received_at:string;version:number;appointments:{customer_name:string;service_name:string;start_at:string}};
function Breakdown({title,rows,methods=false}:{title:string;rows:Group[];methods?:boolean}){
 return <section className="card revenue-breakdown"><h2>{title}</h2>{rows.length?<ul>{rows.map(x=><li key={`${x.id??''}-${x.name}`}><div><strong>{methods?PAYMENT_METHODS[x.name as keyof typeof PAYMENT_METHODS]??x.name:x.name}</strong><small>{x.count} işlem</small></div><strong>{money(x.total_kurus)}</strong></li>)}</ul>:<p>Bu gün için tahsilat kaydı yok.</p>}</section>;
}
export default async function RevenuePage({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{date?:string}>}){
 const {organizationId}=await params,query=await searchParams;
 const {supabase,membership}=await requireMembership(organizationId),owner=membership.role==='owner';
 const date=query.date&&validDateRange(query.date,query.date)?query.date:appointmentDate(new Date().toISOString()),month=monthBounds(date);
 const [org,[dayResult,monthResult,receiptResult]]=await Promise.all([
  supabase.from('organizations').select('name').eq('id',organizationId).maybeSingle(),
  owner?Promise.all([
  supabase.rpc('get_revenue_report',{p_organization_id:organizationId,p_date_from:date,p_date_through:date}),
  supabase.rpc('get_revenue_report',{p_organization_id:organizationId,p_date_from:month.from,p_date_through:month.through}),
  supabase.from('transactions').select('id,appointment_id,amount_kurus,payment_method,received_at,version,appointments(customer_name,service_name,start_at)',{count:'exact'}).eq('organization_id',organizationId).gte('received_at',`${date}T00:00:00+03:00`).lt('received_at',`${shiftDate(date,1)}T00:00:00+03:00`).order('received_at',{ascending:false}).limit(1001),
 ]):Promise.resolve([{data:null,error:null},{data:null,error:null},{data:[],error:null,count:0}] as const),
 ]);
 if(org.error)throw new Error('İşletme bilgileri okunamıyor.');if(!org.data)notFound();
 const setup=dayResult.error?.code==='PGRST202'||receiptResult.error?.code==='PGRST205';
 if(!setup&&(dayResult.error||monthResult.error||receiptResult.error))throw new Error('Hasılat okunamıyor.');
 if(owner&&!setup&&(!validRevenueReport(dayResult.data)||!validRevenueReport(monthResult.data)))throw new Error('Hasılat bilgisi doğrulanamadı.');
 if((receiptResult.count??0)>1000)throw new Error('Günlük tahsilat listesi sınırı aşıldı.');
 const day=dayResult.data as Report,monthly=monthResult.data as Report,receipts=(receiptResult.data??[]) as unknown as Receipt[];
 const label=new Intl.DateTimeFormat('tr-TR',{dateStyle:'long',timeZone:'Europe/Istanbul'}).format(new Date(date+'T12:00:00+03:00'));
 return <main id="main-content" className="workspace-page catalog-page revenue-page">
  <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
  <WorkspaceNav organizationId={organizationId} active="revenue"/>
  <div className="page-heading"><div><p className="eyebrow">{org.data.name}</p><h1>Hasılat</h1><p>İşletmenize kaydettiğiniz tahsilatların günlük ve aylık özeti.</p></div>{owner&&<Link className="button secondary" href={`/workspace/${organizationId}/calendar`}>Takvime dön</Link>}</div>
  {!owner?<section className="card catalog-empty"><h2>Bu bölüm işletme sahibine açık.</h2><p>Hasılat ve tahsilat kayıtlarını görüntüleme yetkiniz bulunmuyor.</p></section>:setup?<section className="card catalog-empty"><h2>Tahsilat yönetimi kurulum bekliyor.</h2><p>Yeni kurulum tamamlandığında kaydettiğiniz ücretler burada görünecek.</p></section>:<>
   <section className="card revenue-date"><form className="catalog-filters"><label>Gün<input type="date" name="date" defaultValue={date} min="2000-01-01" max="2100-12-31" required/></label><button className="button secondary">Göster</button><p>{label} · Tüm şubeler</p></form></section>
   <div className="revenue-metrics"><section className="card"><p>Günlük tahsilat</p><strong>{money(day.total_kurus)}</strong><small>{label}</small></section><section className="card"><p>Seçili ay toplamı</p><strong>{money(monthly.total_kurus)}</strong><small>{month.from} — {month.through}</small></section><section className="card"><p>Tahsilat kaydı</p><strong>{day.count}</strong><small>Seçili gün</small></section><section className="card"><p>Ortalama işlem</p><strong>{money(day.count?Math.round(day.total_kurus/day.count):0)}</strong><small>Kaydedilmiş tahsilatlar</small></section></div>
   <p className="form-info">Tutarlar, randevu gününe değil tahsilatın sisteme kaydedildiği güne göre hesaplanır. Tahsilat bekleyen hizmetler, gelmeyen müşteriler, iptaller ve zaman blokları hasılata eklenmez.</p>
   <div className="revenue-groups"><Breakdown title="Ödeme yöntemleri" rows={day.methods} methods/><Breakdown title="Çalışana göre" rows={day.employees}/><Breakdown title="Hizmete göre" rows={day.services}/></div>
   <section className="card revenue-receipts"><div className="catalog-list-heading"><h2>Günün tahsilatları</h2><span>{receipts.length} kayıt</span></div>{receipts.length?<ul className="catalog-records">{receipts.map(t=><li key={t.id}><span className="receipt-time">{appointmentClock(t.received_at)}</span><div className="catalog-record-main"><strong>{t.appointments.customer_name}</strong><small>{t.appointments.service_name} · {PAYMENT_METHODS[t.payment_method as keyof typeof PAYMENT_METHODS]}</small>{t.version>1&&<small>Düzeltilmiş kayıt · sürüm {t.version}</small>}</div><div className="catalog-record-actions"><strong>{money(t.amount_kurus)}</strong><Link href={`/workspace/${organizationId}/calendar?date=${appointmentDate(t.appointments.start_at)}&edit=${t.appointment_id}#appointment-editor`}>İncele / düzelt</Link></div></li>)}</ul>:<div className="catalog-empty"><h3>Henüz tahsilat yok</h3><p>Takvimde tamamlanan bir randevuyu açıp alınan ücreti kaydedebilirsiniz.</p></div>}</section>
   <p className="workspace-note">Tahsilat düzeltmeleri ilk kayıt gününün toplamına yansır. Bu ekran banka veya POS bağlantısı içermez.</p>
  </>}
 </main>;
}
