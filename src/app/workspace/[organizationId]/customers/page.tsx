import Link from "next/link";
import {randomUUID} from "node:crypto";
import {notFound} from "next/navigation";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
import {CustomerDirectory,CustomerForm,type Customer} from "@/features/customers/customer-directory";
export const dynamic="force-dynamic";
export const metadata={title:"Müşteriler"};
export default async function CustomersPage({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{edit?:string;saved?:string}>}) {
 const {organizationId}=await params,query=await searchParams;
 const {supabase,membership}=await requireMembership(organizationId);
 const owner=membership.role==="owner";
 const [org,result]=await Promise.all([
  supabase.from("organizations").select("name").eq("id",organizationId).maybeSingle(),
  owner?supabase.from("customers").select("id,name,phone,active,version",{count:"exact"}).eq("organization_id",organizationId).order("name").limit(1001):Promise.resolve(null),
 ]);
 if(org.error) throw new Error("İşletme okunamadı.");
 if(!org.data) notFound();
 const setup=result?.error?.code==="PGRST205";
 if(result?.error&&!setup) throw new Error("Müşteri kayıtları şu anda okunamıyor.");
 if((result?.count??0)>1000) throw new Error("Müşteri listesi görüntüleme sınırını aştı. Destekle iletişime geçin.");
 const items=(result?.data??[]) as Customer[],edit=items.find(x=>x.id===query.edit);
 if(query.edit&&!edit) notFound();
 const base=`/workspace/${organizationId}/customers`;
 return <main id="main-content" className="workspace-page catalog-page">
  <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
  <WorkspaceNav organizationId={organizationId} active="customers"/>
  <div className="page-heading"><div><p className="eyebrow">{org.data.name}</p><h1>Müşteriler</h1><p>Müşteri bilgilerini düzenli tutun, aradığınız kişiye kolayca ulaşın.</p></div>{owner&&!setup&&<span className="catalog-total">{items.filter(x=>x.active).length} aktif müşteri</span>}</div>
  {!owner?<section className="card catalog-empty"><h2>Müşteri rehberi işletme sahibine açık.</h2><p>Bu bölümdeki kişisel bilgileri görüntüleme yetkiniz bulunmuyor.</p></section>:setup?<section className="card catalog-empty"><h2>Müşteri yönetimi kurulum bekliyor.</h2><p>Yeni kurulum tamamlandığında müşteri kayıtlarınızı buradan yönetebilirsiniz.</p></section>:<>
   {query.saved==="1"&&<p className="form-success" role="status">Müşteri kaydedildi.</p>}
   <div className="catalog-grid"><CustomerDirectory items={items} base={base}/><aside className="card catalog-editor" id="customer-editor"><p className="eyebrow">{edit?"KAYDI DÜZENLE":"YENİ MÜŞTERİ"}</p><h2>{edit?"Müşteri bilgileri":"Müşteri ekle"}</h2><CustomerForm key={edit?`${edit.id}-${edit.version}`:"new"} organizationId={organizationId} item={edit} newId={randomUUID()}/></aside></div>
   <p className="workspace-note">Aynı telefon numarası bu işletmede bir kez kaydedilir; pasif müşteriler de korunur. Ziyaretleri ve randevuları görmek için müşterinin Geçmiş bağlantısını açın.</p>
  </>}
 </main>;
}
