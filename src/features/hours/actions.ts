"use server";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireMembership} from "@/server/auth/session";
import {env} from "@/server/env";
import {validUUID} from "@/lib/validation.mjs";
import {validWeek,validDateRange} from "./validation.mjs";
export type HoursState={error?:string};
export async function saveHours(_:HoursState,form:FormData):Promise<HoursState>{
 if((await headers()).get('origin')!==env.appUrl)return {error:'İstek doğrulanamadı. Sayfayı yenileyin.'};
 const org=String(form.get('organization_id')??''),location=String(form.get('location_id')??''),employee=String(form.get('employee_id')??'');
 const mode=String(form.get('mode')??''),revision=String(form.get('version')??'');
 if(!validUUID(org)||!validUUID(location)||(employee&&!validUUID(employee))||!/^\d{1,9}$/.test(revision)||!['week','leave'].includes(mode))return {error:'Kayıt bilgileri geçersiz. Sayfayı yenileyin.'};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=='owner')return {error:'Çalışma saatlerini yalnızca işletme sahibi değiştirebilir.'};
 try {
  let result;
  if(mode==='week'){
   const raw=String(form.get('week')??'');
   if(raw.length>4000)return {error:'Program bilgisi çok uzun.'};
   let week;try{week=JSON.parse(raw);}catch{return {error:'Program okunamadı.'};}
   if(!validWeek(week))return {error:'Saatleri sırayla girin. Bitiş başlangıçtan sonra olmalı; aralıklar çakışmamalıdır.'};
   result=await supabase.rpc('save_work_schedule',{p_organization_id:org,p_location_id:location,p_employee_id:employee||null,p_week:week,p_version:Number(revision)});
  }else{
   const id=String(form.get('id')??''),from=String(form.get('date_from')??''),through=String(form.get('date_through')??''),active=String(form.get('active')??'');
   if(!validUUID(id)||!validDateRange(from,through)||!['true','false'].includes(active))return {error:'Geçerli tarih aralığı girin. Bitiş başlangıçtan önce olamaz; en fazla 366 gün seçilebilir.'};
   result=await supabase.rpc('save_time_off',{p_id:id,p_organization_id:org,p_location_id:location,p_employee_id:employee||null,p_date_from:from,p_date_through:through,p_active:active==='true',p_version:Number(revision)});
  }
  if(result.error?.code==='23P01')return {error:'Bu değişiklik mevcut bir randevuyla çakışıyor. Önce ilgili randevuyu taşıyın veya iptal edin.'};
  if(result.error?.code==='40001')return {error:'Bu kayıt başka bir işlemde değişti. Sayfayı yenileyerek güncel bilgileri alın.'};
  if(result.error||!validUUID(result.data))return {error:'Değişiklik kaydedilemedi. Şubenin ve çalışanın aktif olduğunu kontrol edip tekrar deneyin.'};
 }catch{return {error:'Bağlantı kurulamadı. Değişiklik kaydedilmiş olabilir; aynı formdan tekrar denemek ikinci kayıt oluşturmaz.'};}
 const path=`/workspace/${org}/hours`;
 revalidatePath(path);revalidatePath(`/workspace/${org}/calendar`);
 redirect(`${path}?location=${location}${employee?`&employee=${employee}`:''}&saved=1`);
}
