begin;
-- Shared schedule calculation. Only checked wrappers can call this private core.
create function private.booking_working_intervals(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz)
language plpgsql stable security invoker set search_path='' as $$
declare branch_week jsonb; employee_week jsonb; weekday integer;
begin
 if p_date is null or p_date<date '2000-01-01' or p_date>date '2100-12-31' then raise exception 'invalid_date' using errcode='22023'; end if;
 if not exists(select 1 from public.locations where id=p_location_id and organization_id=p_organization_id and active)
 or not exists(select 1 from public.employees where id=p_employee_id and organization_id=p_organization_id and location_id=p_location_id and active) then return; end if;
 if exists(select 1 from public.time_off where organization_id=p_organization_id and location_id=p_location_id and active
   and (employee_id is null or employee_id=p_employee_id) and p_date between date_from and date_through) then return; end if;
 select week into branch_week from public.work_schedules where organization_id=p_organization_id and location_id=p_location_id and employee_id is null;
 select week into employee_week from public.work_schedules where organization_id=p_organization_id and location_id=p_location_id and employee_id=p_employee_id;
 if branch_week is null or employee_week is null then return; end if;
 weekday := extract(isodow from p_date)::integer-1;
 return query
 select (p_date::timestamp + make_interval(mins=>greatest((b.value->>0)::integer,(e.value->>0)::integer))) at time zone 'Europe/Istanbul',
        (p_date::timestamp + make_interval(mins=>least((b.value->>1)::integer,(e.value->>1)::integer))) at time zone 'Europe/Istanbul'
 from jsonb_array_elements(branch_week->weekday->'slots') b
 cross join jsonb_array_elements(employee_week->weekday->'slots') e
 where greatest((b.value->>0)::integer,(e.value->>0)::integer)<least((b.value->>1)::integer,(e.value->>1)::integer)
 order by 1;
end;
$$;
revoke all on function private.booking_working_intervals(uuid,uuid,uuid,date) from public,anon,authenticated;
create or replace function private.get_working_intervals(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.can_access_location(p_organization_id,p_location_id) then raise exception 'access_denied' using errcode='42501'; end if;
 return query select * from private.booking_working_intervals(p_organization_id,p_location_id,p_employee_id,p_date);
end $$;
create table public.booking_pages (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null unique,
 enabled boolean not null default false,
 version integer not null default 1,
 foreign key(organization_id,location_id) references public.locations(organization_id,id)
);
create table public.booking_requests (
 id uuid primary key,
 page_id uuid not null references public.booking_pages(id),
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null,
 employee_id uuid not null,
 service_id uuid not null,
 customer_name text not null check(char_length(customer_name) between 2 and 100),
 phone text not null check(phone ~ '^\+[1-9][0-9]{7,14}$'),
 service_name text not null,
 price_kurus integer not null,
 duration_minutes integer not null,
 start_at timestamptz not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 appointment_id uuid references public.appointments(id),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 foreign key(organization_id,location_id,employee_id) references public.employees(organization_id,location_id,id),
 foreign key(organization_id,location_id,service_id) references public.services(organization_id,location_id,id)
);
create index booking_requests_owner on public.booking_requests(organization_id,created_at desc);
create index booking_requests_limits on public.booking_requests(page_id,created_at,phone);
alter table public.booking_pages enable row level security;
alter table public.booking_requests enable row level security;
revoke all on public.booking_pages,public.booking_requests from public,anon,authenticated;
grant select on public.booking_pages,public.booking_requests to authenticated;
create policy booking_pages_owner on public.booking_pages for select to authenticated using(private.organization_role(organization_id)='owner');
create policy booking_requests_owner on public.booking_requests for select to authenticated using(private.organization_role(organization_id)='owner');

create function public.save_booking_page(p_organization_id uuid,p_location_id uuid,p_enabled boolean,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.booking_pages; result uuid;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_enabled is null or p_version is null or p_version<0 then raise exception 'invalid_input' using errcode='22023'; end if;
 perform 1 from public.locations where id=p_location_id and organization_id=p_organization_id and (active or not p_enabled) for share;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended('booking-page:'||p_location_id::text,0));
 select * into old from public.booking_pages where location_id=p_location_id for update;
 if found then
  if old.version=p_version+1 and old.enabled=p_enabled then return old.id; end if;
  if old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
  update public.booking_pages set enabled=p_enabled,version=version+1 where id=old.id returning id into result;
 else
  if p_version<>0 then raise exception 'revision_conflict' using errcode='40001'; end if;
  insert into public.booking_pages(organization_id,location_id,enabled) values(p_organization_id,p_location_id,p_enabled) returning id into result;
 end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),'booking_page.updated',result);
 return result;
end $$;

