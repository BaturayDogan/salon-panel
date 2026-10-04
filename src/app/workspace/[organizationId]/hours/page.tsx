import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {notFound} from 'next/navigation';
import {requireMembership} from '@/server/auth/session';
import {logout} from '@/server/auth/actions';
import {WorkspaceNav} from '@/features/catalog/workspace-nav';
import {WeekForm,LeaveForm,type Week,type Leave} from '@/features/hours/forms';
import {DAY_NAMES,validDateRange} from '@/features/hours/validation.mjs';
export const dynamic='force-dynamic';
export const metadata={title:'Çalışma saatleri'};
export default async function HoursPage({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{location?:string;employee?:string;leave?:string;date?:string;saved?:string}>}){
 const {organizationId}=await params;const q=await searchParams;
 const {supabase,membership}=await requireMembership(organizationId);
 const [org,branches]=await Promise.all([
  supabase.from('organizations').select('name').eq('id',organizationId).maybeSingle(),
  supabase.from('locations').select('id,name').eq('organization_id',organizationId).eq('active',true).order('created_at'),
 ]);
 if(org.error||branches.error)throw new Error('İşletme bilgileri okunamıyor.');
 if(!org.data)notFound();
 const locations=branches.data??[];
 const location=locations.find(x=>x.id===(q.location??locations[0]?.id));
 if(q.location&&!location)notFound();
 const base=`/workspace/${organizationId}/hours`;
 const owner=membership.role==='owner';
 let body;
 if(!location)body=<section className="card catalog-empty"><h2>Aktif bir şube bulunamadı.</h2><p>Çalışma saatlerini görmek için bir şubeye erişiminiz olmalı.</p></section>;
 else{
  const employeesResult=await supabase.from('employees').select('id,name',{count:'exact'}).eq('organization_id',organizationId).eq('location_id',location.id).eq('active',true).order('name').limit(1000);
  if(employeesResult.error)throw new Error('Çalışan listesi okunamıyor.');
  if((employeesResult.count??0)>1000)throw new Error('Çalışan listesi görüntüleme sınırını aştı.');
  const employees=employeesResult.data??[];
  const selectedEmployee=q.employee?employees.find(x=>x.id===q.employee):undefined;
  if(q.employee&&!selectedEmployee)notFound();
  const employeeId=selectedEmployee?.id??'';
  const scope={organizationId,locationId:location.id,employeeId};
  let scheduleQuery=supabase.from('work_schedules').select('id,week,version').eq('organization_id',organizationId).eq('location_id',location.id);
  scheduleQuery=employeeId?scheduleQuery.eq('employee_id',employeeId):scheduleQuery.is('employee_id',null);
  let leaveQuery=supabase.from('time_off').select('id,date_from,date_through,active,version',{count:'exact'}).eq('organization_id',organizationId).eq('location_id',location.id);
  leaveQuery=employeeId?leaveQuery.eq('employee_id',employeeId):leaveQuery.is('employee_id',null);
  const [schedule,leaveResult]=await Promise.all([scheduleQuery.maybeSingle(),leaveQuery.order('date_from',{ascending:false}).limit(1000)]);
  const awaitingSetup=schedule.error?.code==='PGRST205'||leaveResult.error?.code==='PGRST205';
  if(!awaitingSetup&&(schedule.error||leaveResult.error))throw new Error('Çalışma saatleri okunamıyor.');
  if((leaveResult.count??0)>1000)throw new Error('İzin listesi görüntüleme sınırını aştı.');
  const leaves=(leaveResult.data??[]) as Leave[];
  const edit=q.leave?leaves.find(x=>x.id===q.leave):undefined;
  if(q.leave&&(!edit||!owner))notFound();
  const returnUrl=`${base}?location=${location.id}${employeeId?`&employee=${employeeId}`:''}`;
  const week=(schedule.data?.week??DAY_NAMES.map((_,i)=>({day:i+1,slots:[]}))) as Week;
  const date=q.date??new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  let intervals:{start_at:string;end_at:string}[]=[];
  const validDate=validDateRange(date,date);
  if(!awaitingSetup&&employeeId&&validDate){
   const result=await supabase.rpc('get_working_intervals',{p_organization_id:organizationId,p_location_id:location.id,p_employee_id:employeeId,p_date:date});
   if(result.error)throw new Error('Çalışma aralıkları hesaplanamadı.');
   intervals=result.data??[];
  }
  const clock=(s:string)=>new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit'}).format(new Date(s));
  const labelDate=(s:string)=>s.split('-').reverse().join('.');
  body=<>
   <section className="card hours-scope"><form action={base} className="catalog-filters"><label>Şube<select name="location" defaultValue={location.id}>{locations.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></label><button className="button secondary">Şubeyi göster</button></form><nav className="hours-people" aria-label="Program seçimi"><Link href={`${base}?location=${location.id}`} aria-current={!employeeId?'page':undefined}>Şubenin saatleri</Link>{employees.map(e=><Link href={`${base}?location=${location.id}&employee=${e.id}`} key={e.id} aria-current={employeeId===e.id?'page':undefined}>{e.name}</Link>)}</nav></section>
   {awaitingSetup?<section className="card catalog-empty"><h2>Çalışma saatleri henüz etkinleştirilmedi.</h2><p>Kurulum tamamlandığında haftalık programı ve izin günlerini burada yönetebileceksiniz.</p></section>:<>
   {q.saved==='1'&&<p role="status" className="form-success">Değişiklikleriniz kaydedildi.</p>}
   <div className="hours-grid"><section className="card hours-week"><div className="hours-section-heading"><p className="eyebrow">{selectedEmployee?'ÇALIŞAN MESAİSİ':'ŞUBE ÇALIŞMA SAATLERİ'}</p><h2>{selectedEmployee?.name??location.name}</h2><p>{selectedEmployee?'Çalışanın mesaisi, şubenin açık olduğu saatlerle birlikte uygulanır.':'Şubenin kapalı olduğu günlerde hiçbir çalışan için çalışma aralığı oluşmaz.'}</p></div>
    {!schedule.data&&<p className="form-info">Henüz program kaydedilmedi. Günleri ve saatleri seçerek başlayın; program yokken çalışma saati oluşmaz.</p>}
    <WeekForm key={`${location.id}-${employeeId}-${schedule.data?.version??0}`} scope={scope} initialWeek={week} version={schedule.data?.version??0} editable={owner}/>
   </section><div className="hours-side">
    {employeeId&&<section className="card hours-preview"><p className="eyebrow">GÜNLÜK KONTROL</p><h2>Çalışma aralıkları</h2><form action={base} className="account-form"><input type="hidden" name="location" value={location.id}/><input type="hidden" name="employee" value={employeeId}/><label>Tarih<input type="date" name="date" defaultValue={date} required min="2000-01-01" max="2100-12-31"/></label><button className="button secondary">Günü kontrol et</button></form>{!validDate?<p role="alert" className="form-error">Geçerli tarih seçin.</p>:intervals.length?<ul className="hours-intervals">{intervals.map(x=><li key={x.start_at}>{clock(x.start_at)} – {clock(x.end_at)}</li>)}</ul>:<p className="form-info">Bu gün çalışma aralığı yok. Şube ve çalışan programını, kapalı günleri ve izinleri kontrol edin.</p>}<p className="workspace-note">Molalar, izinler ve manuel bloklar düşülür. Burada randevular düşülmeden çalışma aralıkları gösterilir. Randevuya uygun saatler için Takvim bölümünü kullanın.</p></section>}
    {owner&&<section className="card catalog-editor" id="leave-editor"><p className="eyebrow">{employeeId?'ÇALIŞAN İZNİ':'ŞUBE KAPALI GÜNLERİ'}</p><h2>{edit?'Tarih aralığını düzenle':'İstisna ekle'}</h2><LeaveForm key={edit?`${edit.id}-${edit.version}`:`new-${location.id}-${employeeId}`} scope={scope} newId={randomUUID()} item={edit} returnUrl={returnUrl}/></section>}
   </div></div>
   <section className="card hours-leaves"><h2>{employeeId?'İzin günleri':'Şubenin kapalı olduğu tarihler'}</h2><p>Başlangıç ve son gün dahildir. Şube kapanışları tüm çalışanlara uygulanır.</p>{leaves.length?<ul>{leaves.map(l=><li key={l.id}><div><strong>{labelDate(l.date_from)} — {labelDate(l.date_through)}</strong><span className={`catalog-status ${l.active?'':'is-inactive'}`}>{l.active?'Geçerli':'İptal edildi'}</span></div>{owner&&<Link href={`${returnUrl}&leave=${l.id}#leave-editor`}>Düzenle</Link>}</li>)}</ul>:<div className="hours-leaves-empty">Henüz tarih istisnası eklenmedi.</div>}</section>
   </>}
  </>;
 }
 return <main id="main-content" className="workspace-page catalog-page"><header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header><WorkspaceNav organizationId={organizationId} active="hours"/><div className="page-heading"><div><p className="eyebrow">{org.data.name}</p><h1>Çalışma saatleri</h1><p>Haftalık düzen, molalar ve izinler bir arada.</p></div><span className="catalog-total">İstanbul saati</span></div>{body}{!owner&&<p className="workspace-note">Görüntüleme yetkiniz var. Program değişiklikleri için işletme sahibiyle görüşün.</p>}</main>;
}
