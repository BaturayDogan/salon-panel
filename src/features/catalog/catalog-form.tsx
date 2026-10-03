"use client";
import Link from "next/link";
import {useActionState} from "react";
import {saveCatalog, type CatalogState} from "./actions";
export type CatalogItem = {id:string; name:string; location_id:string; active:boolean; version:number; duration_minutes?:number; price_kurus?:number};
export function CatalogForm({kind,organizationId,locations,item,newId}:{kind:"employees"|"services";organizationId:string;locations:{id:string;name:string}[];item?:CatalogItem;newId:string}) {
  const [state,action,pending] = useActionState(saveCatalog,{} as CatalogState);
  const service = kind === "services";
  return <form action={action} className="account-form catalog-form">
    <input type="hidden" name="kind" value={kind}/><input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="id" value={item?.id ?? newId}/><input type="hidden" name="version" value={item?.version ?? 0}/>
    <label>{service ? "Hizmet adı" : "Ad soyad"}<input name="name" required minLength={2} maxLength={100} defaultValue={item?.name} placeholder={service ? "Örn. Saç kesimi" : "Örn. Deniz Yılmaz"}/></label>
    <label>Şube<select name="location_id" defaultValue={item?.location_id ?? locations[0]?.id} required disabled={!!item}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
    {item && <input type="hidden" name="location_id" value={item.location_id}/>}
    {service && <div className="catalog-fields"><label>Süre (dakika)<input name="duration" type="number" min={5} max={480} step={1} required defaultValue={item?.duration_minutes ?? 30}/></label><label>Liste fiyatı (TL)<input name="price" inputMode="decimal" maxLength={9} required placeholder="450,00" defaultValue={item?.price_kurus !== undefined ? (item.price_kurus/100).toFixed(2).replace('.',',') : undefined}/></label></div>}
    <label>Durum<select name="active" defaultValue={String(item?.active ?? true)}><option value="true">Aktif</option><option value="false">Pasif</option></select><small>Pasif kayıtlar saklanır; yeniden etkinleştirebilirsiniz.</small></label>
    {!service && <p className="form-info">Çalışan kaydı, kişiye uygulamaya giriş yetkisi vermez.</p>}
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    <button className="button primary" disabled={pending || !locations.length}>{pending ? "Kaydediliyor…" : item ? "Değişiklikleri kaydet" : service ? "Hizmet ekle" : "Çalışan ekle"}</button>
    {item && <Link href={`/workspace/${organizationId}/${kind}`} className="catalog-cancel">Düzenlemeyi iptal et</Link>}
  </form>;
}
