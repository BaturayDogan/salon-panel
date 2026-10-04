import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {notFound} from 'next/navigation';
import {requireMembership} from '@/server/auth/session';
import {logout} from '@/server/auth/actions';
import {WorkspaceNav} from '@/features/catalog/workspace-nav';
import {BlockForm,LinkCodeForm,type TimeBlock} from '@/features/blocks/forms';
import {BLOCK_REASONS,istanbulNowParts} from '@/features/blocks/validation.mjs';
import {validDateRange,timeText} from '@/features/hours/validation.mjs';
export const dynamic='force-dynamic';
export const metadata={title:'Zaman blokları'};
export default async function BlocksPage({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{location?:string;employee?:string;date?:string;edit?:string;saved?:string}>}){
 const {organizationId}=await params;const q=await searchParams;
 const {supabase,membership}=await requireMembership(organizationId);const owner=membership.role==='owner';
 const [org,branches,links]=await Promise.all([
  supabase.from('organizations').select('name').eq('id',organizationId).maybeSingle(),
  supabase.from('locations').select('id,name').eq('organization_id',organizationId).eq('active',true).order('created_at'),
  supabase.from('employee_account_links').select('employee_id,member_id',{count:'exact'}).eq('organization_id',organizationId).limit(1000),
 ]);
 if(org.error||branches.error)throw new Error('İşletme bilgileri okunamadı.');if(!org.data)notFound();
 if(links.error&&links.error.code!=='PGRST205')throw new Error('Çalışan erişimi okunamadı.');
 if((links.count??0)>1000)throw new Error('Hesap listesi görüntüleme sınırını aştı.');
 const locations=branches.data??[];const location=locations.find(x=>x.id===(q.location??locations[0]?.id));
 if(q.location&&!location)notFound();const base=`/workspace/${organizationId}/blocks`;
 let body;
 if(!location)body=<section className="card catalog-empty"><h2>Erişebildiğiniz aktif şube yok.</h2></section>;
 else if(links.error)body=<section className="card catalog-empty"><h2>Zaman blokları henüz etkinleştirilmedi.</h2><p>Kurulum tamamlandığında müşteri randevusu oluşturmadan zaman kapatabileceksiniz.</p></section>;
 else{
  const employeesResult=await supabase.from('employees').select('id,name',{count:'exact'}).eq('organization_id',organizationId).eq('location_id',location.id).eq('active',true).order('name').limit(1000);
  if(employeesResult.error||(employeesResult.count??0)>1000)throw new Error('Çalışan listesi okunamadı.');
  const employees=employeesResult.data??[];
  const self=links.data?.find(x=>x.member_id===membership.id);
  const chosen=q.employee??employees.find(e=>e.id===self?.employee_id)?.id??employees[0]?.id;
  const employee=employees.find(e=>e.id===chosen);if(q.employee&&!employee)notFound();
  const date=q.date??istanbulNowParts().date;
  if(!validDateRange(date,date))notFound();
  const returnUrl=`${base}?location=${location.id}${employee?`&employee=${employee.id}`:''}&date=${date}`;
  let records:TimeBlock[]=[];let intervals:{start_at:string;end_at:string}[]=[];
  if(employee){
   const [blocks,hours]=await Promise.all([
    supabase.from('time_blocks').select('id,on_date,start_minute,end_minute,reason,active,version',{count:'exact'}).eq('organization_id',organizationId).eq('location_id',location.id).eq('employee_id',employee.id).eq('on_date',date).order('start_minute').limit(1000),
    supabase.rpc('get_working_intervals',{p_organization_id:organizationId,p_location_id:location.id,p_employee_id:employee.id,p_date:date}),
   ]);
   if(blocks.error||hours.error||(blocks.count??0)>1000)throw new Error('Zaman blokları okunamadı.');records=(blocks.data??[]) as TimeBlock[];intervals=hours.data??[];
  }
  const canManage=!!employee&&(owner||self?.employee_id===employee.id);
  const edit=q.edit?records.find(x=>x.id===q.edit):undefined;if(q.edit&&(!edit||!canManage))notFound();
  const clock=(s:string)=>new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit'}).format(new Date(s));
  body=<>
   <section className="card hours-scope"><form action={base} className="catalog-filters"><label>Şube<select name="location" defaultValue={location.id}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><button className="button secondary">Şubeyi göster</button></form><nav className="hours-people" aria-label="Çalışan seçimi">{employees.map(e=><Link key={e.id} href={`${base}?location=${location.id}&employee=${e.id}&date=${date}`} aria-current={employee?.id===e.id?'page':undefined}>{e.name}{self?.employee_id===e.id?' · Siz':''}</Link>)}</nav></section>
   {q.saved==='1'&&<p className="form-success" role="status">Zaman bloğu kaydedildi. Gelir kaydı oluşturulmadı.</p>}
   {!employee?<section className="card catalog-empty"><h2>Önce bir çalışan ekleyin.</h2><Link href={`/workspace/${organizationId}/employees`}>Çalışanlara git</Link></section>:<>
   <div className="catalog-grid"><section className="card block-day"><div className="hours-section-heading"><p className="eyebrow">MÜŞTERİ RANDEVUSU DEĞİL</p><h2>{employee.name}</h2><p>Yemek, acil durum ve kişisel zamanlar için ayrılan süreler.</p></div>
    <form action={base} className="catalog-filters"><input type="hidden" name="location" value={location.id}/><input type="hidden" name="employee" value={employee.id}/><label>Gün<input type="date" name="date" defaultValue={date} required min="2000-01-01" max="2100-12-31"/></label><button className="button secondary">Göster</button></form>
    {records.length?<ul className="block-records">{records.map(x=><li key={x.id}><div><strong>{timeText(x.start_minute)} – {timeText(x.end_minute)}</strong><small>{BLOCK_REASONS[x.reason as keyof typeof BLOCK_REASONS]??'Diğer'}</small></div><div className="catalog-record-actions"><span className={`catalog-status ${x.active?'block-active':'is-inactive'}`}>{x.active?'Zaman kapalı':'İptal edildi'}</span>{canManage&&<Link href={`${returnUrl}&edit=${x.id}#block-editor`}>Düzenle / iptal et</Link>}</div></li>)}</ul>:<div className="catalog-empty"><h3>Bu gün için zaman bloğu yok.</h3><p>Yeni bloklar burada ayrı bir kayıt olarak görünür.</p></div>}
    <section className="block-remaining"><h3>Bloklar sonrası çalışma aralıkları</h3>{intervals.length?<ul className="hours-intervals">{intervals.map(x=><li key={x.start_at}>{clock(x.start_at)} – {clock(x.end_at)}</li>)}</ul>:<p className="form-info">Çalışma aralığı yok. Mesai programı, izinler veya bloklar nedeniyle kapalı olabilir.</p>}<p className="workspace-note">Burada randevular düşülmeden çalışma aralıkları gösterilir. Randevuya uygun saatler için Takvim bölümünü kullanın. Hasılat yalnızca gerçek hizmet tahsilatlarından hesaplanacak.</p></section>
   </section><div className="hours-side">
    {canManage?<section className="card catalog-editor" id="block-editor"><p className="eyebrow">{edit?'BLOĞU DÜZENLE':'YENİ ZAMAN BLOĞU'}</p><h2>{edit?'Kapalı zamanı güncelle':'Zamanı kapat'}</h2><BlockForm key={edit?`${edit.id}-${edit.version}`:`new-${employee.id}-${date}`} org={organizationId} location={location.id} employee={employee.id} newId={randomUUID()} item={edit} date={date} returnUrl={returnUrl}/></section>:<section className="card catalog-editor"><h2>Kendi zamanınızı yönetin</h2><p className="workspace-note">Bu çalışanın zamanını değiştirme yetkiniz yok. Hesabınızı kendi profilinize bağlamak için işletme sahibinden kod alabilirsiniz.</p><Link href="/team/join" className="button secondary">Bağlantı kodunu gir</Link></section>}
    {owner&&<section className="card catalog-editor"><p className="eyebrow">ÇALIŞAN HESABI</p><h2>Kendi zamanını yönetsin</h2>{links.data?.some(x=>x.employee_id===employee.id)?<p className="form-info">Bu çalışan bir giriş hesabına bağlı. Yetkileri ve şube erişimi aktif olduğu sürece kendi bloklarını yönetebilir.</p>:<LinkCodeForm key={employee.id} org={organizationId} employee={employee.id}/>}</section>}
   </div></div>
   </>}
  </>;
 }
 return <main id="main-content" className="workspace-page catalog-page"><header className="onboarding-top"><Link href="/dashboard" className="brand">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header><WorkspaceNav organizationId={organizationId} active="blocks"/><div className="page-heading"><div><p className="eyebrow">{org.data.name}</p><h1>Zaman blokları</h1><p>Takvimi kapatın, hasılatı etkilemeyin.</p></div><span className="catalog-total">İstanbul saati</span></div>{body}</main>;
}
