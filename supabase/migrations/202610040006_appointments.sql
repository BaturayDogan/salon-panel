begin;
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
create table public.appointments (
 id uuid primary key,
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null,
 employee_id uuid not null,
 customer_id uuid not null,
 service_id uuid not null,
 customer_name text not null,
 service_name text not null,
 duration_minutes integer not null check(duration_minutes between 5 and 480),
 start_at timestamptz not null,
 end_at timestamptz not null,
 status text not null default 'confirmed' check(status in ('confirmed','cancelled')),
 source text not null default 'manual' check(source='manual'),
 version integer not null default 1 check(version>0),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(end_at=start_at+duration_minutes*interval '1 minute'),
 foreign key(organization_id,location_id,employee_id) references public.employees(organization_id,location_id,id),
 foreign key(organization_id,location_id,service_id) references public.services(organization_id,location_id,id),
 foreign key(organization_id,customer_id) references public.customers(organization_id,id),
 unique(organization_id,id),
 -- Half-open ranges allow a booking to start exactly when the previous one ends.
 constraint appointments_no_overlap exclude using gist(employee_id with =,tstzrange(start_at,end_at,'[)') with &&) where(status='confirmed')
);
create index appointments_calendar_idx on public.appointments(organization_id,location_id,start_at);
-- Preserve the agreed list price without exposing financial fields to employee readers.
create table private.appointment_prices (
 appointment_id uuid primary key references public.appointments(id),
 list_price_kurus integer not null check(list_price_kurus between 0 and 10000000)
);
alter table public.appointments enable row level security;
alter table private.appointment_prices enable row level security;
revoke all on public.appointments,private.appointment_prices from public,anon,authenticated;
grant select on public.appointments to authenticated;
create policy appointments_read on public.appointments for select to authenticated
 using(private.can_manage_employee_time(organization_id,employee_id));
-- Owner may also read historical bookings for inactive employees or locations.
create policy appointments_owner_read on public.appointments for select to authenticated
 using(private.organization_role(organization_id)='owner');

-- Merge touching schedule fragments before checking a complete appointment span.
create function private.booking_fits_work(p_org uuid,p_loc uuid,p_emp uuid,p_start timestamptz,p_end timestamptz)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(range_agg(tstzrange(w.start_at,w.end_at,'[)')),'{}'::tstzmultirange) @> tstzrange(p_start,p_end,'[)')
 from public.get_working_intervals(p_org,p_loc,p_emp,(p_start at time zone 'Europe/Istanbul')::date) w
$$;
revoke all on function private.booking_fits_work(uuid,uuid,uuid,timestamptz,timestamptz) from public,anon,authenticated;