-- Public projection deliberately excludes member IDs, contacts, customer records and schedules.
create function public.booking_catalog(p_page_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('name',o.name,'location',l.name,'services',coalesce((
  select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'duration',s.duration_minutes,'price',s.price_kurus,'employees',(
   select jsonb_agg(jsonb_build_object('id',e.id,'name',e.name) order by e.name,e.id)
   from public.employees e join public.employee_services es on es.employee_id=e.id and es.organization_id=e.organization_id and es.location_id=e.location_id
   where e.organization_id=p.organization_id and e.location_id=p.location_id and e.active and es.active and es.service_id=s.id
  )) order by s.name,s.id)
  from public.services s where s.organization_id=p.organization_id and s.location_id=p.location_id and s.active
  and exists(select 1 from public.employee_services es join public.employees e on e.id=es.employee_id and e.organization_id=es.organization_id and e.location_id=es.location_id
   where es.service_id=s.id and es.organization_id=s.organization_id and es.location_id=s.location_id and es.active and e.active)
 ),'[]'::jsonb))
 from public.booking_pages p join public.organizations o on o.id=p.organization_id join public.locations l on l.id=p.location_id and l.organization_id=p.organization_id
 where p.id=p_page_id and p.enabled and o.active and l.active
$$;

create function public.booking_slots(p_page_id uuid,p_employee_id uuid,p_service_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare p public.booking_pages; duration integer; work tstzmultirange; blocked tstzmultirange;
begin
 if p_date is null or p_date<(now() at time zone 'Europe/Istanbul')::date or p_date>(now() at time zone 'Europe/Istanbul')::date+30 then return; end if;
 select bp.* into p from public.booking_pages bp join public.organizations o on o.id=bp.organization_id join public.locations l on l.id=bp.location_id and l.organization_id=bp.organization_id
 where bp.id=p_page_id and bp.enabled and o.active and l.active;
 if not found then return; end if;
 select s.duration_minutes into duration from public.services s
 join public.employee_services es on es.service_id=s.id and es.organization_id=s.organization_id and es.location_id=s.location_id
 join public.employees e on e.id=es.employee_id and e.organization_id=es.organization_id and e.location_id=es.location_id
 where s.id=p_service_id and s.organization_id=p.organization_id and s.location_id=p.location_id and s.active and es.active and e.active and e.id=p_employee_id;
 if duration is null then return; end if;
 select range_agg(tstzrange(w.start_at,w.end_at,'[)')) into work from private.booking_working_intervals(p.organization_id,p.location_id,p_employee_id,p_date) w;
 select range_agg(tstzrange((b.on_date::timestamp+make_interval(mins=>b.start_minute)) at time zone 'Europe/Istanbul',
  (b.on_date::timestamp+make_interval(mins=>b.end_minute)) at time zone 'Europe/Istanbul','[)')) into blocked
 from public.time_blocks b where b.organization_id=p.organization_id and b.location_id=p.location_id and b.employee_id=p_employee_id and b.on_date=p_date and b.active;
 work:=coalesce(work,'{}'::tstzmultirange)-coalesce(blocked,'{}'::tstzmultirange);
 return query select slot.starts,slot.starts+make_interval(mins=>duration)
 from generate_series(0,1439-duration,15) minute
 cross join lateral(select (p_date::timestamp+make_interval(mins=>minute)) at time zone 'Europe/Istanbul' starts) slot
 where slot.starts>now()+interval '30 minutes' and work @> tstzrange(slot.starts,slot.starts+make_interval(mins=>duration),'[)')
 and not exists(select 1 from public.appointments a where a.employee_id=p_employee_id and a.status in ('confirmed','completed')
  and tstzrange(a.start_at,a.end_at,'[)') && tstzrange(slot.starts,slot.starts+make_interval(mins=>duration),'[)')) order by 1;
end $$;

create function public.submit_booking_request(p_id uuid,p_page_id uuid,p_employee_id uuid,p_service_id uuid,p_date date,p_minute integer,p_name text,p_phone text,p_price integer,p_duration integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare p public.booking_pages; old public.booking_requests; svc public.services; starts timestamptz;
begin
 if p_id is null or p_page_id is null or p_employee_id is null or p_service_id is null or p_date is null or p_minute is null or p_minute not between 0 and 1439 or p_minute%15<>0
 or p_name is null or char_length(btrim(p_name)) not between 2 and 100 or p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' or p_price is null or p_duration is null then raise exception 'invalid_input' using errcode='22023'; end if;
 -- Serialize the per-page limits, publication state and exact retries. No appointment is reserved.
 select * into p from public.booking_pages where id=p_page_id for update;
 if not found or not p.enabled or not exists(select 1 from public.organizations where id=p.organization_id and active)
 or not exists(select 1 from public.locations where id=p.location_id and organization_id=p.organization_id and active) then raise exception 'unavailable' using errcode='42501'; end if;
 starts:=(p_date::timestamp+make_interval(mins=>p_minute)) at time zone 'Europe/Istanbul';
 select * into old from public.booking_requests where id=p_id;
 if found then
  if old.page_id=p_page_id and old.employee_id=p_employee_id and old.service_id=p_service_id and old.start_at=starts and old.customer_name=btrim(p_name)
   and old.phone=p_phone and old.price_kurus=p_price and old.duration_minutes=p_duration then return p_id; end if;
  raise exception 'request_conflict' using errcode='40001';
 end if;
 if (select count(*) from public.booking_requests where page_id=p_page_id and created_at>now()-interval '1 day')>=100
 or (select count(*) from public.booking_requests where page_id=p_page_id and phone=p_phone and created_at>now()-interval '1 day')>=3 then raise exception 'request_limit' using errcode='P0001'; end if;
 select * into svc from public.services where id=p_service_id and organization_id=p.organization_id and location_id=p.location_id and active for share;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 if svc.price_kurus<>p_price or svc.duration_minutes<>p_duration then raise exception 'catalog_changed' using errcode='40001'; end if;
 if not exists(select 1 from public.booking_slots(p_page_id,p_employee_id,p_service_id,p_date) slot where slot.start_at=starts) then raise exception 'slot_unavailable' using errcode='23P01'; end if;
 insert into public.booking_requests(id,page_id,organization_id,location_id,employee_id,service_id,customer_name,phone,service_name,price_kurus,duration_minutes,start_at)
 values(p_id,p_page_id,p.organization_id,p.location_id,p_employee_id,p_service_id,btrim(p_name),p_phone,svc.name,svc.price_kurus,svc.duration_minutes,starts);
 return p_id;
end $$;

alter table public.appointments drop constraint appointments_source_check;
alter table public.appointments add constraint appointments_source_check check(source in ('manual','online'));
create function public.review_booking_request(p_id uuid,p_organization_id uuid,p_approve boolean,p_contact_confirmed boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.booking_requests; customer public.customers; svc public.services; result uuid; d date; minute integer;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_approve is null or (p_approve and p_contact_confirmed is distinct from true) then raise exception 'contact_required' using errcode='22023'; end if;
 select * into r from public.booking_requests where id=p_id and organization_id=p_organization_id;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended('hours:'||r.location_id::text,0));
 perform pg_advisory_xact_lock(hashtextextended('availability:'||r.employee_id::text,0));
 select * into r from public.booking_requests where id=p_id and organization_id=p_organization_id for update;
 if (p_approve and r.status='approved') or (not p_approve and r.status='rejected') then return p_id; end if;
 if r.status<>'pending' then raise exception 'already_reviewed' using errcode='40001'; end if;
 if p_approve then
  if r.start_at<=now() or r.created_at<=now()-interval '1 day' then raise exception 'request_expired' using errcode='22023'; end if;
  select * into svc from public.services where id=r.service_id and organization_id=p_organization_id for share;
  if svc.price_kurus<>r.price_kurus or svc.duration_minutes<>r.duration_minutes or svc.name<>r.service_name then raise exception 'catalog_changed' using errcode='40001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('booking-customer:'||p_organization_id::text||':'||r.phone,0));
  select * into customer from public.customers where organization_id=p_organization_id and phone=r.phone for update;
  if found then
   if not customer.active then raise exception 'inactive_customer' using errcode='22023'; end if;
   -- Never overwrite the CRM identity with an unverified public name.
  else
   customer.id:=gen_random_uuid();
   perform public.save_customer(customer.id,p_organization_id,r.customer_name,r.phone,true,0);
  end if;
  result:=gen_random_uuid();d:=(r.start_at at time zone 'Europe/Istanbul')::date;
  minute:=extract(hour from r.start_at at time zone 'Europe/Istanbul')::integer*60+extract(minute from r.start_at at time zone 'Europe/Istanbul')::integer;
  perform public.save_appointment(result,p_organization_id,r.location_id,r.employee_id,customer.id,r.service_id,d,minute,0);
  update public.appointments set source='online' where id=result;
 end if;
 update public.booking_requests set status=case when p_approve then 'approved' else 'rejected' end,appointment_id=result,reviewed_at=now() where id=p_id;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),case when p_approve then 'booking_request.approved' else 'booking_request.rejected' end,p_id);
 return p_id;
end $$;
revoke all on function public.save_booking_page(uuid,uuid,boolean,integer),public.review_booking_request(uuid,uuid,boolean,boolean) from public,anon;
grant execute on function public.save_booking_page(uuid,uuid,boolean,integer),public.review_booking_request(uuid,uuid,boolean,boolean) to authenticated;
revoke all on function public.booking_catalog(uuid),public.booking_slots(uuid,uuid,uuid,date),public.submit_booking_request(uuid,uuid,uuid,uuid,date,integer,text,text,integer,integer) from public;
grant execute on function public.booking_catalog(uuid),public.booking_slots(uuid,uuid,uuid,date),public.submit_booking_request(uuid,uuid,uuid,uuid,date,integer,text,text,integer,integer) to anon,authenticated;
commit;
