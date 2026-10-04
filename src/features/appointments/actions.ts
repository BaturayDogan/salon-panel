"use server";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {env} from "@/server/env";
import {requireMembership} from "@/server/auth/session";
import {validUUID} from "@/lib/validation.mjs";
import {parseAppointmentTime} from "./validation.mjs";
import {validDateRange} from "@/features/hours/validation.mjs";
export type AppointmentState={error?:string};
export async function saveAppointment(_:AppointmentState,form:FormData):Promise<AppointmentState> {
 if((await headers()).get("origin")!==env.appUrl)return {error:"İstek doğrulanamadı. Sayfayı yenileyin."};
 const org=String(form.get("organization_id")??""),id=String(form.get("id")??""),loc=String(form.get("location_id")??"");
 const employee=String(form.get("employee_id")??""),customer=String(form.get("customer_id")??""),service=String(form.get("service_id")??"");
 const version=String(form.get("version")??""),input=parseAppointmentTime(String(form.get("date")??""),String(form.get("time")??""));
 if(![org,id,loc,employee,customer,service].every(validUUID)||!/^\d{1,9}$/.test(version)||!input)return {error:"Müşteri, çalışan, hizmet, tarih ve saat bilgilerini kontrol edin."};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=="owner")return {error:"Randevuları yalnızca işletme sahibi yönetebilir."};
 try {
  const {data,error}=await supabase.rpc("save_appointment",{p_id:id,p_organization_id:org,p_location_id:loc,p_employee_id:employee,p_customer_id:customer,p_service_id:service,p_date:input.date,p_start_minute:input.minute,p_version:Number(version)});
  if(error?.code==="23P01")return {error:"Bu saat uygun değil. Çalışma saatlerini, molaları ve mevcut randevuları kontrol edip başka bir saat seçin."};
  if(error?.code==="40001")return {error:"Randevu başka bir işlemde değişti. Sayfayı yenileyip tekrar deneyin."};
  if(error?.code==="22023")return {error:"Geçmiş saate randevu verilemez. Çalışanın bu hizmete atanmış olduğunu ve randevunun iptal edilmediğini kontrol edin."};
  if(error||data!==id)return {error:"Randevu kaydedilemedi. Müşteri, çalışan, hizmet ve şubenin aktif olduğunu kontrol edin."};
 }catch{return {error:"Bağlantı kesildi. Aynı formdan yeniden deneyebilirsiniz; aynı istek ikinci randevu oluşturmaz."};}
 revalidatePath(`/workspace/${org}/calendar`);
 redirect(`/workspace/${org}/calendar?date=${input.date}&location=${loc}&saved=1`);
}
export async function cancelAppointment(_:AppointmentState,form:FormData):Promise<AppointmentState> {
 if((await headers()).get("origin")!==env.appUrl)return {error:"İstek doğrulanamadı."};
 const org=String(form.get("organization_id")??""),id=String(form.get("id")??""),version=String(form.get("version")??""),date=String(form.get("date")??"");
 if(![org,id].every(validUUID)||!/^\d{1,9}$/.test(version)||form.get("confirm")!=="yes"||!validDateRange(date,date))return {error:"Randevu iptalini onaylayın."};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=="owner")return {error:"Randevuları yalnızca işletme sahibi iptal edebilir."};
 try {
  const {data,error}=await supabase.rpc("cancel_appointment",{p_id:id,p_organization_id:org,p_version:Number(version)});
  if(error?.code==="40001")return {error:"Randevu değişti. Sayfayı yenileyip tekrar deneyin."};
  if(error||data!==id)return {error:"Randevu iptal edilemedi. Sayfayı yenileyip yeniden deneyin."};
 }catch{return {error:"Bağlantı kesildi. Aynı formdan yeniden deneyebilirsiniz."};}
 revalidatePath(`/workspace/${org}/calendar`);
 redirect(`/workspace/${org}/calendar?date=${date}&cancelled=1`);
}
