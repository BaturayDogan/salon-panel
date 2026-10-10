import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
export async function appointmentsDb(){
 const db=new PGlite({extensions:{btree_gist}});
 await db.exec(`create role service_role nologin;create role anon nologin;create role authenticated nologin;create schema auth;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;`);
 for(const file of (await readdir(new URL('../../supabase/migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
 async function asUser(user,sql,args=[]){
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  try{return await db.query(sql,args);}finally{await db.exec('reset role');}
 }
 const week=Array.from({length:7},(_,i)=>({day:i+1,slots:[[540,720],[780,1080]]}));
 const fixtures=[];
 for(let i=0;i<2;i++){
  const owner=randomUUID(),worker=randomUUID();
  for(const u of [owner,worker])await db.query('insert into auth.users values($1,now())',[u]);
  const org=(await asUser(owner,"select public.create_organization($1,'Test salon','Merkez') id",[randomUUID()])).rows[0].id;
  const loc=(await db.query('select id from public.locations where organization_id=$1',[org])).rows[0].id;
  const emp=randomUUID(),svc=randomUUID(),customer=randomUUID(),assignment=randomUUID();
  for(const [kind,id] of [['employees',emp],['services',svc]])await asUser(owner,'select public.save_catalog_item($1,$2,$3,$4,$5,true,0,$6,$7)',[kind,id,org,loc,kind==='employees'?'Deniz':'Kesim',kind==='services'?30:null,kind==='services'?50000:null]);
  await asUser(owner,"select public.save_customer($1,$2,'Test müşteri','+905000000000',true,0)",[customer,org]);
  await asUser(owner,'select public.save_employee_service($1,$2,$3,$4,$5,true,0)',[assignment,org,loc,emp,svc]);
  for(const e of [null,emp])await asUser(owner,'select public.save_work_schedule($1,$2,$3,$4,0)',[org,loc,e,JSON.stringify(week)]);
  const member=(await db.query("insert into public.business_members(organization_id,user_id,role) values($1,$2,'employee') returning id",[org,worker])).rows[0].id;
  await db.query('insert into public.member_location_access values($1,$2,$3)',[org,member,loc]);
  await db.query('insert into public.employee_account_links values($1,$2,$3)',[org,emp,member]);
  fixtures.push({owner,worker,org,loc,emp,svc,customer,assignment,member});
 }
 const date='2090-01-02';
 const book=(f,id,minute,version=0,day=date)=>asUser(f.owner,'select public.save_appointment($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,f.org,f.loc,f.emp,f.customer,f.svc,day,minute,version]);
 const cancel=(f,id,version)=>asUser(f.owner,'select public.cancel_appointment($1,$2,$3)',[id,f.org,version]);
 const block=(f,id,start,end,version=0,active=true)=>asUser(f.owner,"select public.save_time_block($1,$2,$3,$4,$5,$6,$7,'meal',$8,$9)",[id,f.org,f.loc,f.emp,date,start,end,active,version]);
 return {db,asUser,fixtures,date,week,book,cancel,block};
}
