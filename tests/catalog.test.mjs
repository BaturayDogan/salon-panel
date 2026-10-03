import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {parsePriceKurus,parseDuration} from '../src/features/catalog/validation.mjs';
import {randomUUID} from 'node:crypto';

test('currency and duration reject rounding, exponent and out-of-range input',()=>{
 for(const [input,output] of [['450,50',45050],['0',0],['100000.00',10000000],['0.01',1],['10.5',1050]]) assert.equal(parsePriceKurus(input),output);
 for(const input of ['1e3','-1','2.555','1.000,00','100000.01','', 'Infinity']) assert.equal(parsePriceKurus(input),null);
 assert.equal(parseDuration('30'),30);
 for(const input of ['4','481','1e2','30.5','']) assert.equal(parseDuration(input),null);
});
test('catalog authorization, retries, revisions, validation and atomic audit',async t=>{
 const db=new PGlite();
 const [a,b,manager,employee]=Array.from({length:4},()=>randomUUID());
 async function asUser(user,sql,args=[]) {
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  try{return await db.query(sql,args);}finally{await db.exec('reset role');}
 }
 const save=(user,kind,id,org,loc,name,version=0,active=true,duration=null,price=null)=>asUser(user,'select public.save_catalog_item($1,$2,$3,$4,$5,$6,$7,$8,$9) as id',[kind,id,org,loc,name,active,version,duration,price]);
 try {
  await db.exec(`create role anon nologin;create role authenticated nologin;create schema auth;
   create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated,anon;`);
  for(const filename of ['202610030001_identity_and_tenants.sql','202610030002_employees_and_services.sql']) await db.exec(await readFile(new URL('../supabase/migrations/'+filename,import.meta.url),'utf8'));
  for(const id of [a,b,manager,employee]) await db.query('insert into auth.users values($1,now())',[id]);
  const orgA=(await asUser(a,"select public.create_organization($1,'Salon A','Merkez') as id",[randomUUID()])).rows[0].id;
  const orgB=(await asUser(b,"select public.create_organization($1,'Salon B','Merkez') as id",[randomUUID()])).rows[0].id;
  const locA=(await db.query('select id from public.locations where organization_id=$1',[orgA])).rows[0].id;
  const locB=(await db.query('select id from public.locations where organization_id=$1',[orgB])).rows[0].id;
  const locA2=(await db.query("insert into public.locations(organization_id,name) values($1,'İkinci') returning id",[orgA])).rows[0].id;
  for(const [user,role] of [[manager,'manager'],[employee,'employee']]) {
   const member=(await db.query('insert into public.business_members(organization_id,user_id,role) values($1,$2,$3) returning id',[orgA,user,role])).rows[0].id;
   await db.query('insert into public.member_location_access values($1,$2,$3)',[orgA,member,locA]);
  }
  const emp=randomUUID(),svc=randomUUID();
  await save(a,'employees',emp,orgA,locA,'Deniz');
  await save(a,'services',svc,orgA,locA,'Kesim',0,true,30,45050);
  await save(a,'employees',randomUUID(),orgA,locA2,'İkinci şube çalışanı');
  await save(b,'employees',randomUUID(),orgB,locB,'Başka işletme çalışanı');
  await save(b,'services',randomUUID(),orgB,locB,'Başka işletme hizmeti',0,true,45,50000);
  await t.test('owners isolated; assigned branch read-only for managers and employees',async()=>{
   for(const table of ['employees','services']) {
    assert.equal((await asUser(a,`select * from public.${table} where organization_id=$1`,[orgB])).rows.length,0);
    assert.equal((await asUser(b,`select * from public.${table} where organization_id=$1`,[orgA])).rows.length,0);
    for(const user of [manager,employee]) assert.equal((await asUser(user,`select * from public.${table}`)).rows.length,1);
   }
   for(const user of [manager,employee,b]) await assert.rejects(save(user,'employees',emp,orgA,locA,'Attack',1),{code:'42501'});
   await assert.rejects(save(a,'employees',randomUUID(),orgA,locB,'Cross branch'),{code:'42501'});
   await assert.rejects(save(b,'employees',emp,orgB,locB,'Guessed ID'),{code:'42501'});
  });
  await t.test('exact creation retry does not duplicate row or audit',async()=>{
   await save(a,'employees',emp,orgA,locA,'Deniz');
   await save(a,'services',svc,orgA,locA,'Kesim',0,true,30,45050);
   assert.equal((await db.query('select count(*)::int as n from public.audit_logs where target_id=$1',[emp])).rows[0].n,1);
   assert.equal((await db.query('select count(*)::int as n from public.audit_logs where target_id=$1',[svc])).rows[0].n,1);
   await assert.rejects(save(a,'employees',emp,orgA,locA,'Changed duplicate'),{code:'40001'});
  });
  await t.test('updates, deactivate/reactivate, stale revision and immutable branch',async()=>{
   await save(a,'services',svc,orgA,locA,'Kesim',1,false,40,55000);
   await save(a,'services',svc,orgA,locA,'Kesim',1,false,40,55000);
   const row=(await asUser(a,'select * from public.services where id=$1',[svc])).rows[0];
   assert.equal(row.active,false);assert.equal(row.price_kurus,55000);assert.equal(row.version,2);
   await assert.rejects(save(a,'services',svc,orgA,locA,'Stale',1,true,30,1),{code:'40001'});
   await save(a,'services',svc,orgA,locA,'Kesim',2,true,40,55000);
   await assert.rejects(save(a,'employees',emp,orgA,locA2,'Deniz',1),{code:'22023'});
  });
  await t.test('direct writes, anonymous reads and malformed values are denied',async()=>{
   for(const table of ['employees','services']) {
    await assert.rejects(asUser(a,`update public.${table} set active=false where organization_id=$1`,[orgA]),{code:'42501'});
    await assert.rejects(asUser(a,`delete from public.${table} where organization_id=$1`,[orgA]),{code:'42501'});
   }
   for(const [duration,price] of [[4,100],[481,100],[30,-1],[30,10000001],[null,100]]) await assert.rejects(save(a,'services',randomUUID(),orgA,locA,'Invalid',0,true,duration,price),{code:'22023'});
   await assert.rejects(save(a,'audit_logs',randomUUID(),orgA,locA,'Invalid'),{code:'22023'});
   await db.exec('set role anon');
   try{await assert.rejects(db.query('select * from public.employees'),{code:'42501'});await assert.rejects(db.query('select public.save_catalog_item($1,$2,$3,$4,$5,true,0)', ['employees',randomUUID(),orgA,locA,'Anon']),{code:'42501'});}finally{await db.exec('reset role');}
  });
  await t.test('audit failure rolls back create and update',async()=>{
   await db.exec("create function public.reject_catalog_audit() returns trigger language plpgsql as $$begin raise exception 'forced'; end$$;create trigger reject_catalog_audit before insert on public.audit_logs for each row execute function public.reject_catalog_audit();");
   const failed=randomUUID();
   await assert.rejects(save(a,'employees',failed,orgA,locA,'Rollback'));
   await assert.rejects(save(a,'employees',emp,orgA,locA,'Rollback edit',1));
   assert.equal((await db.query('select count(*)::int as n from public.employees where id=$1',[failed])).rows[0].n,0);
   assert.equal((await db.query('select name from public.employees where id=$1',[emp])).rows[0].name,'Deniz');
   await db.exec('drop trigger reject_catalog_audit on public.audit_logs;drop function public.reject_catalog_audit()');
  });
  await t.test('revoked membership and inactive branch cannot write',async()=>{
   await db.query('update public.locations set active=false where id=$1',[locA]);
   await assert.rejects(save(a,'employees',randomUUID(),orgA,locA,'Inactive'),{code:'42501'});
   await db.query('update public.business_members set active=false where user_id=$1',[a]);
   assert.equal((await asUser(a,'select * from public.employees')).rows.length,0);
   await assert.rejects(save(a,'employees',randomUUID(),orgA,locA2,'Revoked'),{code:'42501'});
  });
 }finally{await db.close();}
});
