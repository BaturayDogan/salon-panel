"use client";
import Link from 'next/link';
import {useActionState,useState} from 'react';
import {saveHours,type HoursState} from './actions';
import {DAY_NAMES,timeText,timeMinutes} from './validation.mjs';
export type Week={day:number;slots:number[][]}[];
export type Leave={id:string;date_from:string;date_through:string;active:boolean;version:number};
type Scope={organizationId:string;locationId:string;employeeId:string};
function ScopeFields({organizationId,locationId,employeeId}:Scope){return <><input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="location_id" value={locationId}/><input type="hidden" name="employee_id" value={employeeId}/></>;}
export function WeekForm({scope,initialWeek,version,editable}:{scope:Scope;initialWeek:Week;version:number;editable:boolean}){
 const [week,setWeek]=useState(initialWeek);
 const [state,action,pending]=useActionState(saveHours,{} as HoursState);
 function change(day:number,slots:number[][]){setWeek(w=>w.map((d,i)=>i===day?{...d,slots}:d));}
 return <form action={action} className="hours-week-form">
  <ScopeFields {...scope}/><input type="hidden" name="mode" value="week"/><input type="hidden" name="version" value={version}/><input type="hidden" name="week" value={JSON.stringify(week)}/>
  {editable && <div className="hours-presets"><button type="button" className="button secondary" disabled={pending} onClick={()=>setWeek(DAY_NAMES.map((_,i)=>({day:i+1,slots:i===6?[]:[[540,1080]]})))}>Pzt–Cmt 09:00–18:00 doldur</button><small>Değişiklikler “Programı kaydet” ile uygulanır.</small></div>}
  <fieldset disabled={!editable||pending} className="hours-days"><legend className="sr-only">Haftalık mesai saatleri</legend>{week.map((day,index)=><div className="hours-day" key={day.day}>
   <div className="hours-day-label"><strong>{DAY_NAMES[index]}</strong><label><input type="checkbox" checked={day.slots.length>0} onChange={e=>change(index,e.target.checked?[[540,1080]]:[])}/> {day.slots.length?'Çalışma günü':'Kapalı / izinli'}</label></div>
   <div className="hours-day-slots">{day.slots.map((slot,s)=><div className="hours-slot" key={s}><label><span>Başlangıç</span><input type="time" required step={60} aria-label={`${DAY_NAMES[index]} ${s+1}. aralık başlangıcı`} value={slot[0]<0?'':timeText(slot[0])} onChange={e=>change(index,day.slots.map((x,j)=>j===s?[timeMinutes(e.target.value),x[1]]:x))}/></label><span className="hours-slot-dash">–</span><label><span>Bitiş</span><input type="time" required step={60} aria-label={`${DAY_NAMES[index]} ${s+1}. aralık bitişi`} value={slot[1]<0?'':timeText(slot[1])} onChange={e=>change(index,day.slots.map((x,j)=>j===s?[x[0],timeMinutes(e.target.value)]:x))}/></label>{editable && <button type="button" className="hours-remove" aria-label={`${DAY_NAMES[index]} ${s+1}. aralığı kaldır`} onClick={()=>change(index,day.slots.filter((_,j)=>j!==s))}>×</button>}</div>)}
   {editable && day.slots.length>0 && day.slots.length<4 && <button type="button" className="hours-add" onClick={()=>change(index,[...day.slots,[-1,-1]])}>+ Çalışma aralığı ekle</button>}
   {!day.slots.length && <span className="hours-closed">Bu gün için çalışma saati yok</span>}</div>
  </div>)}</fieldset>
  <p className="workspace-note">Mola için iki ayrı aralık girin: örneğin 09:00–12:00 ve 13:00–18:00. Günde en fazla 4 aralık tanımlanabilir. Gece yarısını geçen mesailer bu sürümde desteklenmez.</p>
  {state.error && <p className="form-error" role="alert">{state.error}</p>}
  {editable && <button className="button primary hours-save" disabled={pending}>{pending?'Kaydediliyor…':'Programı kaydet'}</button>}
 </form>;
}
export function LeaveForm({scope,newId,item,returnUrl}:{scope:Scope;newId:string;item?:Leave;returnUrl:string}){
 const [state,action,pending]=useActionState(saveHours,{} as HoursState);
 return <form action={action} className="account-form catalog-form">
  <ScopeFields {...scope}/><input type="hidden" name="mode" value="leave"/><input type="hidden" name="id" value={item?.id??newId}/><input type="hidden" name="version" value={item?.version??0}/>
  <label>Başlangıç tarihi<input type="date" name="date_from" required min="2000-01-01" max="2100-12-31" defaultValue={item?.date_from}/></label>
  <label>Son gün (dahil)<input type="date" name="date_through" required min="2000-01-01" max="2100-12-31" defaultValue={item?.date_through}/></label>
  <label>Durum<select name="active" defaultValue={String(item?.active??true)}><option value="true">Geçerli</option><option value="false">İptal edildi</option></select></label>
  <p className="form-info">Seçilen tarihler tam gün kapalı sayılır. İzin nedeni gibi kişisel bilgi toplanmaz.</p>
  {state.error && <p className="form-error" role="alert">{state.error}</p>}
  <button className="button primary" disabled={pending}>{pending?'Kaydediliyor…':item?'Değişiklikleri kaydet':'Tarih aralığını ekle'}</button>
  {item && <Link href={returnUrl} className="catalog-cancel">Düzenlemeyi iptal et</Link>}
 </form>;
}
