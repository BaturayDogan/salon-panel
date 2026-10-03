"use server";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {env} from "@/server/env";
import {requireMembership} from "@/server/auth/session";
import {validUUID} from "@/lib/validation.mjs";
export type AssignmentState={error?:string};
export async function saveAssignment(_:AssignmentState,form:FormData):Promise<AssignmentState> {
 if((await headers()).get("origin")!==env.appUrl) return {error:"İstek doğrulanamadı. Sayfayı yenileyin."};
 const org=String(form.get("organization_id")??""),id=String(form.get("id")??""),location=String(form.get("location_id")??"");
 const employee=String(form.get("employee_id")??""),service=String(form.get("service_id")??"");
 const version=String(form.get("version")??""),active=String(form.get("active")??"");
 if(![org,id,location,employee,service].every(validUUID)||!/^\d{1,9}$/.test(version)||!["true","false"].includes(active)) return {error:"Şube, çalışan ve hizmet seçimini kontrol edin."};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=="owner") return {error:"Eşleştirmeleri yalnızca işletme sahibi yönetebilir."};
 try {
  const {data,error}=await supabase.rpc("save_employee_service",{p_id:id,p_organization_id:org,p_location_id:location,p_employee_id:employee,p_service_id:service,p_active:active==="true",p_version:Number(version)});
  if(error?.code==="23505") return {error:"Bu çalışan ve hizmet zaten eşleştirilmiş. Mevcut kaydı listeden düzenleyin."};
  if(error?.code==="40001") return {error:"Kayıt değişti. Sayfayı yenileyerek tekrar deneyin."};
  if(error||data!==id) return {error:"Eşleştirme kaydedilemedi. Etkinleştirmek için şube, çalışan ve hizmet aktif olmalıdır."};
 }catch{return {error:"Bağlantı kurulamadı. Tekrar deneyebilirsiniz."};}
 revalidatePath(`/workspace/${org}/assignments`);
 redirect(`/workspace/${org}/assignments?saved=1`);
}
