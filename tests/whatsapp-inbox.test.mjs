import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {appointmentsDb} from './helpers/appointments-db.mjs';
test('WhatsApp inbox storage scopes channels, retries atomically and enforces roles',async t=>{
 const {db,asUser,fixtures:[a,b]}=await appointmentsDb();
 const channel=randomUUID();
 const m={waba_id:'100',phone_number_id:'200',message_id:'wamid.one',sender:'905551112233',message_type:'text',body:'Test message',sent_at:'2026-10-07T10:00:00Z'};
 async function receive(messages){await db.exec('set role service_role');try{return await db.query('select public.receive_whatsapp_messages($1::jsonb) n',[JSON.stringify(messages)]);}finally{await db.exec('reset role');}}
 try{
  await db.query('insert into public.whatsapp_channels(id,organization_id,location_id,waba_id,phone_number_id,active) values($1,$2,$3,$4,$5,true)',[channel,a.org,a.loc,'100','200']);
  await t.test('signed receiver scope comes from stored mapping; duplicates create one record',async()=>{
   assert.equal((await receive([{...m,organization_id:b.org}])).rows[0].n,1);
   assert.equal((await receive([m,m])).rows[0].n,0);
   const rows=(await db.query('select organization_id,body from public.whatsapp_inbox')).rows;assert.equal(rows.length,1);assert.equal(rows[0].organization_id,a.org);
  });
  await t.test('changed duplicate cannot overwrite a stored message',async()=>{
   await assert.rejects(receive([{...m,body:'different'}]),{code:'23505'});
   assert.equal((await db.query('select body from public.whatsapp_inbox')).rows[0].body,m.body);
  });
  await t.test('unknown channel or WABA rolls back the whole incoming batch',async()=>{
   await assert.rejects(receive([{...m,message_id:'wamid.rollback'},{...m,waba_id:'999'}]),{code:'22023'});
   assert.equal((await db.query('select count(*)::int n from public.whatsapp_inbox')).rows[0].n,1);
  });
  await t.test('owner reads own inbox, other tenants and employees cannot',async()=>{
   assert.equal((await asUser(a.owner,'select * from public.whatsapp_inbox')).rows.length,1);
   for(const user of [b.owner,a.worker,b.worker]){
    assert.equal((await asUser(user,'select * from public.whatsapp_inbox')).rows.length,0);
    assert.equal((await asUser(user,'select * from public.whatsapp_channels')).rows.length,0);
   }
   await assert.rejects(asUser(a.owner,'select public.receive_whatsapp_messages($1::jsonb)',[JSON.stringify([m])]),{code:'42501'});
   await assert.rejects(asUser(a.owner,'update public.whatsapp_channels set active=false'),{code:'42501'});
   await assert.rejects(asUser(a.owner,'delete from public.whatsapp_inbox'),{code:'42501'});
   await db.exec('set role anon');try{await assert.rejects(db.query('select public.receive_whatsapp_messages($1::jsonb)',[JSON.stringify([m])]),{code:'42501'});await assert.rejects(db.query('select * from public.whatsapp_inbox'),{code:'42501'});}finally{await db.exec('reset role');}
  });
  await t.test('deactivated mapping and deactivated organization reject new messages',async()=>{
   await db.query('update public.whatsapp_channels set active=false where id=$1',[channel]);await assert.rejects(receive([{...m,message_id:'inactive'}]),{code:'22023'});
   await db.query('update public.whatsapp_channels set active=true where id=$1',[channel]);await db.query('update public.organizations set active=false where id=$1',[a.org]);await assert.rejects(receive([{...m,message_id:'inactive-org'}]),{code:'22023'});
   await db.query('update public.organizations set active=true where id=$1',[a.org]);
  });
  await t.test('unsupported media stores only metadata, not media URLs or attachments',async()=>{
   await receive([{...m,message_id:'image',message_type:'image',body:null}]);
   assert.equal((await db.query("select body from public.whatsapp_inbox where message_id='image'")).rows[0].body,null);
   await assert.rejects(receive([{...m,message_id:'bad',sender:'invalid'}]));
   await assert.rejects(receive([]),{code:'22023'});
  });
 }finally{await db.close();}
});