create function public.save_appointment(p_id uuid,p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_customer_id uuid,p_service_id uuid,p_date date,p_start_minute integer,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.appointments%rowtype; svc public.services%rowtype; customer public.customers%rowtype;
 starts timestamptz; ends timestamptz; duration integer;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_id is null or p_location_id is null or p_employee_id is null or p_customer_id is null or p_service_id is null
 or p_date is null or p_date not between date '2000-01-01' and date '2100-12-31'
 or p_start_minute is null or p_start_minute not between 0 and 1439 or p_version is null or p_version not between 0 and 1000000000 then
  raise exception 'invalid_input' using errcode='22023'; end if;
 -- All availability-changing commands take branch, then employee locks in this order.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hours:'||p_location_id::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('availability:'||p_employee_id::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('appointment:'||p_id::text,0));
 select * into old from public.appointments where id=p_id for update;
 starts:=(p_date::timestamp+make_interval(mins=>p_start_minute)) at time zone 'Europe/Istanbul';
 if found then
  if old.organization_id<>p_organization_id then raise exception 'unavailable' using errcode='42501'; end if;
  if old.location_id<>p_location_id or old.employee_id<>p_employee_id or old.customer_id<>p_customer_id or old.service_id<>p_service_id then
   raise exception 'scope_immutable' using errcode='22023'; end if;
  if old.status<>'confirmed' then raise exception 'already_cancelled' using errcode='22023'; end if;
  if old.version=p_version+1 and old.start_at=starts then return p_id; end if;
  if old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
  if old.start_at<=now() then raise exception 'past_appointment' using errcode='22023'; end if;
 elsif p_version<>0 then raise exception 'revision_conflict' using errcode='40001';
 end if;
 if starts<=now() then raise exception 'past_appointment' using errcode='22023'; end if;
 perform 1 from public.locations where id=p_location_id and organization_id=p_organization_id and active for share;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 perform 1 from public.employees where id=p_employee_id and organization_id=p_organization_id and location_id=p_location_id and active for share;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 select * into svc from public.services where id=p_service_id and organization_id=p_organization_id and location_id=p_location_id and active for share;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 select * into customer from public.customers where id=p_customer_id and organization_id=p_organization_id and active for share;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 perform 1 from public.employee_services where organization_id=p_organization_id and location_id=p_location_id and employee_id=p_employee_id and service_id=p_service_id and active for share;
 if not found then raise exception 'service_not_assigned' using errcode='22023'; end if;
 duration:=coalesce(old.duration_minutes,svc.duration_minutes);
 ends:=starts+make_interval(mins=>duration);
 if p_start_minute+duration>1439 or not private.booking_fits_work(p_organization_id,p_location_id,p_employee_id,starts,ends) then
  raise exception 'outside_working_hours' using errcode='23P01'; end if;
 -- Exclusion constraint independently protects overlap, including concurrent inserts.
 if old.id is null then
  insert into public.appointments(id,organization_id,location_id,employee_id,customer_id,service_id,customer_name,service_name,duration_minutes,start_at,end_at,created_by)
   values(p_id,p_organization_id,p_location_id,p_employee_id,p_customer_id,p_service_id,customer.name,svc.name,duration,starts,ends,auth.uid());
  insert into private.appointment_prices values(p_id,svc.price_kurus);
 else
  update public.appointments set start_at=starts,end_at=ends,version=version+1,updated_at=now() where id=p_id;
 end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id)
 values(p_organization_id,auth.uid(),case when old.id is null then 'appointment.created' else 'appointment.rescheduled' end,p_id);
 return p_id;
end $$;

create function public.cancel_appointment(p_id uuid,p_organization_id uuid,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.appointments%rowtype;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_id is null or p_version is null or p_version not between 1 and 1000000000 then raise exception 'invalid_input' using errcode='22023'; end if;
 select * into old from public.appointments where id=p_id and organization_id=p_organization_id;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hours:'||old.location_id::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('availability:'||old.employee_id::text,0));
 select * into old from public.appointments where id=p_id for update;
 if old.status='cancelled' and old.version=p_version+1 then return p_id; end if;
 if old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
 if old.status<>'confirmed' then raise exception 'already_cancelled' using errcode='22023'; end if;
 update public.appointments set status='cancelled',version=version+1,updated_at=now() where id=p_id;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),'appointment.cancelled',p_id);
 return p_id;
end $$;

