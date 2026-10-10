import {advanceBookingConversation} from './booking-conversation.mjs';
export async function processBookingConversations({client,enabled=false,limit=3}) {
 if(!enabled)return {processed:0,disabled:true};
 if(!Number.isInteger(limit)||limit<1||limit>10)throw new Error('invalid_batch');
 let processed=0;
 while(processed<limit){
  const {data:item,error}=await client.rpc('claim_whatsapp_conversation_message');
  if(error)throw new Error('conversation_claim_unavailable');
  if(!item)break;processed++;if(item.skipped)continue;
  const {data:catalog,error:catalogError}=await client.rpc('whatsapp_booking_catalog',{p_inbox_id:item.id});
  if(catalogError)throw new Error('conversation_catalog_unavailable');
  const result=await advanceBookingConversation({state:item.state,incoming:item.incoming,catalog,getSlots:async({employee,service,date})=>{
   const {data,error}=await client.rpc('whatsapp_booking_slots',{p_inbox_id:item.id,p_employee_id:employee,p_service_id:service,p_date:date});
   if(error)throw new Error('conversation_slots_unavailable');
   return data.map(slot=>({...slot,start_at:new Date(slot.start_at).toISOString()}));
  }});
  const args={p_id:item.id,p_token:item.token,p_state:result.state,p_reply:result.reply,p_submit:result.submit};
  const {error:commitError}=await client.rpc('commit_whatsapp_conversation_message',args);
  if(commitError){
   // These DB exceptions roll back the entire commit, so no request or reply exists.
   // An unknown network outcome is never treated as a known failed booking.
   if(result.submit&&['23P01','P0001'].includes(commitError.code)){
    const {error:fallbackError}=await client.rpc('commit_whatsapp_conversation_message',{...args,p_state:{},p_submit:false,p_reply:'Talebinizi şu an kaydedemedik. Seçtiğiniz saat dolmuş veya talep sınırına ulaşılmış olabilir. RANDEVU yazarak yeniden deneyebilir ya da işletmeyle iletişime geçebilirsiniz.'});
    if(fallbackError)throw new Error('conversation_commit_unavailable');
   }else throw new Error('conversation_commit_unavailable');
  }
 }
 return {processed,disabled:false};
}
