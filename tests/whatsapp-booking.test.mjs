import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {appointmentsDb} from './helpers/appointments-db.mjs';
import {dispatchBookingNotifications} from '../src/server/whatsapp/booking-dispatch.mjs';

test('WhatsApp requests preserve identity, owner approval and atomic notifications', async t => {
 const {db,asUser,fixtures:[a,b]}=await appointmentsDb();
 const day=(await db.query("select to_char((now() at time zone 'Europe/Istanbul')::date+1,'YYYY-MM-DD') d")).rows[0].d;
 const channel=randomUUID();
 await db.query("insert into whatsapp_channels(id,organization_id,location_id,waba_id,phone_number_id,active) values($1,$2,$3,'123','456',true)",[channel,a.org,a.loc]);
 async function service(sql,args=[]){await db.exec('set role service_role');try{return await db.query(sql,args);}finally{await db.exec('reset role');}}
 async function inbox(sender='905551112233') {const id=randomUUID();await db.query("insert into whatsapp_inbox(id,organization_id,channel_id,message_id,sender,message_type,body,sent_at) values($1,$2,$3,$4,$5,'text','Evet onaylıyorum',now())",[id,a.org,channel,id,sender]);return id;}
 const submit=(id,emp=a.emp,minute=600,confirmed=true)=>service('select submit_whatsapp_booking_request($1,$2,$3,$4,$5,$6,50000,30,$7) id',[id,emp,a.svc,day,minute,'WhatsApp müşteri',confirmed]);
 const review=(id,approve=true,f=a)=>asUser(f.owner,'select review_booking_request($1,$2,$3,false)',[id,f.org,approve]);
 const claim=async()=> (await service('select claim_whatsapp_booking_notification() item')).rows[0].item;
 const finish=(item,state='accepted')=>service('select finish_whatsapp_booking_notification($1,$2,$3,$4,null)',[item.id,item.token,state,'wamid.test']);
 let id;
 try {
  await t.test('only trusted service can submit and recipients come from persisted inbox',async()=>{
   id=await inbox();
   await assert.rejects(asUser(a.owner,'select submit_whatsapp_booking_request($1,$2,$3,$4,600,$5,50000,30,true)',[id,a.emp,a.svc,day,'Name']),{code:'42501'});
   await assert.rejects(submit(id,a.emp,600,false),{code:'22023'});
   await assert.rejects(submit(id,b.emp),{code:'23P01'});
   await submit(id);await submit(id);
   const r=(await db.query('select * from booking_requests where id=$1',[id])).rows[0];
   assert.equal(r.source,'whatsapp');assert.equal(r.page_id,null);assert.equal(r.phone,'+905551112233');assert.equal(r.organization_id,a.org);
   assert.equal((await db.query('select count(*)::int n from appointments')).rows[0].n,0);
   assert.equal((await db.query('select count(*)::int n from whatsapp_outbox')).rows[0].n,1);
   assert.equal((await asUser(b.owner,'select * from whatsapp_outbox')).rows.length,0);
   assert.equal((await asUser(a.worker,'select * from whatsapp_outbox')).rows.length,0);
   await assert.rejects(submit(id,a.emp,615),{code:'40001'});
  });
  await t.test('approval queues one decision, does not require a phone call and never claims delivery',async()=>{
   await assert.rejects(review(id,true,b),{code:'42501'});
   await review(id);await review(id);
   assert.equal((await db.query('select source from appointments')).rows[0].source,'whatsapp');
   assert.equal((await db.query("select count(*)::int n from whatsapp_outbox where event='approved'")).rows[0].n,1);
   assert.deepEqual(await claim(),{skipped:true}); // obsolete pending acknowledgement
   const item=await claim();assert.equal(item.incoming.sender,'905551112233');assert.match(item.text,/Randevunuz onaylandı/);
   assert.equal(await claim(),null);
   await assert.rejects(service('select finish_whatsapp_booking_notification($1,$2,$3,$4,null)',[item.id,randomUUID(),'accepted','wamid.bad']),{code:'40001'});
   await finish(item);assert.equal((await db.query('select state from whatsapp_outbox where id=$1',[item.id])).rows[0].state,'accepted');
   assert.equal((await db.query('select count(*)::int n from transactions')).rows[0].n,0);
  });
  await t.test('failed approval queues no decision, rejection queues feedback',async()=>{
   const second=await inbox('905551112234');await submit(second,a.emp,660);
   await db.query('update booking_requests set start_at=(select start_at from booking_requests where id=$1) where id=$2',[id,second]);
   await assert.rejects(review(second),{code:'23P01'});
   assert.equal((await db.query("select count(*)::int n from whatsapp_outbox where request_id=$1 and event='approved'",[second])).rows[0].n,0);
   await review(second,false);await review(second,false);
   await claim();const item=await claim();assert.match(item.text,/onaylanamadı/);await finish(item);
  });
  await t.test('closed reply window and disabled channel block sends; stale claims are never retried',async()=>{
   const third=await inbox('905551112235');await submit(third,a.emp,780);await review(third,false);
   await db.query("update whatsapp_inbox set sent_at=now()-interval '25 hours' where id=$1",[third]);
   await claim();await claim();
   assert.equal((await db.query("select reason from whatsapp_outbox where request_id=$1 and event='rejected'",[third])).rows[0].reason,'template_required');
   const fourth=await inbox('905551112236');await submit(fourth,a.emp,810);
   const item=await claim();assert.ok(item.token);
   await db.query("update whatsapp_outbox set claimed_at=now()-interval '6 minutes' where id=$1",[item.id]);
   assert.equal(await claim(),null);
   assert.equal((await db.query('select state from whatsapp_outbox where id=$1',[item.id])).rows[0].state,'unknown');
   await review(fourth,false);await db.query('update whatsapp_channels set active=false where id=$1',[channel]);await claim();
   assert.equal((await db.query("select reason from whatsapp_outbox where request_id=$1 and event='rejected'",[fourth])).rows[0].reason,'channel_unavailable');
  });
 } finally {await db.close();}
});

