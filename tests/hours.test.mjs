import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {validWeek,validDateRange,timeMinutes,timeText} from '../src/features/hours/validation.mjs';
const week=(slots=[])=>Array.from({length:7},(_,i)=>({day:i+1,slots:i===0?slots:[]}));
test('weekly and date input validation rejects ambiguous and overlapping times',()=>{
 assert.equal(validWeek(week([[540,720],[780,1080]])),true);
 for(const value of [null,[],week([[720,540]]),week([[540,800],[780,900]]),week([[540,1440]]),week([[540,540]]),week([[540.5,600]]),week([['540',600]])])assert.equal(validWeek(value),false);
 assert.equal(validDateRange('2026-10-05','2026-10-05'),true);
 for(const pair of [['2026-02-30','2026-03-01'],['2026-10-06','2026-10-05'],['2026-01-01','2027-01-02'],['1999-01-01','1999-01-02'],['','']])assert.equal(validDateRange(...pair),false);
 assert.equal(timeMinutes('09:30'),570);assert.equal(timeText(570),'09:30');assert.equal(timeMinutes('24:00'),-1);
});
test('working schedules and full-day exceptions in PostgreSQL',async t=>{
 const db=new PGlite();const [a,b,manager]=[randomUUID(),randomUUID(),randomUUID()];
 async function asUser(user,sql,args=[]){await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);try{return await db.query(sql,args);}finally{await db.exec('reset role');}}
 const plan=(user,org,loc,emp,w,version=0)=>asUser(user,'select public.save_work_schedule($1,$2,$3,$4,$5) as id',[org,loc,emp,JSON.stringify(w),version]);
 const leave=(user,id,org,loc,emp,from,through,active=true,version=0)=>asUser(user,'select public.save_time_off($1,$2,$3,$4,$5,$6,$7,$8) as id',[id,org,loc,emp,from,through,active,version]);
 const intervals=(user,org,loc,emp,date='2026-10-05')=>asUser(user,'select * from public.get_working_intervals($1,$2,$3,$4)',[org,loc,emp,date]);
 try{
  await db.exec(`create role anon nologin;create role authenticated nologin;create schema auth;
   create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to anon,authenticated;`);
  for(const f of ['202610030001_identity_and_tenants.sql','202610030002_employees_and_services.sql','202610030003_working_hours.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
  for(const u of [a,b,manager])await db.query('insert into auth.users values($1,now())',[u]);
  const orgA=(await asUser(a,"select public.create_organization($1,'Salon A','Merkez') as id",[randomUUID()])).rows[0].id;
  const orgB=(await asUser(b,"select public.create_organization($1,'Salon B','Merkez') as id",[randomUUID()])).rows[0].id;
  const locA=(await db.query('select id from public.locations where organization_id=$1',[orgA])).rows[0].id;
  const locB=(await db.query('select id from public.locations where organization_id=$1',[orgB])).rows[0].id;
  const second=(await db.query("insert into public.locations(organization_id,name)values($1,'İkinci') returning id",[orgA])).rows[0].id;
  const emp=randomUUID(),otherEmp=randomUUID();
  for(const [user,id,org,loc] of [[a,emp,orgA,locA],[b,otherEmp,orgB,locB]])await asUser(user,"select public.save_catalog_item('employees',$1,$2,$3,'Test çalışan',true,0)",[id,org,loc]);
  const member=(await db.query("insert into public.business_members(organization_id,user_id,role)values($1,$2,'manager') returning id",[orgA,manager])).rows[0].id;
  await db.query('insert into public.member_location_access values($1,$2,$3)',[orgA,member,locA]);
  await t.test('missing branch or employee plan fails closed',async()=>{
   assert.equal((await intervals(a,orgA,locA,emp)).rows.length,0);
   await plan(a,orgA,locA,null,week([[540,720],[780,1080]]));
   assert.equal((await intervals(a,orgA,locA,emp)).rows.length,0);
  });
  await t.test('intersections subtract both breaks and use Istanbul timezone',async()=>{
   await plan(a,orgA,locA,emp,week([[600,840],[900,1140]]));
   const data=(await intervals(a,orgA,locA,emp)).rows.map(x=>[new Date(x.start_at).toISOString(),new Date(x.end_at).toISOString()]);
   assert.deepEqual(data,[['2026-10-05T07:00:00.000Z','2026-10-05T09:00:00.000Z'],['2026-10-05T10:00:00.000Z','2026-10-05T11:00:00.000Z'],['2026-10-05T12:00:00.000Z','2026-10-05T15:00:00.000Z']]);
   assert.equal((await intervals(a,orgA,locA,emp,'2026-10-06')).rows.length,0);
  });
  await t.test('SQL validation rejects invalid weeks even through direct API',async()=>{
   for(const w of [null,[],week([[540,500]]),week([[540,780],[700,800]]),week([[540,1440]]),week([[1,2],[3,4],[5,6],[7,8],[9,10]])])await assert.rejects(plan(a,orgA,locA,emp,w,1),{code:'22023'});
   const wrongDay=week();wrongDay[0].day=2;await assert.rejects(plan(a,orgA,locA,emp,wrongDay,1),{code:'22023'});
  });
  await t.test('weekly replay is idempotent and stale conflicting edits are rejected',async()=>{
   const original=(await plan(a,orgA,locA,emp,week([[600,840],[900,1140]]))).rows[0].id;
   assert.equal((await db.query('select count(*)::int as n from public.audit_logs where target_id=$1',[original])).rows[0].n,1);
   await assert.rejects(plan(a,orgA,locA,emp,week([[540,1080]]),0),{code:'40001'});
  });
  const leaveId=randomUUID();
  await t.test('employee leave and branch closure block inclusive dates; cancellation restores hours',async()=>{
   await leave(a,leaveId,orgA,locA,emp,'2026-10-05','2026-10-06');
   await leave(a,leaveId,orgA,locA,emp,'2026-10-05','2026-10-06');
   assert.equal((await db.query('select count(*)::int as n from public.audit_logs where target_id=$1',[leaveId])).rows[0].n,1);
   assert.equal((await intervals(a,orgA,locA,emp)).rows.length,0);
   assert.equal((await intervals(a,orgA,locA,emp,'2026-10-12')).rows.length,3);
   await leave(a,leaveId,orgA,locA,emp,'2026-10-05','2026-10-06',false,1);
   assert.equal((await intervals(a,orgA,locA,emp)).rows.length,3);
   const closure=randomUUID();await leave(a,closure,orgA,locA,null,'2026-10-05','2026-10-05');
   assert.equal((await intervals(a,orgA,locA,emp)).rows.length,0);
   await leave(a,closure,orgA,locA,null,'2026-10-05','2026-10-05',false,1);
   assert.equal((await intervals(a,orgA,locA,emp)).rows.length,3);
   await assert.rejects(leave(a,leaveId,orgA,locA,emp,'2026-10-07','2026-10-08',true,1),{code:'40001'});
  });
  await t.test('tenant and branch isolation, owner-only writes and anonymous access',async()=>{
   await plan(b,orgB,locB,null,week([[540,1080]]));
   await plan(a,orgA,second,null,week([[540,1080]]));
   for(const table of ['work_schedules','time_off']){
    assert.equal((await asUser(b,`select * from public.${table} where organization_id=$1`,[orgA])).rows.length,0);
    assert.equal((await asUser(manager,`select * from public.${table} where location_id=$1`,[second])).rows.length,0);
    await assert.rejects(asUser(a,`update public.${table} set version=version+1 where organization_id=$1`,[orgA]),{code:'42501'});
   }
   assert.equal((await intervals(manager,orgA,locA,emp)).rows.length,3);
   await assert.rejects(intervals(b,orgA,locA,emp),{code:'42501'});
   await assert.rejects(plan(manager,orgA,locA,null,week(),1),{code:'42501'});
   await assert.rejects(plan(a,orgA,locB,null,week()),{code:'42501'});
   await assert.rejects(plan(a,orgA,second,emp,week()),{code:'42501'});
   await assert.rejects(plan(a,orgA,locA,otherEmp,week()),{code:'42501'});
   await assert.rejects(leave(b,leaveId,orgB,locB,otherEmp,'2026-10-05','2026-10-06'),{code:'42501'});
   await assert.rejects(leave(manager,randomUUID(),orgA,locA,emp,'2026-10-05','2026-10-06'),{code:'42501'});
   await db.exec('set role anon');try{await assert.rejects(db.query('select * from public.work_schedules'),{code:'42501'});await assert.rejects(db.query('select * from public.get_working_intervals($1,$2,$3,$4)',[orgA,locA,emp,'2026-10-05']),{code:'42501'});}finally{await db.exec('reset role');}
  });
  await t.test('invalid dates and audit failure cannot leave partial writes',async()=>{
   await assert.rejects(leave(a,randomUUID(),orgA,locA,emp,'2026-10-06','2026-10-05'),{code:'22023'});
   await assert.rejects(leave(a,randomUUID(),orgA,locA,emp,'2026-01-01','2027-01-02'),{code:'22023'});
   await db.exec("create function public.reject_hours_audit() returns trigger language plpgsql as $$begin raise exception 'forced';end$$;create trigger reject_hours_audit before insert on public.audit_logs for each row execute function public.reject_hours_audit();");
   await assert.rejects(plan(a,orgA,locA,emp,week(),1));
   assert.equal((await intervals(a,orgA,locA,emp)).rows.length,3);
   const failedId=randomUUID();await assert.rejects(leave(a,failedId,orgA,locA,emp,'2026-10-05','2026-10-05'));
   assert.equal((await db.query('select count(*)::int as n from public.time_off where id=$1',[failedId])).rows[0].n,0);
   await db.exec('drop trigger reject_hours_audit on public.audit_logs;drop function public.reject_hours_audit()');
  });
  await t.test('inactive employee or branch and revoked membership have no working hours',async()=>{
   await db.query('update public.employees set active=false where id=$1',[emp]);assert.equal((await intervals(a,orgA,locA,emp)).rows.length,0);
   await assert.rejects(plan(a,orgA,locA,emp,week(),1),{code:'42501'});
   await db.query('update public.employees set active=true where id=$1',[emp]);
   await db.query('update public.locations set active=false where id=$1',[locA]);assert.equal((await intervals(a,orgA,locA,emp)).rows.length,0);
   await db.query('update public.business_members set active=false where user_id=$1',[a]);await assert.rejects(intervals(a,orgA,locA,emp),{code:'42501'});
  });
 }finally{await db.close();}
});
