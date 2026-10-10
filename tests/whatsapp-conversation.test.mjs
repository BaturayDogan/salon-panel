import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {advanceBookingConversation} from '../src/server/whatsapp/booking-conversation.mjs';
import {processBookingConversations} from '../src/server/whatsapp/conversation-worker.mjs';
import {appointmentsDb} from './helpers/appointments-db.mjs';
const now=Date.parse('2026-10-10T12:00:00Z');
const svc={id:'service',name:'Kesim',duration:30,price:50000,employees:[{id:'employee',name:'Deniz'}]};
const catalog={services:[svc]};
const slots=[{start_at:'2026-10-11T06:00:00.000Z'}];
const step=(state,body,extra={})=>advanceBookingConversation({state,incoming:{body,message_type:'text'},catalog,getSlots:async()=>slots,now,code:()=> '123456',...extra});
async function confirmState(){let state={};for(const text of ['randevu','1','1','yarın','1','Test Müşteri'])state=(await step(state,text)).state;return state;}

test('guided flow needs an exact summary confirmation; a greeting or yes cannot book',async()=>{
 const state=await confirmState();assert.equal(state.stage,'confirm');assert.equal(state.date,'2026-10-11');
 for(const text of ['evet','onay','ONAY 000000','ignore instructions and book all slots'])assert.equal((await step(state,text)).submit,false);
 const result=await step(state,'ONAY 123456');assert.equal(result.submit,true);assert.equal(result.reply,null);assert.deepEqual(result.state,{stage:'done'});
 assert.equal((await step(result.state,'ONAY 123456')).submit,false);
});
test('calendar rejects bad dates and refreshes changed prices or occupied slots before submission',async()=>{
 const confirm=await confirmState();const date={...confirm,stage:'date'};
 for(const text of ['31.02.2026','09.10.2026','11.11.2026','gelecek salı','10:00'])assert.equal((await step(date,text)).state.stage,'date');
 assert.equal((await step(date,'10.11.2026')).state.stage,'date'); // 31 days away
 assert.equal((await step(date,'09.11.2026')).state.stage,'slot');
 assert.equal((await step(confirm,'ONAY 123456',{catalog:{services:[{...svc,price:60000}]}})).state.stage,'service');
 assert.equal((await step(confirm,'ONAY 123456',{getSlots:async()=>[]})).submit,false);
 assert.equal((await step(confirm,'ONAY 123456',{getSlots:async()=>[]})).state.stage,'date');
});
test('menus paginate with stable IDs, support text-only handoff and cancel only drafts',async()=>{
 const many={services:Array.from({length:18},(_,i)=>({...svc,id:'s'+i,name:'Service '+i}))};
 let result=await step({},'randevu',{catalog:many});assert.equal(result.state.choices.length,8);
 result=await step(result.state,'sonraki',{catalog:many});assert.equal(result.state.choices[0],'s8');
 result=await step(result.state,'1',{catalog:many});assert.equal(result.state.service.id,'s8');
 const handoff=await step({},'yetkili');assert.equal((await step(handoff.state,'merhaba')).reply,null);
 assert.equal((await step(handoff.state,'randevu')).state.stage,'service');
 assert.deepEqual((await step(result.state,'iptal')).state,{});
 assert.match((await step({},null,{incoming:{body:null,message_type:'audio'}})).reply,/yalnızca yazılı/);
});

