import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {normalizePhone} from '../src/features/customers/validation.mjs';

test('phone formats normalize to one identifier without guessing foreign country codes',()=>{
 for(const input of ['0532 123 45 67','(532) 123-45-67','+90 532 123 45 67','00905321234567','905321234567']) assert.equal(normalizePhone(input),'+905321234567');
 assert.equal(normalizePhone('+44 20 1234 5678'),'+442012345678');
 for(const input of ['',null,'123','+012345678','+90532abc4567','+90+5321234567','+1234567890123456','905321234567 ext 2','12345678901']) assert.equal(normalizePhone(input),null);
});
test('customer privacy and employee-service integrity across all migrations',async t=>{
 const db=new PGlite();
 const [a,b,manager,worker]=Array.from({length:4},()=>randomUUID());
 async function asUser(user,sql,args=[]) {
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  try{return await db.query(sql,args);}finally{await db.exec('reset role');}
 }
 const customer=(u,id,org,name='Deniz',phone='+905321234567',version=0,active=true)=>asUser(u,'select public.save_customer($1,$2,$3,$4,$5,$6)',[id,org,name,phone,active,version]);
 const assignment=(u,id,org,loc,emp,svc,version=0,active=true)=>asUser(u,'select public.save_employee_service($1,$2,$3,$4,$5,$6,$7)',[id,org,loc,emp,svc,active,version]);
 const catalog=(u,kind,id,org,loc)=>asUser(u,'select public.save_catalog_item($1,$2,$3,$4,$5,true,0,$6,$7)',[kind,id,org,loc,kind==='employees'?'Deniz':'Kesim',kind==='services'?30:null,kind==='services'?50000:null]);
 try {
  await db.exec(`create role anon nologin;create role authenticated nologin;create schema auth;
   create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated,anon;`);
  for(const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')&&x<'202610040006').sort()) await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  for(const user of [a,b,manager,worker]) await db.query('insert into auth.users values($1,now())',[user]);
  const orgA=(await asUser(a,"select public.create_organization($1,'Salon A','Merkez') as id",[randomUUID()])).rows[0].id;
  const orgB=(await asUser(b,"select public.create_organization($1,'Salon B','Merkez') as id",[randomUUID()])).rows[0].id;
  const locA=(await db.query('select id from public.locations where organization_id=$1',[orgA])).rows[0].id;
  const locB=(await db.query('select id from public.locations where organization_id=$1',[orgB])).rows[0].id;
  const locA2=(await db.query("insert into public.locations(organization_id,name) values($1,'İkinci') returning id",[orgA])).rows[0].id;
  for(const [u,role] of [[manager,'manager'],[worker,'employee']]) {
   const member=(await db.query('insert into public.business_members(organization_id,user_id,role) values($1,$2,$3) returning id',[orgA,u,role])).rows[0].id;
   await db.query('insert into public.member_location_access values($1,$2,$3)',[orgA,member,locA]);
  }
  const ca=randomUUID(),cb=randomUUID(),emp=randomUUID(),svc=randomUUID(),emp2=randomUUID(),svc2=randomUUID(),empB=randomUUID(),svcB=randomUUID(),link=randomUUID(),link2=randomUUID();
  await customer(a,ca,orgA);await customer(b,cb,orgB);
  for(const [u,org,loc,e,s] of [[a,orgA,locA,emp,svc],[a,orgA,locA2,emp2,svc2],[b,orgB,locB,empB,svcB]]) {
   await catalog(u,'employees',e,org,loc);await catalog(u,'services',s,org,loc);
  }
  await assignment(a,link,orgA,locA,emp,svc);await assignment(a,link2,orgA,locA2,emp2,svc2);
  await assignment(b,randomUUID(),orgB,locB,empB,svcB);
  await t.test('customer directory is owner-only, other tenants cannot read or change guessed IDs',async()=>{
   assert.equal((await asUser(a,'select * from public.customers')).rows.length,1);
   assert.equal((await asUser(a,'select * from public.customers where id=$1',[cb])).rows.length,0);
   for(const u of [manager,worker]) {
    assert.equal((await asUser(u,'select * from public.customers')).rows.length,0);
    await assert.rejects(customer(u,ca,orgA,'Changed','+905321234567',1),{code:'42501'});
   }
   await assert.rejects(customer(b,ca,orgA),{code:'42501'});
   await assert.rejects(customer(b,ca,orgB),{code:'42501'});
  });
  await t.test('phone uniqueness includes inactive customers but permits a different business',async()=>{
   await assert.rejects(customer(a,randomUUID(),orgA),{code:'23505'});
   await customer(a,ca,orgA,'Deniz','+905321234567',1,false);
   await assert.rejects(customer(a,randomUUID(),orgA),{code:'23505'});
   await customer(a,ca,orgA,'Deniz','+905321234567',2,true);
   assert.equal((await db.query('select count(*)::int n from public.customers')).rows[0].n,2);
  });
  await t.test('customer retries, stale edits and invalid direct RPC input',async()=>{
   const id=randomUUID();
   await customer(a,id,orgA,'Yeni','+905551234567');await customer(a,id,orgA,'Yeni','+905551234567');
   assert.equal((await db.query('select count(*)::int n from public.audit_logs where target_id=$1',[id])).rows[0].n,1);
   await customer(a,id,orgA,'Düzenleme','+905551234567',1);
   await assert.rejects(customer(a,id,orgA,'Eski','+905551234567',1),{code:'40001'});
   for(const phone of ['05321234567','+012345678','+123','+1234567890123456',null]) await assert.rejects(customer(a,randomUUID(),orgA,'Test',phone),{code:'22023'});
   await assert.rejects(customer(a,randomUUID(),orgA,'X','+905501234567'),{code:'22023'});
   await assert.rejects(customer(a,randomUUID(),orgA,'Test','+905501234567',-1),{code:'22023'});
  });
  await t.test('assignment branch isolation and owner-only mutations',async()=>{
   for(const u of [manager,worker]) {
    assert.equal((await asUser(u,'select * from public.employee_services')).rows.length,1);
    await assert.rejects(assignment(u,randomUUID(),orgA,locA,emp,svc),{code:'42501'});
   }
   assert.equal((await asUser(b,'select * from public.employee_services where organization_id=$1',[orgA])).rows.length,0);
   await assert.rejects(assignment(a,randomUUID(),orgA,locA,emp,svc2),{code:'42501'});
   await assert.rejects(assignment(a,randomUUID(),orgA,locA,empB,svc),{code:'42501'});
   await assert.rejects(assignment(b,link,orgB,locB,empB,svcB),{code:'42501'});
   // FK invariants hold even for a privileged accidental write.
   await assert.rejects(db.query('insert into public.employee_services(id,organization_id,location_id,employee_id,service_id) values($1,$2,$3,$4,$5)',[randomUUID(),orgA,locA,emp,svc2]),{code:'23503'});
  });
  await t.test('assignment retries, duplicate pairs, immutable scope and stale revisions',async()=>{
   await assignment(a,link,orgA,locA,emp,svc);
   assert.equal((await db.query('select count(*)::int n from public.audit_logs where target_id=$1',[link])).rows[0].n,1);
   await assert.rejects(assignment(a,randomUUID(),orgA,locA,emp,svc),{code:'23505'});
   await assignment(a,link,orgA,locA,emp,svc,1,false);
   await assignment(a,link,orgA,locA,emp,svc,1,false);
   await assert.rejects(assignment(a,link,orgA,locA,emp,svc,1,true),{code:'40001'});
   await assert.rejects(assignment(a,link,orgA,locA2,emp2,svc2,2),{code:'22023'});
   await assignment(a,link,orgA,locA,emp,svc,2,true);
  });
  await t.test('inactive catalog blocks activation but still allows cancellation',async()=>{
   await db.query('update public.services set active=false where id=$1',[svc]);
   await assignment(a,link,orgA,locA,emp,svc,3,false);
   await assert.rejects(assignment(a,link,orgA,locA,emp,svc,4,true),{code:'42501'});
   await db.query('update public.services set active=true where id=$1',[svc]);
   await db.query('update public.employees set active=false where id=$1',[emp]);
   await assert.rejects(assignment(a,link,orgA,locA,emp,svc,4,true),{code:'42501'});
   await db.query('update public.employees set active=true where id=$1',[emp]);
   await assignment(a,link,orgA,locA,emp,svc,4,true);
  });
  await t.test('direct writes and anonymous access denied',async()=>{
   for(const table of ['customers','employee_services']) {
    await assert.rejects(asUser(a,`update public.${table} set active=false`),{code:'42501'});
    await assert.rejects(asUser(a,`delete from public.${table}`),{code:'42501'});
   }
   await db.exec('set role anon');
   try {
    for(const table of ['customers','employee_services']) await assert.rejects(db.query(`select * from public.${table}`),{code:'42501'});
    await assert.rejects(db.query("select public.save_customer($1,$2,'Anon','+905321234567',true,0)",[randomUUID(),orgA]),{code:'42501'});
    await assert.rejects(db.query('select public.save_employee_service($1,$2,$3,$4,$5,true,0)',[randomUUID(),orgA,locA,emp,svc]),{code:'42501'});
   }finally{await db.exec('reset role');}
  });
  await t.test('audit failure atomically rolls back customer and assignment changes',async()=>{
   await db.exec("create function public.reject_new_audit() returns trigger language plpgsql as $$begin raise exception 'forced'; end$$;create trigger reject_new_audit before insert on public.audit_logs for each row execute function public.reject_new_audit();");
   const id=randomUUID();
   await assert.rejects(customer(a,id,orgA,'Rollback','+905331234567'));
   await assert.rejects(customer(a,ca,orgA,'Rollback edit','+905321234567',3));
   await assert.rejects(assignment(a,link,orgA,locA,emp,svc,5,false));
   assert.equal((await db.query('select * from public.customers where id=$1',[id])).rows.length,0);
   assert.equal((await db.query('select name from public.customers where id=$1',[ca])).rows[0].name,'Deniz');
   assert.equal((await db.query('select active from public.employee_services where id=$1',[link])).rows[0].active,true);
   await db.exec('drop trigger reject_new_audit on public.audit_logs;drop function public.reject_new_audit()');
  });
  await t.test('revocation immediately removes customer access and mutation permissions',async()=>{
   await db.query('update public.business_members set active=false where user_id=$1',[a]);
   assert.equal((await asUser(a,'select * from public.customers')).rows.length,0);
   await assert.rejects(customer(a,ca,orgA),{code:'42501'});
   await assert.rejects(assignment(a,link,orgA,locA,emp,svc,5,false),{code:'42501'});
  });
 }finally{await db.close();}
});
