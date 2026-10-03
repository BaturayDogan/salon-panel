begin;
-- One seven-day plan per branch or employee; ISO weekday 1=Monday.
create table public.work_schedules (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null,
 employee_id uuid,
 week jsonb not null,
 version integer not null default 1 check(version>0),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,location_id) references public.locations(organization_id,id),
 foreign key(organization_id,employee_id) references public.employees(organization_id,id),
 unique nulls not distinct (location_id,employee_id)
);
create table public.time_off (
 id uuid primary key,
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null,
 employee_id uuid,
 date_from date not null,
 date_through date not null,
 active boolean not null default true,
 version integer not null default 1 check(version>0),
 updated_at timestamptz not null default now(),
 check(date_from >= date '2000-01-01' and date_through <= date '2100-12-31' and date_through>=date_from and date_through-date_from<=365),
 foreign key(organization_id,location_id) references public.locations(organization_id,id),
 foreign key(organization_id,employee_id) references public.employees(organization_id,id)
);
create index time_off_scope_idx on public.time_off(organization_id,location_id,date_from,date_through) where active;
alter table public.work_schedules enable row level security;
alter table public.time_off enable row level security;
revoke all on public.work_schedules,public.time_off from public,anon,authenticated;
grant select on public.work_schedules,public.time_off to authenticated;
create policy schedules_read on public.work_schedules for select to authenticated using(private.can_access_location(organization_id,location_id));
create policy time_off_read on public.time_off for select to authenticated using(private.can_access_location(organization_id,location_id));

create function private.valid_work_week(p_week jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare d jsonb; slot jsonb; i integer; start_min integer; end_min integer; previous_end integer;
begin
 if p_week is null or jsonb_typeof(p_week) <> 'array' then return false; end if;
 if jsonb_array_length(p_week) <> 7 then return false; end if;
 for i in 0..6 loop
  d := p_week->i;
  if jsonb_typeof(d) <> 'object' or d->'day' is distinct from to_jsonb(i+1) or jsonb_typeof(d->'slots') is distinct from 'array' then return false; end if;
  if (select count(*) from jsonb_object_keys(d)) <> 2 or jsonb_array_length(d->'slots')>4 then return false; end if;
  previous_end := -1;
  for slot in select value from jsonb_array_elements(d->'slots') loop
   if jsonb_typeof(slot) <> 'array' then return false; end if;
   if jsonb_array_length(slot) <> 2 or jsonb_typeof(slot->0) <> 'number' or jsonb_typeof(slot->1) <> 'number' then return false; end if;
   if (slot->>0) !~ '^[0-9]{1,4}$' or (slot->>1) !~ '^[0-9]{1,4}$' then return false; end if;
   start_min := (slot->>0)::integer; end_min := (slot->>1)::integer;
   if start_min<0 or end_min>1439 or start_min>=end_min or start_min<previous_end then return false; end if;
   previous_end := end_min;
  end loop;
 end loop;
 return true;
end;
$$;
revoke all on function private.valid_work_week(jsonb) from public,anon,authenticated;
alter table public.work_schedules add constraint valid_work_week check(private.valid_work_week(week));

create function private.check_schedule_owner(p_org uuid,p_location uuid,p_employee uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if private.organization_role(p_org) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if not exists(select 1 from public.locations where id=p_location and organization_id=p_org and active) then raise exception 'location_unavailable' using errcode='42501'; end if;
 if p_employee is not null and not exists(select 1 from public.employees where id=p_employee and organization_id=p_org and location_id=p_location and active) then raise exception 'employee_unavailable' using errcode='42501'; end if;
end;
$$;
revoke all on function private.check_schedule_owner(uuid,uuid,uuid) from public,anon,authenticated;

create function public.save_work_schedule(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_week jsonb,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.work_schedules%rowtype; result_id uuid;
begin
 perform private.check_schedule_owner(p_organization_id,p_location_id,p_employee_id);
 if not private.valid_work_week(p_week) or p_version is null or p_version<0 or p_version>1000000000 then raise exception 'invalid_week' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hours:'||p_location_id::text,0));
 select * into old from public.work_schedules where location_id=p_location_id and employee_id is not distinct from p_employee_id for update;
 if found then
  if old.version=p_version+1 and old.week=p_week then return old.id; end if;
  if old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
  update public.work_schedules set week=p_week,version=version+1,updated_at=now() where id=old.id returning id into result_id;
 else
  if p_version<>0 then raise exception 'revision_conflict' using errcode='40001'; end if;
  insert into public.work_schedules(organization_id,location_id,employee_id,week) values(p_organization_id,p_location_id,p_employee_id,p_week) returning id into result_id;
 end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),'schedule.saved',result_id);
 return result_id;
end;
$$;
create function public.save_time_off(p_id uuid,p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_date_from date,p_date_through date,p_active boolean,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.time_off%rowtype;
begin
 perform private.check_schedule_owner(p_organization_id,p_location_id,p_employee_id);
 if p_id is null or p_active is null or p_version is null or p_version<0 or p_version>1000000000
 or p_date_from is null or p_date_through is null or p_date_from<date '2000-01-01' or p_date_through>date '2100-12-31'
 or p_date_through<p_date_from or p_date_through-p_date_from>365 then raise exception 'invalid_dates' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('time-off:'||p_id::text,0));
 select * into old from public.time_off where id=p_id for update;
 if found then
  if old.organization_id<>p_organization_id or old.location_id<>p_location_id or old.employee_id is distinct from p_employee_id then raise exception 'item_unavailable' using errcode='42501'; end if;
  if old.version=p_version+1 and old.date_from=p_date_from and old.date_through=p_date_through and old.active=p_active then return p_id; end if;
  if old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
  update public.time_off set date_from=p_date_from,date_through=p_date_through,active=p_active,version=version+1,updated_at=now() where id=p_id;
 else
  if p_version<>0 then raise exception 'revision_conflict' using errcode='40001'; end if;
  insert into public.time_off(id,organization_id,location_id,employee_id,date_from,date_through,active) values(p_id,p_organization_id,p_location_id,p_employee_id,p_date_from,p_date_through,p_active);
 end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),'time_off.saved',p_id);
 return p_id;
end;
$$;
-- Read-only foundation for later booking: NOT a free-slot or conflict check.
-- Both schedules must exist; branch closure or employee leave removes the whole day.
create function public.get_working_intervals(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz)
language plpgsql stable security invoker set search_path='' as $$
declare branch_week jsonb; employee_week jsonb; weekday integer;
begin
 if not private.can_access_location(p_organization_id,p_location_id) then raise exception 'access_denied' using errcode='42501'; end if;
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
revoke all on function public.save_work_schedule(uuid,uuid,uuid,jsonb,integer),public.save_time_off(uuid,uuid,uuid,uuid,date,date,boolean,integer),public.get_working_intervals(uuid,uuid,uuid,date) from public,anon;
grant execute on function public.save_work_schedule(uuid,uuid,uuid,jsonb,integer),public.save_time_off(uuid,uuid,uuid,uuid,date,date,boolean,integer),public.get_working_intervals(uuid,uuid,uuid,date) to authenticated;
commit;