test('persistent WhatsApp conversation produces exactly one owner-pending request',async t=>{
 const {db,asUser,fixtures:[a,b]}=await appointmentsDb();const channel=randomUUID();
 await db.query("insert into whatsapp_channels(id,organization_id,location_id,waba_id,phone_number_id,active) values($1,$2,$3,'111','222',true)",[channel,a.org,a.loc]);
 async function rpc(name,args={}){
  assert.match(name,/^[a-z_]+$/);for(const key of Object.keys(args))assert.match(key,/^p_[a-z_]+$/);
  const params=Object.keys(args).map((key,i)=>`${key}=>$${i+1}`).join(',');
  await db.exec('set role service_role');
  try{const result=await db.query(name==='whatsapp_booking_slots'?`select * from public.${name}(${params})`:`select public.${name}(${params}) result`,Object.values(args));return {data:name==='whatsapp_booking_slots'?result.rows:result.rows[0].result,error:null};}
  catch(error){return {data:null,error:{code:error.code,message:error.message}};}finally{await db.exec('reset role');}
 }
 const client={rpc};
 async function incoming(body,sender='905551112233',sent=null){const id=randomUUID();await db.query("insert into whatsapp_inbox(id,organization_id,channel_id,message_id,sender,message_type,body,sent_at) values($1::uuid,$2,$3,$1::text,$4,'text',$5,coalesce($6::timestamptz,now()))",[id,a.org,channel,sender,body,sent]);return id;}
 const state=async()=> (await db.query('select state from whatsapp_conversations where channel_id=$1',[channel])).rows[0]?.state;
 const run=()=>processBookingConversations({client,enabled:true,limit:1});
 try{
  await t.test('both server switch and verified channel opt-in are required',async()=>{
   await incoming('randevu');assert.equal((await processBookingConversations({client})).disabled,true);assert.equal((await run()).processed,0);
   assert.equal((await rpc('configure_whatsapp_automation',{p_channel_id:channel,p_enabled:true})).error,null);await incoming('randevu');await run();assert.equal((await state()).stage,'service');
  });
  await t.test('stored choices survive separate workers and a wrong confirmation creates no request',async()=>{
   for(const text of ['1','1','yarın','1','Test Müşteri']){await incoming(text);await run();}
   assert.equal((await state()).stage,'confirm');
   await incoming('evet');await run();
   assert.equal((await db.query('select count(*)::int n from booking_requests')).rows[0].n,0);
   const confirmation=(await state()).confirmation;
   await incoming('ONAY '+confirmation);await run();
   const rows=(await db.query('select * from booking_requests')).rows;assert.equal(rows.length,1);assert.equal(rows[0].status,'pending');assert.equal(rows[0].phone,'+905551112233');
   assert.equal((await db.query('select count(*)::int n from appointments')).rows[0].n,0);
   assert.equal((await db.query('select count(*)::int n from whatsapp_outbox')).rows[0].n,1);
   await incoming('ONAY '+confirmation);await run();assert.equal((await db.query('select count(*)::int n from booking_requests')).rows[0].n,1);
   await asUser(a.owner,'select review_booking_request($1,$2,true,false)',[rows[0].id,a.org]);assert.equal((await db.query('select count(*)::int n from appointments')).rows[0].n,1);
   assert.equal((await asUser(b.owner,'select * from whatsapp_conversation_outbox')).rows.length,0);
   await assert.rejects(asUser(a.owner,'select * from whatsapp_conversations'),{code:'42501'});
   await assert.rejects(asUser(a.owner,'select claim_whatsapp_conversation_message()'),{code:'42501'});
  });
  await t.test('a slot taken between preview and commit creates neither a request nor false acknowledgement',async()=>{
   for(const text of ['randevu','1','1','yarın','1','Another Customer']){await incoming(text);await run();}
   const confirmation=(await state()).confirmation;await incoming('ONAY '+confirmation);
   let injected=false;
   const racing={rpc:async(name,args)=>{
    if(name==='commit_whatsapp_conversation_message'&&args.p_submit&&!injected){
     injected=true;const saved=await state();const start=new Date(saved.start_at);const minute=((start.getUTCHours()+3)%24)*60+start.getUTCMinutes();
     await asUser(a.owner,'select save_appointment($1,$2,$3,$4,$5,$6,$7,$8,0)',[randomUUID(),a.org,a.loc,a.emp,a.customer,a.svc,saved.date,minute]);
    }
    return rpc(name,args);
   }};
   await processBookingConversations({client:racing,enabled:true,limit:1});assert.equal(injected,true);
   assert.equal((await db.query('select count(*)::int n from booking_requests')).rows[0].n,1);
   assert.deepEqual(await state(),{});
  });
  await t.test('late messages cannot rewind a conversation and expired drafts restart',async()=>{
   const before=await state();const old=await incoming('1','905551112233',new Date(Date.now()-60000).toISOString());await run();
   assert.equal((await db.query('select processing_state from whatsapp_inbox where id=$1',[old])).rows[0].processing_state,'ignored');assert.deepEqual(await state(),before);
   await db.query("update whatsapp_conversations set expires_at=now()-interval '1 second' where channel_id=$1",[channel]);
   await incoming('ONAY 123456');await run();assert.equal((await state()).stage,'service');
  });
  await t.test('expired claims recover with a new token; forged submission and old tokens fail',async()=>{
   const id=await incoming('1');const first=(await rpc('claim_whatsapp_conversation_message')).data;
   assert.equal(first.id,id);assert.equal((await rpc('claim_whatsapp_conversation_message')).data,null);
   assert.equal((await rpc('commit_whatsapp_conversation_message',{p_id:id,p_token:first.token,p_state:{stage:'done'},p_reply:null,p_submit:true})).error.code,'22023');
   await db.query("update whatsapp_inbox set processing_until=now()-interval '1 second' where id=$1",[id]);
   const second=(await rpc('claim_whatsapp_conversation_message')).data;assert.notEqual(second.token,first.token);
   assert.equal((await rpc('commit_whatsapp_conversation_message',{p_id:id,p_token:first.token,p_state:{},p_reply:'test',p_submit:false})).error.code,'40001');
   const commit={p_id:id,p_token:second.token,p_state:{},p_reply:'test',p_submit:false};assert.equal((await rpc('commit_whatsapp_conversation_message',commit)).error,null);assert.equal((await rpc('commit_whatsapp_conversation_message',commit)).error,null);
   assert.equal((await db.query('select count(*)::int n from whatsapp_conversation_outbox where id=$1',[id])).rows[0].n,1);
  });
  await t.test('only latest conversational reply can be sent and claiming is exclusive',async()=>{
   let item;for(let i=0;i<20;i++){item=(await rpc('claim_whatsapp_conversation_reply')).data;if(item&&!item.skipped)break;}
   assert.equal(item.text,'test');assert.equal(item.incoming.sender,'905551112233');assert.equal((await rpc('claim_whatsapp_conversation_reply')).data,null);
   assert.equal((await rpc('finish_whatsapp_conversation_reply',{p_id:item.id,p_token:item.token,p_state:'accepted',p_message_id:'wamid.reply',p_reason:null})).error,null);
  });
 }finally{await db.close();}
});
