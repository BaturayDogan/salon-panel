"use server";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {env} from "@/server/env";
import {requireMembership} from "@/server/auth/session";
import {validName,validUUID} from "@/lib/validation.mjs";
import {normalizePhone} from "./validation.mjs";
export type CustomerState={error?:string};
export async function saveCustomer(_:CustomerState,form:FormData):Promise<CustomerState> {
 if((await headers()).get("origin")!==env.appUrl) return {error:"İstek doğrulanamadı. Sayfayı yenileyin."};
 const org=String(form.get("organization_id")??""),id=String(form.get("id")??"");
 const name=String(form.get("name")??"").trim(),phone=normalizePhone(String(form.get("phone")??""));
 const version=String(form.get("version")??""),active=String(form.get("active")??"");
 if(!validUUID(org)||!validUUID(id)||!validName(name)||!phone||!/^\d{1,9}$/.test(version)||!["true","false"].includes(active))
  return {error:"Adı ve telefon numarasını kontrol edin. Türkiye numarası için 05xx xxx xx xx, diğer ülkeler için +ülke kodu kullanın."};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=="owner") return {error:"Müşteri kayıtlarını yalnızca işletme sahibi yönetebilir."};
 try {
  const {data,error}=await supabase.rpc("save_customer",{p_id:id,p_organization_id:org,p_name:name,p_phone:phone,p_active:active==="true",p_version:Number(version)});
  if(error?.code==="23505") return {error:"Bu telefon numarasıyla bir müşteri zaten kayıtlı. Pasif kayıtları da kontrol edin."};
  if(error?.code==="40001") return {error:"Kayıt başka bir işlemde değişti. Sayfayı yenileyerek tekrar deneyin."};
  if(error||data!==id) return {error:"Müşteri kaydedilemedi. Yetkinizi kontrol edip tekrar deneyin."};
 }catch{return {error:"Bağlantı kurulamadı. Bilgileriniz formda duruyor; tekrar deneyebilirsiniz."};}
 revalidatePath(`/workspace/${org}/customers`);
 redirect(`/workspace/${org}/customers?saved=1`);
}
