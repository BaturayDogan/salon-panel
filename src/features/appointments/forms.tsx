"use client";
import Link from "next/link";
import {useActionState,useState} from "react";
import {saveAppointment,cancelAppointment,type AppointmentState} from "./actions";
import {appointmentClock,appointmentDate} from "./validation.mjs";
export type Appointment={id:string;location_id:string;employee_id:string;customer_id:string;service_id:string;customer_name:string;service_name:string;duration_minutes:number;start_at:string;end_at:string;status:string;version:number};
export function AppointmentForm({organizationId,location,employee,service,customers,date,newId,item,slots}:{organizationId:string;location:string;employee:{id:string;name:string};service:{id:string;name:string;duration_minutes:number;price_kurus:number};customers:{id:string;name:string}[];date:string;newId:string;item?:Appointment;slots:{start_at:string;end_at:string}[]}) {
 const [state,action,pending]=useActionState(saveAppointment,{} as AppointmentState);
 const [day,setDay]=useState(item?appointmentDate(item.start_at):date),[time,setTime]=useState(item?appointmentClock(item.start_at):""),[customer,setCustomer]=useState(item?.customer_id??"");
 const duration=item?.duration_minutes??service.duration_minutes;
 return <form action={action} className="account-form catalog-form">
  <input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="id" value={item?.id??newId}/><input type="hidden" name="version" value={item?.version??0}/><input type="hidden" name="location_id" value={location}/><input type="hidden" name="employee_id" value={employee.id}/><input type="hidden" name="service_id" value={service.id}/>
  <p className="form-info"><strong>{employee.name}</strong><br/>{item?.service_name??service.name} · {duration} dakika{!item&&<> · {new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(service.price_kurus/100)}</>}</p>
  {item?<><input type="hidden" name="customer_id" value={item.customer_id}/><p><strong>{item.customer_name}</strong></p></>:<label>Müşteri<select name="customer_id" value={customer} onChange={e=>setCustomer(e.target.value)} required><option value="" disabled>Müşteri seçin</option>{customers.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><small>Listede yoksa <Link href={`/workspace/${organizationId}/customers`}>müşteri ekleyin</Link>.</small></label>}
  <div className="catalog-fields"><label>Tarih<input type="date" name="date" value={day} onChange={e=>setDay(e.target.value)} min="2000-01-01" max="2100-12-31" required/></label><label>Başlangıç<input type="time" name="time" value={time} onChange={e=>setTime(e.target.value)} step={60} required/></label></div>
  {!item&&day===date&&<fieldset className="appointment-slots"><legend>Uygun başlangıç saatleri</legend>{slots.length?<div>{slots.map(s=><button key={s.start_at} type="button" aria-pressed={time===appointmentClock(s.start_at)} onClick={()=>setTime(appointmentClock(s.start_at))}>{appointmentClock(s.start_at)}</button>)}</div>:<p>Bu gün için uygun saat bulunamadı. Çalışma planı, izinler, bloklar ve randevuları kontrol edin.</p>}</fieldset>}
  <p className="workspace-note">{item?"Tarih ve saat değişir; müşteri, çalışan, hizmet ve kayıtlı süre korunur.":day===date?"Öneriler 15 dakikalık adımlarla gösterilir. Saati elle de girebilirsiniz.":"Tarih değişti. Bu tarihin önerilerini görmek için üstteki gün filtresini kullanın."} Saat, kaydederken tekrar kontrol edilir.</p>
  {state.error&&<p className="form-error" role="alert">{state.error}</p>}
  <button className="button primary" disabled={pending||(!item&&!customers.length)}>{pending?"Kaydediliyor…":item?"Randevuyu taşı":"Randevu oluştur"}</button>
  {item&&<Link className="catalog-cancel" href={`/workspace/${organizationId}/calendar?date=${date}&location=${location}`}>Düzenlemeyi kapat</Link>}
 </form>;
}
export function CancellationForm({organizationId,item,date}:{organizationId:string;item:Appointment;date:string}) {
 const [state,action,pending]=useActionState(cancelAppointment,{} as AppointmentState);
 const [confirmed,setConfirmed]=useState(false);
 return <form action={action} className="appointment-cancel">
  <input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="id" value={item.id}/><input type="hidden" name="version" value={item.version}/><input type="hidden" name="date" value={date}/>
  <label><input type="checkbox" name="confirm" value="yes" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Bu randevuyu iptal etmek istiyorum.</label>
  <p>İptal edilen saat yeniden açılır. Müşteriye otomatik mesaj gönderilmez.</p>
  {state.error&&<p className="form-error" role="alert">{state.error}</p>}
  <button className="button secondary" disabled={pending||!confirmed}>{pending?"İptal ediliyor…":"Randevuyu iptal et"}</button>
 </form>;
}
