"use client";
import Link from "next/link";
import {useActionState,useState} from "react";
import {saveCustomer,type CustomerState} from "./actions";
export type Customer={id:string;name:string;phone:string;active:boolean;version:number};
export function CustomerDirectory({items,base}:{items:Customer[];base:string}) {
 const [query,setQuery]=useState(""),[status,setStatus]=useState("");
 const term=query.trim().toLocaleLowerCase("tr-TR");
 const digits=term.replace(/[+ ()-]/g,"");
 const filtered=items.filter(x=>(!term||x.name.toLocaleLowerCase("tr-TR").includes(term)||(/^\d+$/.test(digits)&&x.phone.includes(digits)))&&(!status||x.active===(status==="active")));
 // Search stays in this browser: names and phone numbers never enter the URL.
 return <section className="card catalog-list" aria-label="Müşteri listesi">
  <div className="catalog-filters"><label className="catalog-search">Ad veya telefonla ara<input type="search" value={query} onChange={e=>setQuery(e.target.value)} maxLength={100} placeholder="Müşteri ara…"/></label><label>Durum<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Tümü</option><option value="active">Aktif</option><option value="inactive">Pasif</option></select></label></div>
  <div className="catalog-list-heading"><h2>Müşteri rehberiniz</h2><span aria-live="polite">{filtered.length} kayıt</span></div>
  {filtered.length ? <ul className="catalog-records">{filtered.map(item=><li key={item.id}><span className="catalog-avatar" aria-hidden="true">{item.name.slice(0,1).toLocaleUpperCase("tr-TR")}</span><div className="catalog-record-main"><strong>{item.name}</strong><a className="customer-phone" href={`tel:${item.phone}`}>{item.phone}</a></div><div className="catalog-record-actions"><span className={`catalog-status ${item.active?"":"is-inactive"}`}>{item.active?"Aktif":"Pasif"}</span><Link href={`${base}/${item.id}`} aria-label={`${item.name} randevu geçmişi`}>Geçmiş</Link><Link href={`${base}?edit=${item.id}#customer-editor`} aria-label={`${item.name} kaydını düzenle`}>Düzenle</Link></div></li>)}</ul> : <div className="catalog-empty"><span className="catalog-empty-symbol" aria-hidden="true">+</span><h3>{items.length?"Eşleşen müşteri bulunamadı":"İlk müşterinizi ekleyin"}</h3><p>{items.length?"Aramayı veya durum filtresini değiştirin.":"Ad ve telefon bilgileriyle müşteri rehberinizi oluşturmaya başlayın."}</p></div>}
 </section>;
}
export function CustomerForm({organizationId,item,newId}:{organizationId:string;item?:Customer;newId:string}) {
 const [state,action,pending]=useActionState(saveCustomer,{} as CustomerState);
 const [name,setName]=useState(item?.name??""),[phone,setPhone]=useState(item?.phone??""),[active,setActive]=useState(String(item?.active??true));
 return <form action={action} className="account-form catalog-form">
  <input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="id" value={item?.id??newId}/><input type="hidden" name="version" value={item?.version??0}/>
  <label>Ad soyad<input name="name" autoComplete="off" minLength={2} maxLength={100} required value={name} onChange={e=>setName(e.target.value)} placeholder="Örn. Deniz Yılmaz"/></label>
  <label>Telefon<input name="phone" type="tel" autoComplete="off" maxLength={40} required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="05xx xxx xx xx"/><small>Yurt dışı numaralarında +ülke kodunu ekleyin.</small></label>
  <label>Durum<select name="active" value={active} onChange={e=>setActive(e.target.value)}><option value="true">Aktif</option><option value="false">Pasif</option></select></label>
  <p className="form-info">Müşteri eklemek, mesaj göndermez veya randevu oluşturmaz.</p>
  {state.error&&<p className="form-error" role="alert">{state.error}</p>}
  <button className="button primary" disabled={pending}>{pending?"Kaydediliyor…":item?"Değişiklikleri kaydet":"Müşteri ekle"}</button>
  {item&&<Link className="catalog-cancel" href={`/workspace/${organizationId}/customers`}>Düzenlemeyi iptal et</Link>}
 </form>;
}
