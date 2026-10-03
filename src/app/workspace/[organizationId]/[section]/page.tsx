import Link from "next/link";
import {randomUUID} from "node:crypto";
import {notFound} from "next/navigation";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {validUUID} from "@/lib/validation.mjs";
import {CatalogForm, type CatalogItem} from "@/features/catalog/catalog-form";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
export const dynamic = "force-dynamic";
export const metadata = {title:"İşletme yönetimi"};
export default async function CatalogPage({params,searchParams}:{params:Promise<{organizationId:string;section:string}>;searchParams:Promise<{edit?:string;saved?:string;status?:string;location?:string;q?:string}>}) {
 const {organizationId,section} = await params;
 if (section !== "employees" && section !== "services") notFound();
 const query = await searchParams;
 const {supabase,membership} = await requireMembership(organizationId);
 const [orgResult,locationsResult,itemsResult] = await Promise.all([
   supabase.from("organizations").select("name").eq("id",organizationId).maybeSingle(),
   supabase.from("locations").select("id,name").eq("organization_id",organizationId).eq("active",true).order("created_at"),
   supabase.from(section).select(section === "services" ? "id,name,location_id,active,version,duration_minutes,price_kurus" : "id,name,location_id,active,version", {count:"exact"}).eq("organization_id",organizationId).order("name").limit(1001),
 ]);
 if (orgResult.error || locationsResult.error) throw new Error("İşletme bilgileri şu anda okunamıyor.");
 if (!orgResult.data) notFound();
 const awaitingSetup = itemsResult.error?.code === "PGRST205";
 if (itemsResult.error && !awaitingSetup) throw new Error("Kayıtlar şu anda okunamıyor. Lütfen yeniden deneyin.");
 // Never show incomplete results as a complete catalog.
 if ((itemsResult.count ?? 0) > 1000) throw new Error("Bu listedeki kayıt sayısı görüntüleme sınırını aştı. Destekle iletişime geçin.");
 const items = (itemsResult.data ?? []) as unknown as CatalogItem[];
 const locations = locationsResult.data ?? [];
 const owner = membership.role === "owner";
 const service = section === "services";
 const title = service ? "Hizmetler" : "Çalışanlar";
 const edit = query.edit ? items.find(x=>x.id === query.edit) : undefined;
 if (query.edit && (!owner || !validUUID(query.edit) || !edit)) notFound();
 const term = (query.q ?? "").slice(0,100).trim().toLocaleLowerCase("tr-TR");
 const filtered = items.filter(x=>(!term || x.name.toLocaleLowerCase("tr-TR").includes(term)) && (!query.location || x.location_id===query.location) && (query.status === "active" ? x.active : query.status === "inactive" ? !x.active : true));
 const base = `/workspace/${organizationId}/${section}`;
 return <main id="main-content" className="workspace-page catalog-page">
  <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
  <WorkspaceNav organizationId={organizationId} active={section}/>
  <div className="page-heading"><div><p className="eyebrow">{orgResult.data.name}</p><h1>{title}</h1><p>{service ? "Hizmet sürelerini ve liste fiyatlarını tek yerden yönetin." : "Ekibinizi şubelere göre düzenleyin, bilgilerini güncel tutun."}</p></div><span className="catalog-total">{items.filter(x=>x.active).length} aktif {service ? "hizmet" : "çalışan"}</span></div>
  {query.saved === "1" && <p className="form-success" role="status">Kaydınız başarıyla kaydedildi.</p>}
  {awaitingSetup ? <section className="card catalog-empty"><h2>Bu bölüm henüz etkinleştirilmedi.</h2><p>Kurulum tamamlandığında burada {service ? "hizmetlerinizi" : "çalışanlarınızı"} yönetebileceksiniz. Mevcut işletme bilgileriniz korunuyor.</p></section> : <>
  <div className={`catalog-grid ${owner ? "" : "catalog-readonly"}`}>
   <section className="card catalog-list" aria-label={`${title} listesi`}>
    <form className="catalog-filters" action={base}><label className="catalog-search">İsimle ara<input type="search" name="q" defaultValue={query.q} maxLength={100} placeholder={service ? "Hizmet ara…" : "Çalışan ara…"}/></label><label>Şube<select name="location" defaultValue={query.location ?? ""}><option value="">Tüm şubeler</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label>Durum<select name="status" defaultValue={query.status ?? ""}><option value="">Tümü</option><option value="active">Aktif</option><option value="inactive">Pasif</option></select></label><button className="button secondary">Filtrele</button></form>
    <div className="catalog-list-heading"><h2>{service ? "Hizmet listeniz" : "Ekibiniz"}</h2><span>{filtered.length} kayıt</span></div>
    {filtered.length ? <ul className="catalog-records">{filtered.map(item=><li key={item.id}><span className={`catalog-avatar ${service ? "service-avatar" : ""}`} aria-hidden="true">{service ? "₺" : item.name.slice(0,1).toLocaleUpperCase("tr-TR")}</span><div className="catalog-record-main"><strong>{item.name}</strong><small>{locations.find(l=>l.id === item.location_id)?.name ?? "Pasif şube"}{service ? ` · ${item.duration_minutes} dk` : ""}</small>{service && <span className="catalog-price">{new Intl.NumberFormat("tr-TR",{style:"currency",currency:"TRY"}).format((item.price_kurus ?? 0)/100)}</span>}</div><div className="catalog-record-actions"><span className={`catalog-status ${item.active ? "" : "is-inactive"}`}>{item.active ? "Aktif" : "Pasif"}</span>{owner && <Link href={`${base}?edit=${item.id}#catalog-editor`} aria-label={`${item.name} kaydını düzenle`}>Düzenle</Link>}</div></li>)}</ul> : <div className="catalog-empty"><span className="catalog-empty-symbol" aria-hidden="true">{service ? "₺" : "+"}</span><h3>{items.length ? "Eşleşen kayıt bulunamadı" : service ? "İlk hizmetinizi ekleyin" : "Ekibinize ilk kişiyi ekleyin"}</h3><p>{items.length ? "Arama veya filtrelerinizi değiştirerek yeniden deneyin." : service ? "Hizmet adı, süre ve fiyatı tanımlayarak randevu hazırlığına başlayın." : "Çalışanın adını ve görev yapacağı şubeyi belirleyin."}</p>{items.length>0 && <Link href={base}>Filtreleri temizle</Link>}</div>}
   </section>
   {owner && <aside className="card catalog-editor" id="catalog-editor"><p className="eyebrow">{edit ? "KAYDI DÜZENLE" : "YENİ KAYIT"}</p><h2>{edit ? edit.name : service ? "Hizmet ekle" : "Çalışan ekle"}</h2>{locations.length ? <CatalogForm key={edit ? `${edit.id}-${edit.version}` : "new"} kind={section} organizationId={organizationId} locations={locations} item={edit} newId={randomUUID()}/> : <p className="form-info">Kayıt eklemek için aktif bir şube gerekiyor.</p>}</aside>}
  </div>
  <p className="workspace-note">{owner ? "Kayıtları silmek yerine pasife alabilirsiniz. " : "Bu listeyi görüntüleme yetkiniz var. Değişiklikler için işletme sahibiyle görüşün. "}{service ? "Liste fiyatı, tahsil edilen ücret değildir. Çalışana özel hizmet atamaları ve randevu yönetimi sonraki aşamada açılacak." : "Çalışma saatleri ve randevu atamaları sonraki aşamada açılacak."}</p>
  </>}
 </main>;
}
