"use server";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireMembership} from "@/server/auth/session";
import {env} from "@/server/env";
import {validUUID} from "@/lib/validation.mjs";
import {parsePriceKurus} from "@/features/catalog/validation.mjs";
import {validDateRange} from "@/features/hours/validation.mjs";
import {PAYMENT_METHODS} from "./validation.mjs";
export type PaymentState={error?:string};
export async function finishAppointment(_:PaymentState,form:FormData):Promise<PaymentState>{
 if((await headers()).get('origin')!==env.appUrl)return {error:'İstek doğrulanamadı.'};
 const org=String(form.get('organization_id')??''),id=String(form.get('appointment_id')??''),version=String(form.get('version')??''),status=String(form.get('status')??''),date=String(form.get('date')??'');
 if(![org,id].every(validUUID)||!/^\d{1,9}$/.test(version)||!['completed','no_show'].includes(status)||!validDateRange(date,date)||form.get('confirm')!=='yes')return {error:'Durumu seçip işlemi onaylayın.'};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=='owner')return {error:'Bu işlemi yalnızca işletme sahibi yapabilir.'};
 try{
  const {data,error}=await supabase.rpc('finish_appointment',{p_id:id,p_organization_id:org,p_status:status,p_version:Number(version)});
  if(error?.code==='40001')return {error:'Randevu değişti. Sayfayı yenileyip tekrar deneyin.'};
  if(error?.code==='22023')return {error:'Yalnızca başlangıç saati gelmiş, onaylı randevular kapatılabilir.'};
  if(error||data!==id)return {error:'Randevu durumu kaydedilemedi.'};
 }catch{return {error:'Bağlantı kesildi. Aynı formdan tekrar deneyebilirsiniz.'};}
 revalidatePath(`/workspace/${org}/calendar`);revalidatePath(`/workspace/${org}/revenue`);
 redirect(`/workspace/${org}/calendar?date=${date}&edit=${id}&finished=1#appointment-editor`);
}
export async function savePayment(_:PaymentState,form:FormData):Promise<PaymentState>{
 if((await headers()).get('origin')!==env.appUrl)return {error:'İstek doğrulanamadı.'};
 const org=String(form.get('organization_id')??''),id=String(form.get('id')??''),appointment=String(form.get('appointment_id')??''),version=String(form.get('version')??''),date=String(form.get('date')??'');
 const amount=parsePriceKurus(String(form.get('amount')??'')),method=String(form.get('method')??''),reason=String(form.get('reason')??'');
 if(![org,id,appointment].every(validUUID)||!/^\d{1,9}$/.test(version)||!validDateRange(date,date)||amount===null||!Object.hasOwn(PAYMENT_METHODS,method)||form.get('confirm')!=='yes'||(Number(version)>0&&!['amount','method','both'].includes(reason)))return {error:'Alınan tutarı (0–100.000 TL), ödeme yöntemini ve onay kutusunu kontrol edin.'};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=='owner')return {error:'Tahsilatları yalnızca işletme sahibi yönetebilir.'};
 try{
  const {data,error}=await supabase.rpc('save_payment',{p_id:id,p_organization_id:org,p_appointment_id:appointment,p_amount_kurus:amount,p_payment_method:method,p_version:Number(version),p_reason:Number(version)>0?reason:null});
  if(error?.code==='40001'||error?.code==='23505')return {error:'Bu randevunun tahsilat kaydı değişmiş veya zaten oluşturulmuş. Sayfayı yenileyin.'};
  if(error?.code==='22023')return {error:'Önce randevuyu tamamlandı olarak işaretleyin; tutar ve düzeltme bilgilerini kontrol edin.'};
  if(error||data!==id)return {error:'Tahsilat kaydedilemedi. Yetkinizi ve randevuyu kontrol edin.'};
 }catch{return {error:'Bağlantı kesildi. Aynı formdan tekrar denemek ikinci tahsilat oluşturmaz.'};}
 revalidatePath(`/workspace/${org}/calendar`);revalidatePath(`/workspace/${org}/revenue`);
 redirect(`/workspace/${org}/calendar?date=${date}&edit=${appointment}&paid=1#appointment-editor`);
}
