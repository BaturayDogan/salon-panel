/* global Response */
import {Buffer} from "node:buffer";
import {createHmac,timingSafeEqual} from 'node:crypto';
const MAX_BYTES=1024*1024;
function equal(a,b){const left=Buffer.from(a),right=Buffer.from(b);return left.length===right.length&&timingSafeEqual(left,right);}
export function verifySignature(raw,signature,secret){
 return typeof signature==='string'&&/^sha256=[a-f0-9]{64}$/.test(signature)&&!!secret&&equal(signature.slice(7),createHmac('sha256',secret).update(raw).digest('hex'));
}
export function extractMessages(payload){
 if(payload?.object!=='whatsapp_business_account'||!Array.isArray(payload.entry))throw Error('invalid_payload');
 const messages=[];
 const id=x=>typeof x==='string'&&/^\d{1,32}$/.test(x);
 for(const entry of payload.entry){
  if(!id(entry.id)||!Array.isArray(entry.changes))throw Error('invalid_entry');
  for(const change of entry.changes){
   if(change.field!=='messages')continue;
   const value=change.value;
   if(value?.messaging_product!=='whatsapp')throw Error('invalid_product');
   if(value.messages===undefined)continue; // Delivery status notifications don't create incoming messages.
   if(!id(value.metadata?.phone_number_id)||!Array.isArray(value.messages))throw Error('invalid_messages');
   for(const m of value.messages){
    if(typeof m.id!=='string'||m.id.length<1||m.id.length>512||typeof m.from!=='string'||!/^\d{5,20}$/.test(m.from)||typeof m.type!=='string'||! /^[a-z_]{1,64}$/.test(m.type)||typeof m.timestamp!=='string'||!/^\d{9,12}$/.test(m.timestamp))throw Error('invalid_message');
    const time=Number(m.timestamp)*1000;
    if(time<Date.UTC(2000,0,1)||time>=Date.UTC(2101,0,1))throw Error('invalid_timestamp');
    if(m.type==='text'&&(typeof m.text?.body!=='string'||m.text.body.length>4096))throw Error('invalid_text');
    messages.push({waba_id:entry.id,phone_number_id:value.metadata.phone_number_id,message_id:m.id,sender:m.from,message_type:m.type,body:m.type==='text'?m.text.body:null,sent_at:new Date(time).toISOString()});
    if(messages.length>100)throw Error('batch_limit');
   }
  }
 }
 return messages;
}
async function boundedBody(request){
 const length=request.headers.get('content-length');
 if(length&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))throw Error('body_limit');
 const reader=request.body?.getReader();if(!reader)return Buffer.alloc(0);
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('body_limit');}chunks.push(value);}}finally{reader.releaseLock();}
 return Buffer.concat(chunks);
}
function response(text,status){return new Response(text,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});}
export function webhookHandlers({enabled,verifyToken,appSecret,store}){
 const configured=enabled&&typeof verifyToken==='string'&&verifyToken.length>=32&&typeof appSecret==='string'&&appSecret.length>=16;
 return {
  async GET(request){
   if(!configured)return response('Not configured',503);
   const q=new URL(request.url).searchParams,challenge=q.get('hub.challenge');
   if(q.get('hub.mode')!=='subscribe'||!equal(q.get('hub.verify_token')??'',verifyToken)||!challenge||!/^\d{1,128}$/.test(challenge))return response('Forbidden',403);
   return response(challenge,200);
  },
  async POST(request){
   if(!configured)return response('Not configured',503);
   let raw;try{raw=await boundedBody(request);}catch{return response('Invalid body',413);}
   if(!verifySignature(raw,request.headers.get('x-hub-signature-256'),appSecret))return response('Unauthorized',401);
   let messages;try{messages=extractMessages(JSON.parse(raw.toString('utf8')));}catch{return response('Invalid payload',400);}
   if(!messages.length)return response('OK',200);
   try{await store(messages);}catch{return response('Temporarily unavailable',503);}
   return response('OK',200); // Acknowledge only after durable storage succeeds.
  },
 };
}
