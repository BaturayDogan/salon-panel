"use client";
import {useActionState,useState} from "react";
import {finishAppointment,savePayment,type PaymentState} from "./actions";
import {PAYMENT_METHODS,money} from "./validation.mjs";
import type {Appointment} from "@/features/appointments/forms";
export type Payment={id:string;appointment_id:string;amount_kurus:number;payment_method:string;received_at:string;version:number};
export function FinishForm({organizationId,item,date}:{organizationId:string;item:Appointment;date:string}){
 const [state,action,pending]=useActionState(finishAppointment,{} as PaymentState);
 const [status,setStatus]=useState('completed'),[confirmed,setConfirmed]=useState(false);
 const started=Date.parse(item.start_at)<=Date.now();
 return <form action={action} className="account-form catalog-form payment-form">
  <h3>Hizmet sonucu</h3><input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="appointment_id" value={item.id}/><input type="hidden" name="version" value={item.version}/><input type="hidden" name="date" value={date}/>
  <label>Durum<select name="status" value={status} onChange={e=>{setStatus(e.target.value);setConfirmed(false);}}><option value="completed">Tamamlandı</option><option value="no_show">Gelmedi</option></select></label>
  <p className="form-info">{!started?'Başlangıç saati gelince bu işlem yapılabilir.':status==='completed'?'Hizmet tamamlanır. Alınan ücreti sonraki adımda ayrıca kaydedebilirsiniz.':'Müşteri gelmedi olarak kaydedilir; tahsilat oluşmaz ve kalan saat açılır.'}</p>
  <label className="payment-confirm"><input type="checkbox" name="confirm" value="yes" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Seçtiğim sonuçla randevuyu kapatmayı onaylıyorum.</label>
  {state.error&&<p className="form-error" role="alert">{state.error}</p>}
  <button className="button primary" disabled={pending||!confirmed||!started}>{pending?'Kaydediliyor…':'Sonucu kaydet'}</button>
 </form>;
}
export function PaymentForm({organizationId,item,date,payment,listPrice,newId}:{organizationId:string;item:Appointment;date:string;payment?:Payment;listPrice:number;newId:string}){
 const [state,action,pending]=useActionState(savePayment,{} as PaymentState);
 const [amount,setAmount]=useState(payment?(payment.amount_kurus/100).toFixed(2).replace('.',','):''),[method,setMethod]=useState(payment?.payment_method??'cash'),[reason,setReason]=useState('amount'),[confirmed,setConfirmed]=useState(false);
 return <form action={action} className="account-form catalog-form payment-form">
  <h3>{payment?'Tahsilat kaydı':'Alınan ücreti kaydet'}</h3>
  <input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="appointment_id" value={item.id}/><input type="hidden" name="id" value={payment?.id??newId}/><input type="hidden" name="version" value={payment?.version??0}/><input type="hidden" name="date" value={date}/>
  <p className="form-info">Randevu oluşturulurken liste fiyatı: <strong>{money(listPrice)}</strong><br/>{payment?'Düzeltme, tahsilatın ilk kaydedildiği günün toplamını günceller. Önceki değer saklanır.':'Ücret henüz alınmadıysa bu formu kaydetmeyin; randevu tahsilat bekliyor olarak kalır.'}</p>
  <label>Gerçekte alınan tutar (TL)<input name="amount" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Örn. 550,00" maxLength={9} required/><small>Ücretsiz hizmet için 0 yazabilirsiniz.</small></label>
  <label>Ödeme yöntemi<select name="method" value={method} onChange={e=>setMethod(e.target.value)}>{Object.entries(PAYMENT_METHODS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  {payment&&<label>Düzeltme nedeni<select name="reason" value={reason} onChange={e=>setReason(e.target.value)}><option value="amount">Tutar yanlış girilmiş</option><option value="method">Ödeme yöntemi yanlış girilmiş</option><option value="both">Tutar ve ödeme yöntemi yanlış girilmiş</option></select></label>}
  <label className="payment-confirm"><input type="checkbox" name="confirm" value="yes" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> {payment?'Düzeltilmiş bilgilerin doğru olduğunu onaylıyorum.':'Bu tutarın alındığını veya hizmetin ücretsiz olduğunu onaylıyorum.'}</label>
  <p className="workspace-note">Bu işlem karttan para çekmez; yalnızca işletmenizin tahsilat kaydını tutar.</p>
  {state.error&&<p className="form-error" role="alert">{state.error}</p>}
  <button className="button primary" disabled={pending||!confirmed}>{pending?'Kaydediliyor…':payment?'Düzeltmeyi kaydet':'Tahsilatı kaydet'}</button>
 </form>;
}
