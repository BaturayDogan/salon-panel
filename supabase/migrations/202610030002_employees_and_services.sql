begin;
create table public.employees (
 id uuid primary key,
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null,
 name text not null check (char_length(btrim(name)) between 2 and 100),
 active boolean not null default true,
 version integer not null default 1 check (version > 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key (organization_id, location_id) references public.locations(organization_id,id),
 unique(organization_id,id)
);
create table public.services (
 id uuid primary key,
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null,
 name text not null check (char_length(btrim(name)) between 2 and 100),
 duration_minutes integer not null check (duration_minutes between 5 and 480),
 price_kurus integer not null check (price_kurus between 0 and 10000000),
 active boolean not null default true,
 version integer not null default 1 check (version > 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key (organization_id, location_id) references public.locations(organization_id,id),
 unique(organization_id,id)
);
create index employees_location_idx on public.employees(organization_id,location_id);
create index services_location_idx on public.services(organization_id,location_id);
alter table public.employees enable row level security;
alter table public.services enable row level security;
revoke all on public.employees, public.services from public, anon, authenticated;
grant select on public.employees, public.services to authenticated;
create policy employees_read on public.employees for select to authenticated
 using (private.can_access_location(organization_id,location_id));
create policy services_read on public.services for select to authenticated
 using (private.can_access_location(organization_id,location_id));

-- A single narrow command for two explicitly allowlisted catalog types.
-- No direct client writes; owner check, revision check, and audit commit together.
create function public.save_catalog_item(
 p_kind text, p_id uuid, p_organization_id uuid, p_location_id uuid,
 p_name text, p_active boolean, p_version integer,
 p_duration_minutes integer default null, p_price_kurus integer default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
 v_old record;
 v_table text;
 v_name text := btrim(p_name);
 v_action text;
begin
 if p_kind is null or p_kind not in ('employees','services') then
   raise exception 'invalid_input' using errcode='22023';
 end if;
 if private.organization_role(p_organization_id) is distinct from 'owner' then
   raise exception 'owner_required' using errcode='42501';
 end if;
 if p_id is null or p_location_id is null or p_active is null or p_version is null
   or p_version < 0 or v_name is null or char_length(v_name) not between 2 and 100 then
   raise exception 'invalid_input' using errcode='22023';
 end if;
 if p_kind='services' and (p_duration_minutes is null or p_duration_minutes not between 5 and 480
   or p_price_kurus is null or p_price_kurus not between 0 and 10000000) then
   raise exception 'invalid_input' using errcode='22023';
 end if;
 if p_kind='employees' and (p_duration_minutes is not null or p_price_kurus is not null) then
   raise exception 'invalid_input' using errcode='22023';
 end if;
 -- Serializes duplicate creation requests and concurrent revisions of this item.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_kind || p_id::text, 0));
 if not exists(select 1 from public.locations where id=p_location_id and organization_id=p_organization_id and active) then
   raise exception 'location_unavailable' using errcode='42501';
 end if;
 v_table := p_kind;
 execute format('select * from public.%I where id=$1 for update',v_table) into v_old using p_id;
 if v_old.id is not null then
   if v_old.organization_id <> p_organization_id then
     raise exception 'item_unavailable' using errcode='42501';
   end if;
   -- Branch transfer is deliberately excluded; appointment references will be branch-bound.
   if v_old.location_id <> p_location_id then
     raise exception 'location_immutable' using errcode='22023';
   end if;
   -- Exact retries of the previous command are harmless and do not duplicate audit entries.
   if v_old.version = p_version + 1 and v_old.name = v_name and v_old.active = p_active then
     if p_kind='employees' then return p_id; end if;
     if v_old.duration_minutes=p_duration_minutes and v_old.price_kurus=p_price_kurus then return p_id; end if;
   end if;
   if v_old.version <> p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
   execute format('update public.%I set name=$2, active=$3, version=version+1, updated_at=now() where id=$1',v_table)
     using p_id,v_name,p_active;
   if p_kind='services' then
     update public.services set duration_minutes=p_duration_minutes,price_kurus=p_price_kurus where id=p_id;
   end if;
   v_action := p_kind || '.updated';
 else
   if p_version <> 0 then raise exception 'revision_conflict' using errcode='40001'; end if;
   if p_kind='employees' then
     insert into public.employees(id,organization_id,location_id,name,active) values(p_id,p_organization_id,p_location_id,v_name,p_active);
   else
     insert into public.services(id,organization_id,location_id,name,active,duration_minutes,price_kurus)
       values(p_id,p_organization_id,p_location_id,v_name,p_active,p_duration_minutes,p_price_kurus);
   end if;
   v_action := p_kind || '.created';
 end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),v_action,p_id);
 return p_id;
end;
$$;
revoke all on function public.save_catalog_item(text,uuid,uuid,uuid,text,boolean,integer,integer,integer) from public,anon;
grant execute on function public.save_catalog_item(text,uuid,uuid,uuid,text,boolean,integer,integer,integer) to authenticated;
commit;
