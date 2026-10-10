import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {appointmentsDb} from './helpers/appointments-db.mjs';
import {money,monthBounds,validRevenueReport} from '../src/features/payments/validation.mjs';

test('revenue formatting preserves kurus and validates aggregate precision',()=>{
 assert.match(money(45050),/450,50/);assert.match(money(0),/0,00/);
 for(const n of [-1,0.1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>money(n));
 assert.deepEqual(monthBounds('2028-02-15'),{from:'2028-02-01',through:'2028-02-29'});
 assert.equal(validRevenueReport({total_kurus:0,count:0,methods:[],employees:[],services:[]}),true);
 assert.equal(validRevenueReport({total_kurus:NaN,count:0,methods:[],employees:[],services:[]}),false);
});
test('outcomes, cash receipts, corrections and private financial access',async t=>{
 const {db,asUser,fixtures:[a,b],book,cancel}=await appointmentsDb();
 const finish=(f,id,status='completed',version=1)=>asUser(f.owner,'select public.finish_appointment($1,$2,$3,$4)',[id,f.org,status,version]);
 const pay=(f,id,app,amount=45050,method='cash',version=0,reason=null)=>asUser(f.owner,'select public.save_payment($1,$2,$3,$4,$5,$6,$7)',[id,f.org,app,amount,method,version,reason]);
 const report=(f,from,through=from)=>asUser(f.owner,'select public.get_revenue_report($1,$2,$3) report',[f.org,from,through]);
 // Privileged local fixtures only: backdate a booked appointment to test elapsed states.
 let elapsedIndex=2;
 async function elapsed(f){const id=randomUUID();await book(f,id,540);elapsedIndex++;
  await db.query("update public.appointments set start_at=date_trunc('day',now())-make_interval(days=>$2),end_at=date_trunc('day',now())-make_interval(days=>$2)+interval '30 minutes' where id=$1",[id,elapsedIndex]);return id;}
 const app=await elapsed(a),receipt=randomUUID();
 try{
  await t.test('cannot collect from confirmed, cancelled, future or no-show appointments',async()=>{
   await assert.rejects(pay(a,randomUUID(),app),{code:'22023'});
   const future=randomUUID();await book(a,future,900);
   await assert.rejects(finish(a,future),{code:'22023'});await assert.rejects(finish(a,future,'no_show'),{code:'22023'});
   await cancel(a,future,1);await assert.rejects(pay(a,randomUUID(),future),{code:'22023'});await assert.rejects(finish(a,future,'completed',2),{code:'22023'});
   const absent=await elapsed(a);await finish(a,absent,'no_show');await finish(a,absent,'no_show');
   await assert.rejects(pay(a,randomUUID(),absent),{code:'22023'});
   assert.equal((await db.query('select count(*)::int n from public.transactions')).rows[0].n,0);
  });
  await t.test('completion is idempotent and creates no revenue until actual payment is recorded',async()=>{
   await finish(a,app);await finish(a,app);
   assert.equal((await db.query('select count(*)::int n from public.audit_logs where target_id=$1 and action=$2',[app,'appointment.completed'])).rows[0].n,1);
   assert.equal((await db.query('select count(*)::int n from public.transactions')).rows[0].n,0);
   await assert.rejects(finish(a,app,'no_show',1),{code:'40001'});
   await assert.rejects(cancel(a,app,2),{code:'22023'});
   await pay(a,receipt,app);await pay(a,receipt,app);
   await assert.rejects(pay(a,randomUUID(),app),{code:'23505'});
   const row=(await db.query('select * from public.transactions where id=$1',[receipt])).rows[0];assert.equal(row.amount_kurus,45050);assert.equal(row.version,1);
   assert.equal((await db.query('select count(*)::int n from public.audit_logs where target_id=$1',[receipt])).rows[0].n,1);
  });
  await t.test('original list-price snapshot is owner-only and survives catalog changes',async()=>{
   await db.query('update public.services set price_kurus=99000 where id=$1',[a.svc]);
   assert.equal((await asUser(a.owner,'select public.get_appointment_list_price($1,$2) amount',[a.org,app])).rows[0].amount,50000);
   await assert.rejects(asUser(a.worker,'select public.get_appointment_list_price($1,$2)',[a.org,app]),{code:'42501'});
   await assert.rejects(asUser(b.owner,'select public.get_appointment_list_price($1,$2)',[b.org,app]),{code:'42501'});
  });
  await t.test('corrections retain old values, preserve receipt date and reject stale revisions',async()=>{
   const old=(await db.query('select received_at from public.transactions where id=$1',[receipt])).rows[0].received_at;
   await pay(a,receipt,app,47525,'card',1,'both');await pay(a,receipt,app,47525,'card',1,'both');
   const row=(await db.query('select * from public.transactions where id=$1',[receipt])).rows[0];assert.equal(row.version,2);assert.equal(new Date(row.received_at).toISOString(),new Date(old).toISOString());
   const history=(await db.query('select * from private.transaction_revisions where transaction_id=$1',[receipt])).rows;
   assert.equal(history.length,1);assert.equal(history[0].previous_amount_kurus,45050);assert.equal(history[0].previous_payment_method,'cash');
   await assert.rejects(pay(a,receipt,app,50000,'cash',1,'amount'),{code:'40001'});
   await assert.rejects(pay(a,receipt,app,50000,'cash',2,null),{code:'22023'});
  });
  await t.test('day boundaries use Istanbul receipt time, not appointment date; breakdowns total correctly',async()=>{
   const zero=await elapsed(a);await finish(a,zero);const z=randomUUID();await pay(a,z,zero,0,'other');
   const next=await elapsed(a);await finish(a,next);const n=randomUUID();await pay(a,n,next,20000,'cash');
   await db.query("update public.transactions set received_at='2026-10-03 21:00:00+00' where id=$1",[receipt]);
   await db.query("update public.transactions set received_at='2026-10-04 20:59:59+00' where id=$1",[z]);
   await db.query("update public.transactions set received_at='2026-10-04 21:00:00+00' where id=$1",[n]);
   const day=(await report(a,'2026-10-04')).rows[0].report;
   assert.equal(day.total_kurus,47525);assert.equal(day.count,2);assert.equal(day.methods.length,2);assert.equal(day.employees[0].total_kurus,47525);
   assert.equal(day.services.reduce((sum,x)=>sum+x.total_kurus,0),47525);
   assert.equal((await report(a,'2026-10-05')).rows[0].report.total_kurus,20000);
   assert.equal((await report(a,'2026-10-03')).rows[0].report.total_kurus,0);
   assert.equal((await report(a,'2026-10-01','2026-10-31')).rows[0].report.total_kurus,67525);
  });
  await t.test('manager/employee and foreign tenant cannot read or change money or outcomes',async()=>{
   const other=await elapsed(b);await finish(b,other);await pay(b,randomUUID(),other,99999,'cash');
   assert.equal((await asUser(a.owner,'select * from public.transactions where organization_id=$1',[b.org])).rows.length,0);
   for(const u of [a.worker,b.owner]){
    assert.equal((await asUser(u,'select * from public.transactions where organization_id=$1',[a.org])).rows.length,0);
    await assert.rejects(pay({...a,owner:u},receipt,app,100,'cash',2,'amount'),{code:'42501'});
    await assert.rejects(report({...a,owner:u},'2026-10-04'),{code:'42501'});
    await assert.rejects(finish({...a,owner:u},app),{code:'42501'});
   }
   await assert.rejects(pay(b,receipt,other),{code:'42501'});
   await assert.rejects(pay(a,randomUUID(),other),{code:'42501'});
   await db.query("update public.business_members set role='manager' where user_id=$1",[a.worker]);
   await assert.rejects(report({...a,owner:a.worker},'2026-10-04'),{code:'42501'});
   assert.equal((await asUser(a.worker,'select * from public.transactions')).rows.length,0);
   for(const table of ['private.transaction_revisions','private.appointment_prices'])await assert.rejects(asUser(a.owner,`select * from ${table}`),{code:'42501'});
   await assert.rejects(asUser(a.owner,'update public.transactions set amount_kurus=1'),{code:'42501'});
   await assert.rejects(asUser(a.owner,'delete from public.transactions'),{code:'42501'});
  });
  await t.test('direct RPC amounts, methods, date ranges and transitions are validated',async()=>{
   for(const [amount,method] of [[-1,'cash'],[10000001,'cash'],[null,'cash'],[100,'crypto']])await assert.rejects(pay(a,randomUUID(),app,amount,method),{code:'22023'});
   for(const [from,to] of [['2026-10-05','2026-10-01'],['2026-01-01','2027-12-01'],[null,'2026-10-04']])await assert.rejects(report(a,from,to),{code:'22023'});
   await assert.rejects(finish(a,app,'confirmed'),{code:'22023'});
  });
  await t.test('audit failure rolls back completion, payment and correction history together',async()=>{
   const unpaid=await elapsed(a);await finish(a,unpaid);const unfinished=await elapsed(a);
   await db.exec("create function public.reject_payment_audit() returns trigger language plpgsql as $$begin raise exception 'forced'; end$$;create trigger reject_payment_audit before insert on public.audit_logs for each row execute function public.reject_payment_audit();");
   const id=randomUUID();await assert.rejects(pay(a,id,unpaid));await assert.rejects(finish(a,unfinished));await assert.rejects(pay(a,receipt,app,999,'cash',2,'amount'));
   assert.equal((await db.query('select * from public.transactions where id=$1',[id])).rows.length,0);
   assert.equal((await db.query('select status from public.appointments where id=$1',[unfinished])).rows[0].status,'confirmed');
   assert.equal((await db.query('select amount_kurus from public.transactions where id=$1',[receipt])).rows[0].amount_kurus,47525);
   assert.equal((await db.query('select count(*)::int n from private.transaction_revisions where transaction_id=$1',[receipt])).rows[0].n,1);
   await db.exec('drop trigger reject_payment_audit on public.audit_logs;drop function public.reject_payment_audit()');
  });
  await t.test('early completion remains unavailable until planned end; no-show frees time',async()=>{
   const early=await elapsed(a);
   await db.query("update public.appointments set start_at=now()-interval '1 minute',end_at=now()+interval '29 minutes' where id=$1",[early]);
   await finish(a,early);
   await assert.rejects(db.query("insert into public.appointments select $1,organization_id,location_id,employee_id,customer_id,service_id,customer_name,service_name,duration_minutes,start_at,end_at,'confirmed',source,1,created_by,created_at,updated_at from public.appointments where id=$2",[randomUUID(),early]),{code:'23P01'});
   const absent=await elapsed(a);await finish(a,absent,'no_show');
   await db.query("insert into public.appointments select $1,organization_id,location_id,employee_id,customer_id,service_id,customer_name,service_name,duration_minutes,start_at,end_at,'confirmed',source,1,created_by,created_at,updated_at from public.appointments where id=$2",[randomUUID(),absent]);
  });
  await t.test('anonymous and revoked memberships cannot access report or payment functions',async()=>{
   await db.exec('set role anon');try{
    await assert.rejects(db.query('select * from public.transactions'),{code:'42501'});
    await assert.rejects(db.query("select public.get_revenue_report($1,'2026-10-04','2026-10-04')",[a.org]),{code:'42501'});
   }finally{await db.exec('reset role');}
   await db.query('update public.business_members set active=false where user_id=$1',[a.owner]);
   await assert.rejects(report(a,'2026-10-04'),{code:'42501'});
   assert.equal((await asUser(a.owner,'select * from public.transactions')).rows.length,0);
  });
 }finally{await db.close();}
});
