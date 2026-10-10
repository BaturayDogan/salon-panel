import Link from "next/link";
import {randomUUID} from "node:crypto";
import {notFound} from "next/navigation";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
import {AppointmentForm,CancellationForm,type Appointment} from "@/features/appointments/forms";
import {appointmentClock,appointmentDate,shiftDate} from "@/features/appointments/validation.mjs";
import {validDateRange,timeText} from "@/features/hours/validation.mjs";
import {BLOCK_REASONS} from "@/features/blocks/validation.mjs";
import {CalendarScope} from "@/features/appointments/calendar-scope";
import {FinishForm,PaymentForm,type Payment} from "@/features/payments/forms";
import {APPOINTMENT_STATUSES,money} from "@/features/payments/validation.mjs";
export const dynamic="force-dynamic";
export const metadata={title:"Randevu takvimi"};
export default async function CalendarPage({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{date?:string;location?:string;employee?:string;service?:string;edit?:string;saved?:string;cancelled?:string;finished?:string;paid?:string}>}) {
 const {organizationId}=await params,query=await searchParams;
 const {supabase,membership}=await requireMembership(organizationId),owner=membership.role==="owner";
 const today=appointmentDate(new Date().toISOString()),date=query.date&&validDateRange(query.date,query.date)?query.date:today;
 const [org,branches,people,services,assignments,customerResult,links]=await Promise.all([
  supabase.from("organizations").select("name").eq("id",organizationId).maybeSingle(),
  supabase.from("locations").select("id,name").eq("organization_id",organizationId).eq("active",true).order("name"),
  supabase.from("employees").select("id,name,location_id,active",{count:"exact"}).eq("organization_id",organizationId).order("name").limit(1001),
  supabase.from("services").select("id,name,location_id,active,duration_minutes,price_kurus",{count:"exact"}).eq("organization_id",organizationId).order("name").limit(1001),
  supabase.from("employee_services").select("employee_id,service_id,location_id,active",{count:"exact"}).eq("organization_id",organizationId).limit(1001),
  owner?supabase.from("customers").select("id,name",{count:"exact"}).eq("organization_id",organizationId).eq("active",true).order("name").limit(1001):Promise.resolve({data:[],error:null,count:0}),
  owner?Promise.resolve({data:[],error:null}):supabase.from("employee_account_links").select("employee_id").eq("organization_id",organizationId).eq("member_id",membership.id),
 ]);
 if(org.error||branches.error||people.error||services.error||assignments.error||customerResult.error||links.error)throw new Error("Takvim bilgileri okunamıyor.");
 if(!org.data)notFound();
 if([people,services,assignments,customerResult].some(x=>(x.count??0)>1000))throw new Error("Liste sınırı aşıldı.");
 const locations=branches.data??[],employees=people.data??[],catalog=services.data??[];
 const location=query.location===undefined?(locations[0]?.id??""):locations.some(x=>x.id===query.location)?query.location:"";
 const ownIds=new Set((links.data??[]).map(x=>x.employee_id));
 const visibleEmployees=employees.filter(e=>(!location||e.location_id===location)&&(owner||ownIds.has(e.id)));
 const employee=visibleEmployees.some(e=>e.id===query.employee)?query.employee:"";
 let dayQuery=supabase.from("appointments").select("id,location_id,employee_id,customer_id,service_id,customer_name,service_name,duration_minutes,start_at,end_at,status,version",{count:"exact"}).eq("organization_id",organizationId).gte("start_at",`${date}T00:00:00+03:00`).lt("start_at",`${shiftDate(date,1)}T00:00:00+03:00`).order("start_at").limit(1001);
 if(location)dayQuery=dayQuery.eq("location_id",location);
 if(employee)dayQuery=dayQuery.eq("employee_id",employee);
 let blockQuery=supabase.from("time_blocks").select("id,employee_id,location_id,start_minute,end_minute,reason",{count:"exact"}).eq("organization_id",organizationId).eq("on_date",date).eq("active",true).order("start_minute").limit(1001);
 if(location)blockQuery=blockQuery.eq("location_id",location);
 if(employee)blockQuery=blockQuery.eq("employee_id",employee);
 // Employees' calendar shows only their own blocks, even though the blocks page is branch-visible.
 if(!owner)blockQuery=blockQuery.in("employee_id",[...ownIds]);
 if(query.edit&&!owner)notFound();
 const [result,item,blocks]=await Promise.all([
  dayQuery,
  query.edit?supabase.from("appointments").select("id,location_id,employee_id,customer_id,service_id,customer_name,service_name,duration_minutes,start_at,end_at,status,version").eq("id",query.edit).eq("organization_id",organizationId).maybeSingle():Promise.resolve({data:null,error:null}),
  blockQuery,
 ]);
 const setup=result.error?.code==="PGRST205";
 if(result.error&&!setup)throw new Error("Randevular okunamıyor.");
 if((result.count??0)>1000)throw new Error("Günlük randevu sınırı aşıldı.");
 if(blocks.error||(blocks.count??0)>1000)throw new Error("Zaman blokları okunamıyor.");
 const items=(result.data??[]) as Appointment[];
 if(query.edit&&(item.error||!item.data))notFound();
 const edit:Appointment|undefined=item.data??undefined;
 const selectedEmployee=edit?employees.find(x=>x.id===edit.employee_id):visibleEmployees.find(x=>x.id===employee&&x.active)??visibleEmployees.find(x=>x.active);
 const serviceChoices=catalog.filter(s=>s.active&&s.location_id===location&&(assignments.data??[]).some(a=>a.employee_id===selectedEmployee?.id&&a.service_id===s.id&&a.active));
 const selectedService=edit?catalog.find(x=>x.id===edit.service_id):serviceChoices.find(x=>x.id===query.service)??serviceChoices[0];
 const paymentIds=[...new Set([...items.map(x=>x.id),...(edit?[edit.id]:[])])];
 const [paymentResult,slots]=await Promise.all([
  owner&&!setup?supabase.from("transactions").select("id,appointment_id,amount_kurus,payment_method,received_at,version",{count:"exact"}).eq("organization_id",organizationId).in("appointment_id",paymentIds.length?paymentIds:["00000000-0000-0000-0000-000000000000"]).limit(1001):{data:[],error:null,count:0},
  owner&&!setup&&!edit&&location&&selectedEmployee&&selectedService?supabase.rpc("get_available_slots",{p_organization_id:organizationId,p_location_id:location,p_employee_id:selectedEmployee.id,p_service_id:selectedService.id,p_date:date}):{data:[],error:null},
 ]);
 if(slots.error)throw new Error("Uygun saatler okunamıyor.");
 const paymentsSetup=paymentResult.error?.code==="PGRST205";
 if(paymentResult.error&&!paymentsSetup)throw new Error("Tahsilat bilgisi okunamıyor.");
 if((paymentResult.count??0)>1000)throw new Error("Tahsilat liste sınırı aşıldı.");
 const payments=(paymentResult.data??[]) as Payment[];
 const priceResult=owner&&edit?.status==="completed"&&!paymentsSetup?await supabase.rpc("get_appointment_list_price",{p_organization_id:organizationId,p_appointment_id:edit.id}):{data:null,error:null};
 if(priceResult.error)throw new Error("Randevu fiyat bilgisi okunamıyor.");
 const base=`/workspace/${organizationId}/calendar`,dayLabel=new Intl.DateTimeFormat("tr-TR",{dateStyle:"full",timeZone:"Europe/Istanbul"}).format(new Date(date+"T12:00:00+03:00"));
 const canMove=edit?.status==="confirmed"&&Date.parse(edit.start_at)>Date.now();
 return <main id="main-content" className="workspace-page catalog-page calendar-page">
  <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
  <WorkspaceNav organizationId={organizationId} active="calendar"/>
  <div className="page-heading"><div><p className="eyebrow">{org.data.name}</p><h1>Randevu takvimi</h1><p>{owner?"Günün akışını görün, ekibinizin randevularını planlayın.":"Hesabınıza bağlı çalışanın randevuları."}</p></div><Link className="button secondary" href={`${base}?date=${today}&location=${location}`}>Bugüne dön</Link></div>
  {setup?<section className="card catalog-empty"><h2>Takvim kurulum bekliyor.</h2><p>Yeni kurulum tamamlandığında gerçek randevularınızı buradan yöneteceksiniz.</p></section>:<>
   {query.finished==="1"&&<p className="form-success" role="status">Randevu sonucu kaydedildi.</p>}{query.paid==="1"&&<p className="form-success" role="status">Tahsilat bilgisi kaydedildi.</p>}{query.saved==="1"&&<p className="form-success" role="status">Randevu kaydedildi.</p>}{query.cancelled==="1"&&<p className="form-success" role="status">Randevu iptal edildi. Saat yeniden kullanılabilir.</p>}
   <section className="card calendar-scope"><CalendarScope key={`${date}-${location}-${employee}-${selectedService?.id??""}`} base={base} date={date} location={location} employee={employee??""} service={selectedService?.id??""} locations={locations} employees={employees.filter(x=>owner||ownIds.has(x.id))} services={catalog} assignments={assignments.data??[]} owner={owner}/></section>
   <div className={`catalog-grid ${owner?"":"catalog-readonly"}`}>
    <section className="card calendar-agenda" aria-label="Günlük randevular"><div className="calendar-day"><div><p className="eyebrow">GÜNLÜK AKIŞ</p><h2>{dayLabel}</h2></div><div>{date>"2000-01-01"&&<Link aria-label="Önceki gün" href={`${base}?date=${shiftDate(date,-1)}&location=${location}&employee=${employee}`}>←</Link>}{date<"2100-12-31"&&<Link aria-label="Sonraki gün" href={`${base}?date=${shiftDate(date,1)}&location=${location}&employee=${employee}`}>→</Link>}</div></div>
     <div className="calendar-summary"><span><strong>{items.filter(x=>x.status==="confirmed").length}</strong> onaylı</span><span><strong>{items.filter(x=>x.status==="completed").length}</strong> tamamlandı</span><span><strong>{items.filter(x=>x.status==="no_show").length}</strong> gelmedi</span><span><strong>{items.filter(x=>x.status==="cancelled").length}</strong> iptal</span><span><strong>{blocks.data?.length??0}</strong> zaman bloğu</span></div>
     {items.length?<ol className="appointment-list">{items.map(item=><li key={item.id} className={item.status==="cancelled"?"is-cancelled":""}><div className="appointment-time"><strong>{appointmentClock(item.start_at)}</strong><span>{appointmentClock(item.end_at)}</span></div><div className="appointment-details"><strong>{item.customer_name}</strong><span>{item.service_name} · {item.duration_minutes} dk</span><small>{employees.find(x=>x.id===item.employee_id)?.name??"Çalışan"}{!location?` · ${locations.find(x=>x.id===item.location_id)?.name??"Pasif şube"}`:""}</small>{owner&&!paymentsSetup&&item.status==="completed"&&<small className="payment-note">{payments.find(p=>p.appointment_id===item.id)?`Tahsilat: ${money(payments.find(p=>p.appointment_id===item.id)!.amount_kurus)}`:"Tahsilat bekliyor"}</small>}</div><div className="catalog-record-actions"><span className={`catalog-status ${item.status==="cancelled"?"is-inactive":""}`}>{APPOINTMENT_STATUSES[item.status as keyof typeof APPOINTMENT_STATUSES]??item.status}</span>{owner&&["confirmed","completed"].includes(item.status)&&<Link href={`${base}?date=${date}&location=${location}&edit=${item.id}#appointment-editor`}>Yönet</Link>}</div></li>)}</ol>:<div className="catalog-empty"><span className="catalog-empty-symbol" aria-hidden="true">◷</span><h3>Bu gün için randevu yok</h3><p>{owner?"Çalışan ve hizmet seçerek ilk randevunuzu ekleyin.":"Size atanmış randevular burada görünecek."}</p></div>}
     {!!blocks.data?.length&&<section className="calendar-blocks"><h3>Kapalı zamanlar</h3>{blocks.data.map(b=><div key={b.id}><strong>{timeText(b.start_minute)}–{timeText(b.end_minute)}</strong><span>{employees.find(e=>e.id===b.employee_id)?.name??"Çalışan"} · {BLOCK_REASONS[b.reason as keyof typeof BLOCK_REASONS]??"Zaman bloğu"}</span></div>)}<p>Bu süreler randevu veya gelir kaydı değildir.</p></section>}
    </section>
    {owner&&<aside className="card catalog-editor" id="appointment-editor"><p className="eyebrow">{edit?"RANDEVUYU YÖNET":"YENİ RANDEVU"}</p><h2>{edit?"Randevu bilgileri":"Randevu oluştur"}</h2>
     {(!edit||canMove)&&selectedEmployee&&selectedService&&(location||edit)?<AppointmentForm key={edit?`${edit.id}-${edit.version}`:`${date}-${location}-${selectedEmployee.id}-${selectedService.id}`} organizationId={organizationId} location={edit?.location_id??location} employee={selectedEmployee} service={selectedService} customers={customerResult.data??[]} date={date} newId={randomUUID()} item={edit} slots={slots.data??[]}/>:<p className="form-info">{edit?`${edit.customer_name} · ${appointmentClock(edit.start_at)}. Durum: ${APPOINTMENT_STATUSES[edit.status as keyof typeof APPOINTMENT_STATUSES]??edit.status}.`:"Randevu eklemek için bir şube seçin. O şubede aktif çalışan, hizmet eşleştirmesi ve çalışma planı bulunmalıdır."}</p>}
     {edit&&paymentsSetup&&<p className="form-info">Hizmet sonucu ve tahsilat bölümü kurulum bekliyor.</p>}
     {edit?.status==="confirmed"&&!paymentsSetup&&<FinishForm key={`finish-${edit.id}-${edit.version}`} organizationId={organizationId} item={edit} date={date}/>}
     {edit?.status==="completed"&&!paymentsSetup&&typeof priceResult.data==="number"&&<PaymentForm key={`payment-${edit.id}-${payments.find(p=>p.appointment_id===edit.id)?.version??0}`} organizationId={organizationId} item={edit} date={date} payment={payments.find(p=>p.appointment_id===edit.id)} listPrice={priceResult.data} newId={randomUUID()}/>}
     {edit?.status==="confirmed"&&<CancellationForm organizationId={organizationId} item={edit} date={date}/>}
    </aside>}
   </div><p className="workspace-note">Saatler İstanbul saatidir. Randevu kaydı ödeme alındığı anlamına gelmez. Müşteriye otomatik mesaj gönderilmez.</p>
  </>}
 </main>;
}