-- Suggestions are read-only snapshots, never a reservation. Save always rechecks.
create function public.get_available_slots(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_service_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare duration integer;
begin
 if not private.can_manage_employee_time(p_organization_id,p_employee_id) or not exists(select 1 from public.employees where id=p_employee_id and organization_id=p_organization_id and location_id=p_location_id) then
  raise exception 'access_denied' using errcode='42501'; end if;
 if p_date is null or p_date not between date '2000-01-01' and date '2100-12-31' then raise exception 'invalid_date' using errcode='22023'; end if;
 select s.duration_minutes into duration from public.services s join public.employee_services es on es.service_id=s.id and es.organization_id=s.organization_id and es.location_id=s.location_id
 where s.id=p_service_id and s.organization_id=p_organization_id and s.location_id=p_location_id and s.active and es.employee_id=p_employee_id and es.active;
 if duration is null then return; end if;
 return query
 select slot.starts,slot.starts+make_interval(mins=>duration)
 from generate_series(0,1439-duration,15) minute
 cross join lateral (select (p_date::timestamp+make_interval(mins=>minute)) at time zone 'Europe/Istanbul' as starts) slot
 where slot.starts>now() and private.booking_fits_work(p_organization_id,p_location_id,p_employee_id,slot.starts,slot.starts+make_interval(mins=>duration))
 and not exists(select 1 from public.appointments a where a.employee_id=p_employee_id and a.status='confirmed' and tstzrange(a.start_at,a.end_at,'[)') && tstzrange(slot.starts,slot.starts+make_interval(mins=>duration),'[)'))
 order by 1;
end $$;
revoke all on function public.save_appointment(uuid,uuid,uuid,uuid,uuid,uuid,date,integer,integer),public.cancel_appointment(uuid,uuid,integer),public.get_available_slots(uuid,uuid,uuid,uuid,date) from public,anon;
grant execute on function public.save_appointment(uuid,uuid,uuid,uuid,uuid,uuid,date,integer,integer),public.cancel_appointment(uuid,uuid,integer),public.get_available_slots(uuid,uuid,uuid,uuid,date) to authenticated;

-- Reject availability edits that strand a future or in-progress confirmed booking.
create function private.assert_bookings_fit(p_org uuid,p_location uuid,p_employee uuid) returns void
language plpgsql security definer set search_path='' as $$
declare booking record;
begin
 for booking in select * from public.appointments where organization_id=p_org and location_id=p_location and (p_employee is null or employee_id=p_employee) and status='confirmed' and end_at>now() loop
  if not private.booking_fits_work(p_org,p_location,booking.employee_id,booking.start_at,booking.end_at) then
   raise exception 'existing_appointment_conflict' using errcode='23P01'; end if;
 end loop;
end $$;
revoke all on function private.assert_bookings_fit(uuid,uuid,uuid) from public,anon,authenticated;

-- Keep the existing command semantics; hide the old entry point to prevent bypass.
alter function public.save_work_schedule(uuid,uuid,uuid,jsonb,integer) set schema private;
revoke all on function private.save_work_schedule(uuid,uuid,uuid,jsonb,integer) from public,anon,authenticated;
create function public.save_work_schedule(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_week jsonb,p_version integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hours:'||p_location_id::text,0));
 result:=private.save_work_schedule(p_organization_id,p_location_id,p_employee_id,p_week,p_version);
 perform private.assert_bookings_fit(p_organization_id,p_location_id,p_employee_id);
 return result;
end $$;
revoke all on function public.save_work_schedule(uuid,uuid,uuid,jsonb,integer) from public,anon;
grant execute on function public.save_work_schedule(uuid,uuid,uuid,jsonb,integer) to authenticated;

-- Keep the existing command semantics; hide the old entry point to prevent bypass.
alter function public.save_time_off(uuid,uuid,uuid,uuid,date,date,boolean,integer) set schema private;
revoke all on function private.save_time_off(uuid,uuid,uuid,uuid,date,date,boolean,integer) from public,anon,authenticated;
create function public.save_time_off(p_id uuid,p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_date_from date,p_date_through date,p_active boolean,p_version integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hours:'||p_location_id::text,0));
 result:=private.save_time_off(p_id,p_organization_id,p_location_id,p_employee_id,p_date_from,p_date_through,p_active,p_version);
 perform private.assert_bookings_fit(p_organization_id,p_location_id,p_employee_id);
 return result;
end $$;
revoke all on function public.save_time_off(uuid,uuid,uuid,uuid,date,date,boolean,integer) from public,anon;
grant execute on function public.save_time_off(uuid,uuid,uuid,uuid,date,date,boolean,integer) to authenticated;

-- Keep the existing command semantics; hide the old entry point to prevent bypass.
alter function public.save_time_block(uuid,uuid,uuid,uuid,date,integer,integer,text,boolean,integer) set schema private;
revoke all on function private.save_time_block(uuid,uuid,uuid,uuid,date,integer,integer,text,boolean,integer) from public,anon,authenticated;
create function public.save_time_block(p_id uuid,p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_on_date date,p_start_minute integer,p_end_minute integer,p_reason text,p_active boolean,p_version integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hours:'||p_location_id::text,0));
 result:=private.save_time_block(p_id,p_organization_id,p_location_id,p_employee_id,p_on_date,p_start_minute,p_end_minute,p_reason,p_active,p_version);
 perform private.assert_bookings_fit(p_organization_id,p_location_id,p_employee_id);
 return result;
end $$;
revoke all on function public.save_time_block(uuid,uuid,uuid,uuid,date,integer,integer,text,boolean,integer) from public,anon;
grant execute on function public.save_time_block(uuid,uuid,uuid,uuid,date,integer,integer,text,boolean,integer) to authenticated;
commit;
