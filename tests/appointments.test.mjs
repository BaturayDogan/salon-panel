import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {appointmentsDb} from './helpers/appointments-db.mjs';
import {parseAppointmentTime,appointmentClock,appointmentDate,shiftDate} from '../src/features/appointments/validation.mjs';
test('appointment dates use Istanbul and reject malformed minute values',()=>{
 assert.deepEqual(parseAppointmentTime('2090-01-02','09:30'),{date:'2090-01-02',minute:570});
 for(const [d,t] of [['2027-02-29','09:00'],['2090-01-02','24:00'],['2090-01-02','9:30'],['2090-01-02','09:30:01'],['2101-01-01','12:00']])assert.equal(parseAppointmentTime(d,t),null);
 assert.equal(appointmentDate('2026-10-03T22:30:00Z'),'2026-10-04');assert.equal(appointmentClock('2026-10-03T22:30:00Z'),'01:30');
 assert.equal(shiftDate('2028-02-28',1),'2028-02-29');
});
test('appointment database rules, visibility and availability edits',async t=>{
 const {db,asUser,fixtures:[a,b],date,week,book,cancel,block}=await appointmentsDb();
 const first=randomUUID();
 try{
  await t.test('booking commits names, duration, private list-price snapshot and one audit',async()=>{
   await book(a,first,600);await book(a,first,600);
   const row=(await db.query('select * from public.appointments where id=$1',[first])).rows[0];
   assert.equal(row.customer_name,'Test müşteri');assert.equal(row.duration_minutes,30);assert.equal(new Date(row.start_at).toISOString(),date+'T07:00:00.000Z');
   assert.equal((await db.query('select list_price_kurus from private.appointment_prices where appointment_id=$1',[first])).rows[0].list_price_kurus,50000);
   assert.equal((await db.query('select count(*)::int n from public.audit_logs where target_id=$1',[first])).rows[0].n,1);
   await assert.rejects(book(a,first,615),{code:'40001'});
  });
  await t.test('overlap rejected by database constraint; touching intervals allowed',async()=>{
   for(const start of [585,600,615])await assert.rejects(book(a,randomUUID(),start),{code:'23P01'});
   await assert.rejects(db.query("insert into public.appointments select $1,organization_id,location_id,employee_id,customer_id,service_id,customer_name,service_name,duration_minutes,start_at,end_at,status,source,version,created_by,created_at,updated_at from public.appointments where id=$2",[randomUUID(),first]),{code:'23P01'});
   const adjacent=randomUUID();await book(a,adjacent,630);await cancel(a,adjacent,1);
  });
  await t.test('outside work, break crossing, missing plan and manual blocks fail closed',async()=>{
   for(const start of [510,705,720,1065,1430])await assert.rejects(book(a,randomUUID(),start),{code:'23P01'});
   const id=randomUUID();await block(a,id,840,870);
   await assert.rejects(book(a,randomUUID(),840),{code:'23P01'});
   await block(a,id,840,870,1,false);
   await db.query('delete from public.work_schedules where employee_id=$1',[a.emp]);
   await assert.rejects(book(a,randomUUID(),840),{code:'23P01'});
   await asUser(a.owner,'select public.save_work_schedule($1,$2,$3,$4,0)',[a.org,a.loc,a.emp,JSON.stringify(week)]);
  });
  await t.test('existing bookings protect against new blocks, leave and schedule shrink atomically',async()=>{
   const id=randomUUID();await assert.rejects(block(a,id,600,630),{code:'23P01'});
   assert.equal((await db.query('select * from public.time_blocks where id=$1',[id])).rows.length,0);
   const leave=randomUUID();await assert.rejects(asUser(a.owner,'select public.save_time_off($1,$2,$3,$4,$5,$5,true,0)',[leave,a.org,a.loc,null,date]),{code:'23P01'});
   assert.equal((await db.query('select * from public.time_off where id=$1',[leave])).rows.length,0);
   const closed=week.map(x=>({...x,slots:[]}));
   for(const e of [null,a.emp])await assert.rejects(asUser(a.owner,'select public.save_work_schedule($1,$2,$3,$4,1)',[a.org,a.loc,e,JSON.stringify(closed)]),{code:'23P01'});
   assert.equal((await db.query('select version from public.work_schedules where employee_id=$1',[a.emp])).rows[0].version,1);
   const touching=randomUUID();await block(a,touching,630,660);await block(a,touching,630,660,1,false);
  });
  await t.test('moving existing block into a booking fails and preserves the old block',async()=>{
   const id=randomUUID();await block(a,id,900,930);
   await assert.rejects(block(a,id,600,630,1,true),{code:'23P01'});
   assert.equal((await db.query('select start_minute from public.time_blocks where id=$1',[id])).rows[0].start_minute,900);
   await block(a,id,900,930,1,false);
  });
  await t.test('slots exclude appointments, blocks, breaks and use full service duration',async()=>{
   const result=await asUser(a.owner,'select * from public.get_available_slots($1,$2,$3,$4,$5)',[a.org,a.loc,a.emp,a.svc,date]);
   const hours=result.rows.map(x=>appointmentClock(x.start_at));
   assert.ok(hours.includes('09:00'));assert.ok(hours.includes('10:30'));assert.ok(!hours.includes('10:00'));assert.ok(!hours.includes('09:45'));assert.ok(!hours.includes('11:45'));assert.ok(!hours.includes('12:00'));
  });
  await t.test('employee sees own bookings only; foreign org, guessed scope, direct DML and private prices denied',async()=>{
   await book(b,randomUUID(),600);
   const peer=randomUUID();
   await asUser(a.owner,"select public.save_catalog_item('employees',$1,$2,$3,'İkinci çalışan',true,0)",[peer,a.org,a.loc]);
   await asUser(a.owner,'select public.save_employee_service($1,$2,$3,$4,$5,true,0)',[randomUUID(),a.org,a.loc,peer,a.svc]);
   await asUser(a.owner,'select public.save_work_schedule($1,$2,$3,$4,0)',[a.org,a.loc,peer,JSON.stringify(week)]);
   await book({...a,emp:peer},randomUUID(),600);
   assert.equal((await asUser(a.worker,'select * from public.appointments')).rows.length,2); // own first and cancelled adjacent, not the peer's appointment
   await assert.rejects(asUser(a.worker,'select * from public.get_available_slots($1,$2,$3,$4,$5)',[a.org,a.loc,peer,a.svc,date]),{code:'42501'});
   assert.equal((await asUser(a.owner,'select * from public.appointments where organization_id=$1',[b.org])).rows.length,0);
   await assert.rejects(book({...a,owner:a.worker},randomUUID(),900),{code:'42501'});
   await assert.rejects(book({...a,owner:b.owner},randomUUID(),900),{code:'42501'});
   await assert.rejects(book({...a,customer:b.customer},randomUUID(),900),{code:'42501'});
   await assert.rejects(book({...a,emp:b.emp},randomUUID(),900),{code:'42501'});
   await assert.rejects(book({...b},first,600),{code:'42501'});
   for(const user of [a.owner,a.worker]){
    await assert.rejects(asUser(user,'select * from private.appointment_prices'),{code:'42501'});
    await assert.rejects(asUser(user,"update public.appointments set status='cancelled'"),{code:'42501'});
    await assert.rejects(asUser(user,'delete from public.appointments'),{code:'42501'});
    await assert.rejects(asUser(user,'select private.save_work_schedule($1,$2,$3,$4,1)',[a.org,a.loc,a.emp,JSON.stringify(week)]),{code:'42501'});
   }
   await assert.rejects(asUser(b.worker,'select * from public.get_available_slots($1,$2,$3,$4,$5)',[a.org,a.loc,a.emp,a.svc,date]),{code:'42501'});
  });
  await t.test('reschedule retains duration and price, handles self-overlap and rejects stale edit',async()=>{
   await db.query('update public.services set duration_minutes=60,price_kurus=80000 where id=$1',[a.svc]);
   await book(a,first,615,1);await book(a,first,615,1);
   const row=(await db.query('select * from public.appointments where id=$1',[first])).rows[0];
   assert.equal(row.duration_minutes,30);assert.equal(row.version,2);
   assert.equal((await db.query('select list_price_kurus from private.appointment_prices where appointment_id=$1',[first])).rows[0].list_price_kurus,50000);
   await assert.rejects(book(a,first,660,1),{code:'40001'});
   await db.query('update public.services set duration_minutes=30,price_kurus=50000 where id=$1',[a.svc]);
  });
  await t.test('cancel frees slot, retry is harmless and stale cancellation fails',async()=>{
   await assert.rejects(cancel(a,first,1),{code:'40001'});
   await cancel(a,first,2);await cancel(a,first,2);
   await book(a,randomUUID(),615);
   await assert.rejects(book(a,first,700,3),{code:'22023'});
  });
  await t.test('inactive customer, service, employee and assignment cannot be booked',async()=>{
   for(const [table,id] of [['customers',a.customer],['services',a.svc],['employees',a.emp],['employee_services',a.assignment]]){
    await db.query(`update public.${table} set active=false where id=$1`,[id]);
    await assert.rejects(book(a,randomUUID(),900),{code:table==='employee_services'?'22023':'42501'});
    await db.query(`update public.${table} set active=true where id=$1`,[id]);
   }
   await assert.rejects(book(a,randomUUID(),900,0,'2020-01-01'),{code:'22023'});
  });
  await t.test('audit error rolls back appointment, snapshot price and rescheduling',async()=>{
   const existing=randomUUID();await book(a,existing,900);
   await db.exec("create function public.reject_appointment_audit() returns trigger language plpgsql as $$begin raise exception 'forced'; end$$;create trigger reject_appointment_audit before insert on public.audit_logs for each row execute function public.reject_appointment_audit();");
   const id=randomUUID();await assert.rejects(book(a,id,960));await assert.rejects(book(a,existing,975,1));await assert.rejects(cancel(a,existing,1));
   assert.equal((await db.query('select * from public.appointments where id=$1',[id])).rows.length,0);
   assert.equal((await db.query('select * from private.appointment_prices where appointment_id=$1',[id])).rows.length,0);
   assert.equal((await db.query('select version from public.appointments where id=$1',[existing])).rows[0].version,1);
   await db.exec('drop trigger reject_appointment_audit on public.audit_logs;drop function public.reject_appointment_audit()');
  });
  await t.test('touching work intervals form one continuous bookable span',async()=>{
   const touching=week.map(x=>({...x,slots:[[540,600],[600,720],[780,1080]]}));
   for(const e of [null,a.emp])await asUser(a.owner,'select public.save_work_schedule($1,$2,$3,$4,1)',[a.org,a.loc,e,JSON.stringify(touching)]);
   await book(a,randomUUID(),585,0,'2090-01-03');
  });
  await t.test('revoked access and anonymous calls fail closed',async()=>{
   await db.query('delete from public.member_location_access where member_id=$1',[a.member]);
   assert.equal((await asUser(a.worker,'select * from public.appointments')).rows.length,0);
   await db.exec('set role anon');try{
    await assert.rejects(db.query('select * from public.appointments'),{code:'42501'});
    await assert.rejects(db.query('select public.cancel_appointment($1,$2,1)',[first,a.org]),{code:'42501'});
   }finally{await db.exec('reset role');}
   await db.query('update public.business_members set active=false where user_id=$1',[a.owner]);
   await assert.rejects(book(a,randomUUID(),990),{code:'42501'});
  });
 }finally{await db.close();}
});
