"use client";
import Link from "next/link";
import {useActionState,useState} from "react";
import {saveAssignment,type AssignmentState} from "./actions";
export type Assignment={id:string;location_id:string;employee_id:string;service_id:string;active:boolean;version:number};
export type Choice={id:string;name:string;location_id:string;active:boolean};
export function AssignmentForm({organizationId,locations,employees,services,item,newId}:{organizationId:string;locations:{id:string;name:string}[];employees:Choice[];services:Choice[];item?:Assignment;newId:string}) {
 const [state,action,pending]=useActionState(saveAssignment,{} as AssignmentState);
 const [location,setLocation]=useState(item?.location_id??locations[0]?.id??"");
 const [employee,setEmployee]=useState(""),[service,setService]=useState(""),[active,setActive]=useState(String(item?.active??true));
 const people=employees.filter(x=>x.location_id===location&&x.active),options=services.filter(x=>x.location_id===location&&x.active);
 return <form action={action} className="account-form catalog-form">
  <input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="id" value={item?.id??newId}/><input type="hidden" name="version" value={item?.version??0}/>
  {item?<><input type="hidden" name="location_id" value={item.location_id}/><input type="hidden" name="employee_id" value={item.employee_id}/><input type="hidden" name="service_id" value={item.service_id}/><p className="form-info">{employees.find(x=>x.id===item.employee_id)?.name??"Çalışan"} · {services.find(x=>x.id===item.service_id)?.name??"Hizmet"}<br/>{locations.find(x=>x.id===item.location_id)?.name??"Pasif şube"}</p></>:<>
   <label>Şube<select name="location_id" value={location} onChange={e=>{setLocation(e.target.value);setEmployee("");setService("");}} required>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
   <label>Çalışan<select key={`employee-${location}`} name="employee_id" value={employee} onChange={e=>setEmployee(e.target.value)} required><option value="" disabled>Çalışan seçin</option>{people.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
   <label>Hizmet<select key={`service-${location}`} name="service_id" value={service} onChange={e=>setService(e.target.value)} required><option value="" disabled>Hizmet seçin</option>{options.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
  </>}
  <label>Durum<select name="active" value={active} onChange={e=>setActive(e.target.value)}><option value="true">Aktif</option><option value="false">Pasif</option></select></label>
  {!item&&(!people.length||!options.length)&&<p className="form-info">Bu şubeye önce aktif bir çalışan ve hizmet ekleyin.</p>}
  <p className="form-info">Hizmetin mevcut süresi ve liste fiyatı kullanılır. Bu işlem gelir kaydı oluşturmaz.</p>
  {state.error&&<p className="form-error" role="alert">{state.error}</p>}
  <button className="button primary" disabled={pending||(!item&&(!people.length||!options.length))}>{pending?"Kaydediliyor…":item?"Değişiklikleri kaydet":"Hizmeti eşleştir"}</button>
  {item&&<Link className="catalog-cancel" href={`/workspace/${organizationId}/assignments`}>Düzenlemeyi iptal et</Link>}
 </form>;
}
