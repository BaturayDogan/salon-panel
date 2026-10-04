"use server";
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {env} from '@/server/env';
import {requireMembership,requireUser} from '@/server/auth/session';
import {validUUID} from '@/lib/validation.mjs';
import {parseBlock} from './validation.mjs';
export type BlockState={error?:string;code?:string};
async function trusted(){return (await headers()).get('origin')===env.appUrl;}
export async function saveBlock(_:BlockState,form:FormData):Promise<BlockState>{
 if(!await trusted())return {error:'İstek doğrulanamadı. Sayfayı yenileyin.'};
 const org=String(form.get('organization_id')??''),loc=String(form.get('location_id')??''),emp=String(form.get('employee_id')??''),id=String(form.get('id')??'');
 const version=String(form.get('version')??''),active=String(form.get('active')??'');
 const input=parseBlock(String(form.get('on_date')??''),String(form.get('start')??''),String(form.get('end')??''),String(form.get('reason')??''));
 if(![org,loc,emp,id].every(validUUID)||!/^\d{1,9}$/.test(version)||!['true','false'].includes(active)||!input)return {error:'Tarih ve saatleri kontrol edin. Bitiş, aynı gün içinde başlangıçtan sonra olmalı.'};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=='owner'){
  const link=await supabase.from('employee_account_links').select('employee_id').eq('organization_id',org).eq('member_id',membership.id).eq('employee_id',emp).maybeSingle();
  if(link.error||!link.data)return {error:'Yalnızca hesabınıza bağlı çalışanın zamanını kapatabilirsiniz.'};
 }
 try{
  const {data,error}=await supabase.rpc('save_time_block',{p_id:id,p_organization_id:org,p_location_id:loc,p_employee_id:emp,p_on_date:input.date,p_start_minute:input.start,p_end_minute:input.end,p_reason:input.reason,p_active:active==='true',p_version:Number(version)});
  if(error?.code==='23P01')return {error:'Bu aralıkta mevcut bir randevu var. Önce randevuyu taşıyın veya iptal edin.'};
  if(error?.code==='40001')return {error:'Bu blok başka bir işlemde değişti. Sayfayı yenileyip tekrar deneyin.'};
  if(error||data!==id)return {error:'Zaman kapatılamadı. Çalışanın, şubenin ve erişim yetkinizin aktif olduğunu kontrol edin.'};
 }catch{return {error:'Bağlantı kesildi. Aynı formdan tekrar denemek ikinci blok oluşturmaz.'};}
 revalidatePath(`/workspace/${org}/calendar`);revalidatePath(`/workspace/${org}/hours`);revalidatePath(`/workspace/${org}/blocks`);
 redirect(`/workspace/${org}/blocks?location=${loc}&employee=${emp}&date=${input.date}&saved=1`);
}
export async function issueLink(_:BlockState,form:FormData):Promise<BlockState>{
 if(!await trusted())return {error:'İstek doğrulanamadı.'};
 const org=String(form.get('organization_id')??''),emp=String(form.get('employee_id')??'');
 if(!validUUID(org)||!validUUID(emp))return {error:'Çalışan bilgisi geçersiz.'};
 const {supabase,membership}=await requireMembership(org);
 if(membership.role!=='owner')return {error:'Kodu yalnızca işletme sahibi oluşturabilir.'};
 try{
  const {data,error}=await supabase.rpc('issue_employee_link_code',{p_organization_id:org,p_employee_id:emp});
  if(error||typeof data!=='string'||!/^[a-f0-9]{64}$/.test(data))return {error:'Kod oluşturulamadı. Çalışanın aktif ve henüz bir hesaba bağlanmamış olduğunu kontrol edin.'};
  return {code:data};
 }catch{return {error:'Bağlantı kurulamadı. Yeniden deneyin.'};}
}
export async function acceptLink(_:BlockState,form:FormData):Promise<BlockState>{
 if(!await trusted())return {error:'İstek doğrulanamadı.'};
 const code=String(form.get('code')??'').trim();
 if(!/^[a-f0-9]{64}$/.test(code))return {error:'Bağlantı kodunu eksiksiz yapıştırın.'};
 const {supabase}=await requireUser();
 let org:string;
 try{
  const {data,error}=await supabase.rpc('accept_employee_link_code',{p_token:code});
  if(error||!validUUID(data))return {error:'Kod geçersiz, kullanılmış veya süresi dolmuş olabilir. İşletme sahibinden yeni kod isteyin; hesabınız başka bir çalışan profiline bağlıysa önce işletme sahibiyle görüşün.'};
  org=data;
 }catch{return {error:'Bağlantı kurulamadı. Aynı kodla yeniden deneyebilirsiniz.'};}
 redirect(`/workspace/${org}/blocks`);
}