test('dispatcher is disabled by default and never retries uncertain sends or failed persistence',async()=>{
 const calls=[];const client={rpc:async(name,args)=>{calls.push({name,args});return {data:name.startsWith('claim')?{id:'item',token:'claim'}:null};}};
 let sends=0;const transport={send:async()=>{sends++;return {status:'unknown',reason:'network_error'};}};
 assert.equal((await dispatchBookingNotifications({client,transport})).disabled,true);assert.equal(calls.length,0);
 await dispatchBookingNotifications({client,transport,enabled:true,limit:1});assert.equal(sends,1);assert.equal(calls[1].args.p_state,'unknown');
 client.rpc=async name=>name.startsWith('claim')?{data:{id:'item',token:'claim'}}:{error:{code:'error'}};
 await assert.rejects(dispatchBookingNotifications({client,transport,enabled:true,limit:2}),/outbox_result_unavailable/);assert.equal(sends,2);
});

test('dispatch endpoint denies calls before running a worker and never exposes failure details',async()=>{
 const {bookingDispatchHandler}=await import('../src/server/whatsapp/dispatch-handler.mjs');
 let calls=0;const secret='x'.repeat(40);const run=async()=>{calls++;return {processed:1};};
 const request=token=>new globalThis.Request('http://localhost',{method:'POST',headers:{authorization:`Bearer ${token}`}});
 assert.equal((await bookingDispatchHandler({secret,run})(request(secret))).status,503);
 const handler=bookingDispatchHandler({enabled:true,secret,run});
 assert.equal((await handler(request('wrong'))).status,401);assert.equal(calls,0);
 assert.equal((await handler(request(secret))).status,200);assert.equal(calls,1);
 const failed=await bookingDispatchHandler({enabled:true,secret,run:async()=>{throw Error('private token');}})(request(secret));
 assert.equal(failed.status,503);assert.doesNotMatch(await failed.text(),/private token/);
});
