import Link from "next/link";
import {randomUUID} from "node:crypto";
import {notFound} from "next/navigation";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
import {AssignmentForm,type Assignment} from "@/features/assignments/assignment-form";
export const dynamic="force-dynamic";
export const metadata={title:"Hizmet eşleştirme"};
export default async function AssignmentsPage({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{edit?:string;saved?:string;location?:string;status?:string}>}) {
 const {organizationId}=await params,query=await searchParams;
 const {supabase,membership}=await requireMembership(organizationId);
 const [org,branches,people,services,result]=await Promise.all([
  supabase.from("organizations").select("name").eq("id",organizationId).maybeSingle(),
  supabase.from("locations").select("id,name").eq("organization_id",organizationId).eq("active",true).order("name"),
  supabase.from("employees").select("id,name,location_id,active",{count:"exact"}).eq("organization_id",organizationId).order("name").limit(1001),
  supabase.from("services").select("id,name,location_id,active,duration_minutes,price_kurus",{count:"exact"}).eq("organization_id",organizationId).order("name").limit(1001),
  supabase.from("employee_services").select("id,location_id,employee_id,service_id,active,version",{count:"exact"}).eq("organization_id",organizationId).order("created_at",{ascending:false}).limit(1001),
 ]);
 const setup=result.error?.code==="PGRST205";
 if(org.error||branches.error||people.error||services.error||(result.error&&!setup)) throw new Error("Hizmet eşleştirmeleri şu anda okunamıyor.");
 if(!org.data) notFound();
 if([people,services,result].some(x=>(x.count??0)>1000)) throw new Error("Liste görüntüleme sınırını aştı. Destekle iletişime geçin.");
 const employees=people.data??[],catalog=services.data??[],locations=branches.data??[],items=(result.data??[]) as Assignment[];
 const owner=membership.role==="owner",edit=items.find(x=>x.id===query.edit);
 if(query.edit&&(!edit||!owner)) notFound();
 const usable=(x:Assignment)=>x.active&&employees.some(e=>e.id===x.employee_id&&e.active)&&catalog.some(s=>s.id===x.service_id&&s.active)&&locations.some(l=>l.id===x.location_id);
 const filtered=items.filter(x=>(!query.location||x.location_id===query.location)&&(!query.status||usable(x)===(query.status==="active")));
 const base=`/workspace/${organizationId}/assignments`;
 return <main id="main-content" className="workspace-page catalog-page">
  <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
  <WorkspaceNav organizationId={organizationId} active="assignments"/>
  <div className="page-heading"><div><p className="eyebrow">{org.data.name}</p><h1>Hizmet eşleştirme</h1><p>Hangi çalışanın hangi hizmetleri verebildiğini belirleyin.</p></div>{!setup&&<span className="catalog-total">{items.filter(usable).length} kullanılabilir eşleştirme</span>}</div>
  {setup?<section className="card catalog-empty"><h2>Hizmet eşleştirme kurulum bekliyor.</h2><p>Kurulum tamamlandığında çalışanlara hizmet atayabilirsiniz.</p></section>:<>
   {query.saved==="1"&&<p className="form-success" role="status">Hizmet eşleştirmesi kaydedildi.</p>}
   <div className={`catalog-grid ${owner?"":"catalog-readonly"}`}><section className="card catalog-list" aria-label="Hizmet eşleştirme listesi">
    <form className="catalog-filters" action={base}><label>Şube<select name="location" defaultValue={query.location??""}><option value="">Tüm şubeler</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label>Durum<select name="status" defaultValue={query.status??""}><option value="">Tümü</option><option value="active">Kullanılabilir</option><option value="inactive">Kullanılamaz</option></select></label><button className="button secondary">Filtrele</button></form>
    <div className="catalog-list-heading"><h2>Ekibin hizmetleri</h2><span>{filtered.length} kayıt</span></div>
    {filtered.length?<ul className="catalog-records">{filtered.map(item=>{
     const employee=employees.find(x=>x.id===item.employee_id),service=catalog.find(x=>x.id===item.service_id),available=usable(item);
     return <li key={item.id}><span className="catalog-avatar" aria-hidden="true">{employee?.name.slice(0,1).toLocaleUpperCase("tr-TR")??"?"}</span><div className="catalog-record-main"><strong>{employee?.name??"Çalışan"}</strong><span>{service?.name??"Hizmet"}</span><small>{locations.find(l=>l.id===item.location_id)?.name??"Pasif şube"}{service?` · ${service.duration_minutes} dk · ${new Intl.NumberFormat("tr-TR",{style:"currency",currency:"TRY"}).format(service.price_kurus/100)}`:""}</small>{item.active&&!available&&<small>Şube, çalışan veya hizmet pasif.</small>}</div><div className="catalog-record-actions"><span className={`catalog-status ${available?"":"is-inactive"}`}>{available?"Aktif":item.active?"Kullanılamaz":"Pasif"}</span>{owner&&<Link href={`${base}?edit=${item.id}#assignment-editor`} aria-label={`${employee?.name} ve ${service?.name} eşleştirmesini düzenle`}>Düzenle</Link>}</div></li>;
    })}</ul>:<div className="catalog-empty"><span className="catalog-empty-symbol" aria-hidden="true">↔</span><h3>{items.length?"Eşleşen kayıt bulunamadı":"İlk hizmeti eşleştirin"}</h3><p>Aynı şubedeki çalışan ve hizmetleri eşleştirerek randevu hazırlığını tamamlayın.</p></div>}
   </section>{owner&&<aside className="card catalog-editor" id="assignment-editor"><p className="eyebrow">{edit?"KAYDI DÜZENLE":"YENİ EŞLEŞTİRME"}</p><h2>{edit?"Eşleştirme durumu":"Çalışana hizmet ata"}</h2><AssignmentForm key={edit?`${edit.id}-${edit.version}`:"new"} organizationId={organizationId} locations={locations} employees={employees} services={catalog} item={edit} newId={randomUUID()}/></aside>}</div>
   <p className="workspace-note">Bir çalışan birden fazla hizmet verebilir. Şube, çalışan veya hizmet pasifse eşleştirme kullanılamaz. Randevu oluşturma bir sonraki aşamada açılacak.</p>
  </>}
 </main>;
}
