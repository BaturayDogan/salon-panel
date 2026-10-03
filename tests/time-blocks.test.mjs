import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {parseBlock,istanbulNowParts} from '../src/features/blocks/validation.mjs';

test('manual blocks validate same-day minute precision and Istanbul quick-time',()=>{
 assert.deepEqual(parseBlock('2026-10-05','12:30','13:00','meal'),{date:'2026-10-05',start:750,end:780,reason:'meal'});
 for(const args of [['2026-02-30','12:00','13:00','meal'],['2026-10-05','23:30','00:30','meal'],['2026-10-05','12:00','12:00','meal'],['2026-10-05','12:00','13:00','customer'],['2026-10-05','','13:00','meal']])assert.equal(parseBlock(...args),null);
 assert.deepEqual(istanbulNowParts(new Date('2026-10-05T21:30:00Z')),{date:'2026-10-06',minute:30});
});
test('non-revenue blocks, linked employee authority and one-time onboarding',async t=>{
 const db=new PGlite();const [a,b,worker,outsider,unverified]=Array.from({length:5},()=>randomUUID());
 async function asUser(user,sql,args=[]){await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);try{return await db.query(sql,args);}finally{await db.exec('reset role');}}
 const issue=(user,org,emp)=>asUser(user,'select public.issue_employee_link_code($1,$2) as code',[org,emp]);
 const accept=(user,code)=>asUser(user,'select public.accept_employee_link_code($1) as org',[code]);
 const block=(user,id,org,loc,emp,start,end,version=0,active=true,reason='meal')=>asUser(user,'select public.save_time_block($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as id',[id,org,loc,emp,'2026-10-05',start,end,reason,active,version]);
 const intervals=(user,org,loc,emp)=>asUser(user,"select * from public.get_working_intervals($1,$2,$3,'2026-10-05')",[org,loc,emp]);
 const asMinutes=r=>r.rows.map(x=>[new Date(x.start_at).getUTCHours()*60+new Date(x.start_at).getUTCMinutes()+180,new Date(x.end_at).getUTCHours()*60+new Date(x.end_at).getUTCMinutes()+180]);
 try{
  await db.exec(`create role anon nologin;create role authenticated nologin;create schema auth;
   create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated,anon;`);
  for(const name of ['202610030001_identity_and_tenants.sql','202610030002_employees_and_services.sql','202610030003_working_hours.sql','202610030004_manual_time_blocks.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
  for(const id of [a,b,worker,outsider,unverified])await db.query('insert into auth.users values($1,$2)',[id,id===unverified?null:'2026-10-01T00:00:00Z']);
  const orgA=(await asUser(a,"select public.create_organization($1,'Salon A','Merkez') as id",[randomUUID()])).rows[0].id;
  const orgB=(await asUser(b,"select public.create_organization($1,'Salon B','Merkez') as id",[randomUUID()])).rows[0].id;
  const locA=(await db.query('select id from public.locations where organization_id=$1',[orgA])).rows[0].id;
  const locB=(await db.query('select id from public.locations where organization_id=$1',[orgB])).rows[0].id;
  const emp=randomUUID(),peer=randomUUID(),empB=randomUUID();
  for(const [u,id,org,loc] of [[a,emp,orgA,locA],[a,peer,orgA,locA],[b,empB,orgB,locB]])await asUser(u,"select public.save_catalog_item('employees',$1,$2,$3,'Test kişi',true,0)",[id,org,loc]);
  const week=JSON.stringify(Array.from({length:7},(_,i)=>({day:i+1,slots:i===0?[[540,720],[780,1080]]:[]})));
  for(const employee of [null,emp])await asUser(a,'select public.save_work_schedule($1,$2,$3,$4,0)',[orgA,locA,employee,week]);
  await t.test('only owner can issue; tokens are hashed, one-use and verified-account bound',async()=>{
   await assert.rejects(issue(b,orgA,emp),{code:'42501'});
   const code=(await issue(a,orgA,emp)).rows[0].code;assert.match(code,/^[a-f0-9]{64}$/);
   await assert.rejects(accept(unverified,code),{code:'42501'});
   assert.equal((await accept(worker,code)).rows[0].org,orgA);
   assert.equal((await accept(worker,code)).rows[0].org,orgA);
   await assert.rejects(accept(outsider,code),{code:'22023'});
   const membership=(await db.query('select id,role from public.business_members where user_id=$1 and organization_id=$2',[worker,orgA])).rows[0];
   assert.equal(membership.role,'employee');
   assert.equal((await db.query('select count(*)::int as n from public.member_location_access where member_id=$1',[membership.id])).rows[0].n,1);
   assert.equal((await db.query('select count(*)::int as n from public.employee_account_links where member_id=$1',[membership.id])).rows[0].n,1);
   await assert.rejects(asUser(worker,'select * from private.employee_link_codes'),{code:'42501'});
   await assert.rejects(issue(a,orgA,emp),{code:'22023'});
  });
  const id=randomUUID(),overlap=randomUUID();
  await t.test('linked employee can block only own profile; organization and branch substitutions denied',async()=>{
   await block(worker,id,orgA,locA,emp,600,630);
   await assert.rejects(block(worker,randomUUID(),orgA,locA,peer,600,630),{code:'42501'});
   await assert.rejects(block(worker,randomUUID(),orgB,locB,empB,600,630),{code:'42501'});
   await assert.rejects(block(worker,randomUUID(),orgA,locB,emp,600,630),{code:'42501'});
   await assert.rejects(block(outsider,randomUUID(),orgA,locA,emp,600,630),{code:'42501'});
   await assert.rejects(asUser(worker,'update public.time_blocks set active=false'),{code:'42501'});
   await assert.rejects(asUser(worker,'insert into public.employee_account_links values($1,$2,$3)',[orgA,peer,randomUUID()]),{code:'42501'});
   assert.equal((await asUser(b,'select * from public.time_blocks')).rows.length,0);
  });
  await t.test('subtracts union of overlapping blocks without double counting; cancellation reopens time',async()=>{
   assert.deepEqual(asMinutes(await intervals(worker,orgA,locA,emp)),[[540,600],[630,720],[780,1080]]);
   await block(a,overlap,orgA,locA,emp,615,660,0,true,'emergency');
   assert.deepEqual(asMinutes(await intervals(worker,orgA,locA,emp)),[[540,600],[660,720],[780,1080]]);
   await block(worker,id,orgA,locA,emp,600,630,1,false);
   assert.deepEqual(asMinutes(await intervals(worker,orgA,locA,emp)),[[540,615],[660,720],[780,1080]]);
   await block(a,overlap,orgA,locA,emp,615,660,1,false,'emergency');
   assert.deepEqual(asMinutes(await intervals(worker,orgA,locA,emp)),[[540,720],[780,1080]]);
   const full=randomUUID();await block(worker,full,orgA,locA,emp,0,1439);assert.equal((await intervals(worker,orgA,locA,emp)).rows.length,0);
   await block(worker,full,orgA,locA,emp,0,1439,1,false);
  });
  await t.test('blocks outside work hours and exactly touching endpoints leave schedules intact',async()=>{
   for(const [start,end] of [[0,540],[720,780],[1080,1200]])await block(worker,randomUUID(),orgA,locA,emp,start,end);
   assert.deepEqual(asMinutes(await intervals(worker,orgA,locA,emp)),[[540,720],[780,1080]]);
  });
  await t.test('exact retry has one row/audit, stale changes and invalid blocks fail',async()=>{
   const repeat=randomUUID();await block(worker,repeat,orgA,locA,emp,900,930);await block(worker,repeat,orgA,locA,emp,900,930);
   assert.equal((await db.query('select count(*)::int as n from public.audit_logs where target_id=$1',[repeat])).rows[0].n,1);
   await assert.rejects(block(worker,repeat,orgA,locA,emp,900,940),{code:'40001'});
   for(const [s,e] of [[-1,60],[600,600],[600,500],[0,1440]])await assert.rejects(block(worker,randomUUID(),orgA,locA,emp,s,e),{code:'22023'});
   await assert.rejects(block(worker,randomUUID(),orgA,locA,emp,900,930,0,true,'customer'),{code:'22023'});
  });
  await t.test('no customer/service/revenue payload; audit failure rolls back block',async()=>{
   const columns=(await db.query("select column_name from information_schema.columns where table_schema='public' and table_name='time_blocks'")).rows.map(x=>x.column_name);
   for(const col of ['customer_id','price','price_kurus','amount','payment_method','service_id'])assert.equal(columns.includes(col),false);
   assert.equal((await db.query('select count(*)::int as n from public.services')).rows[0].n,0);
   await db.exec("create function public.fail_block_audit() returns trigger language plpgsql as $$begin raise exception 'forced';end$$;create trigger fail_block_audit before insert on public.audit_logs for each row execute function public.fail_block_audit();");
   const failed=randomUUID();await assert.rejects(block(worker,failed,orgA,locA,emp,930,960));assert.equal((await db.query('select count(*)::int as n from public.time_blocks where id=$1',[failed])).rows[0].n,0);
   await db.exec('drop trigger fail_block_audit on public.audit_logs;drop function public.fail_block_audit()');
  });
  await t.test('new codes revoke earlier ones; expired and already-linked account claims fail',async()=>{
   const old=(await issue(a,orgA,peer)).rows[0].code;const fresh=(await issue(a,orgA,peer)).rows[0].code;
   await assert.rejects(accept(outsider,old),{code:'22023'});
   await assert.rejects(accept(worker,fresh),{code:'22023'});
   await db.query("update private.employee_link_codes set expires_at=now()-interval '1 second' where employee_id=$1",[peer]);
   await assert.rejects(accept(outsider,fresh),{code:'22023'});
   const pending=(await issue(a,orgA,peer)).rows[0].code;
   await db.query('update public.business_members set active=false where organization_id=$1 and user_id=$2',[orgA,a]);
   await assert.rejects(accept(outsider,pending),{code:'22023'});
   await db.query('update public.business_members set active=true where organization_id=$1 and user_id=$2',[orgA,a]);
  });
  await t.test('revoked branch or membership prevents self edits; anonymous endpoints are denied',async()=>{
   const mid=(await db.query('select id from public.business_members where user_id=$1 and organization_id=$2',[worker,orgA])).rows[0].id;
   await db.query('delete from public.member_location_access where member_id=$1',[mid]);await assert.rejects(block(worker,randomUUID(),orgA,locA,emp,1000,1015),{code:'42501'});
   await db.query('insert into public.member_location_access values($1,$2,$3)',[orgA,mid,locA]);await db.query('update public.business_members set active=false where id=$1',[mid]);await assert.rejects(block(worker,randomUUID(),orgA,locA,emp,1000,1015),{code:'42501'});
   await db.exec('set role anon');try{await assert.rejects(db.query('select * from public.time_blocks'),{code:'42501'});await assert.rejects(db.query('select public.accept_employee_link_code($1)',['a'.repeat(64)]),{code:'42501'});}finally{await db.exec('reset role');}
  });
 }finally{await db.close();}
});
