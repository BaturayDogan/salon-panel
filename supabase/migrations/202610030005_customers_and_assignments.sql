begin;
-- Customers belong to a business, not a branch. Directory access is owner-only.
create table public.customers (
 id uuid primary key,
 organization_id uuid not null references public.organizations(id),
 name text not null check (char_length(btrim(name)) between 2 and 100),
 phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
 active boolean not null default true,
 version integer not null default 1 check (version > 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(organization_id,id),
 unique(organization_id,phone)
);
alter table public.customers enable row level security;
revoke all on public.customers from public,anon,authenticated;
grant select on public.customers to authenticated;
create policy customers_read on public.customers for select to authenticated
 using (private.organization_role(organization_id) = 'owner');

create function public.save_customer(p_id uuid,p_organization_id uuid,p_name text,p_phone text,p_active boolean,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_old public.customers%rowtype; v_name text := btrim(p_name); v_action text;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then
  raise exception 'owner_required' using errcode='42501'; end if;
 if p_id is null or v_name is null or char_length(v_name) not between 2 and 100
 or p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' or p_active is null or p_version is null or p_version < 0 then
  raise exception 'invalid_input' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer:' || p_id::text,0));
 select * into v_old from public.customers where id=p_id for update;
 if found then
  if v_old.organization_id <> p_organization_id then raise exception 'unavailable' using errcode='42501'; end if;
  if v_old.version=p_version+1 and v_old.name=v_name and v_old.phone=p_phone and v_old.active=p_active then return p_id; end if;
  if v_old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
  update public.customers set name=v_name,phone=p_phone,active=p_active,version=version+1,updated_at=now() where id=p_id;
  v_action:='customer.updated';
 else
  if p_version<>0 then raise exception 'revision_conflict' using errcode='40001'; end if;
  insert into public.customers(id,organization_id,name,phone,active) values(p_id,p_organization_id,v_name,p_phone,p_active);
  v_action:='customer.created';
 end if;
 -- Audit contains identifiers only; never customer names or phone numbers.
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),v_action,p_id);
 return p_id;
end $$;
revoke all on function public.save_customer(uuid,uuid,text,text,boolean,integer) from public,anon;
grant execute on function public.save_customer(uuid,uuid,text,text,boolean,integer) to authenticated;

-- Composite references also enforce same-business AND same-branch matching.
alter table public.employees add constraint employees_branch_identity unique(organization_id,location_id,id);
alter table public.services add constraint services_branch_identity unique(organization_id,location_id,id);
create table public.employee_services (
 id uuid primary key,
 organization_id uuid not null,
 location_id uuid not null,
 employee_id uuid not null,
 service_id uuid not null,
 active boolean not null default true,
 version integer not null default 1 check(version>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,location_id,employee_id) references public.employees(organization_id,location_id,id),
 foreign key(organization_id,location_id,service_id) references public.services(organization_id,location_id,id),
 unique(organization_id,employee_id,service_id),
 unique(organization_id,id)
);
create index employee_services_location_idx on public.employee_services(organization_id,location_id);
alter table public.employee_services enable row level security;
revoke all on public.employee_services from public,anon,authenticated;
grant select on public.employee_services to authenticated;
create policy employee_services_read on public.employee_services for select to authenticated
 using(private.can_access_location(organization_id,location_id));
create function public.save_employee_service(p_id uuid,p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_service_id uuid,p_active boolean,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_old public.employee_services%rowtype; v_action text;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_id is null or p_location_id is null or p_employee_id is null or p_service_id is null or p_active is null or p_version is null or p_version<0 then
  raise exception 'invalid_input' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('employee-service:' || p_id::text,0));
 select * into v_old from public.employee_services where id=p_id for update;
 if found then
  if v_old.organization_id<>p_organization_id then raise exception 'unavailable' using errcode='42501'; end if;
  if v_old.location_id<>p_location_id or v_old.employee_id<>p_employee_id or v_old.service_id<>p_service_id then
   raise exception 'scope_immutable' using errcode='22023'; end if;
 end if;
 -- Cancelling an existing assignment remains possible after a catalog item is disabled.
 if p_active or v_old.id is null then
  perform 1 from public.locations where id=p_location_id and organization_id=p_organization_id and active for share;
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
  perform 1 from public.employees where id=p_employee_id and organization_id=p_organization_id and location_id=p_location_id and active for share;
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
  perform 1 from public.services where id=p_service_id and organization_id=p_organization_id and location_id=p_location_id and active for share;
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
 end if;
 if v_old.id is not null then
  if v_old.version=p_version+1 and v_old.active=p_active then return p_id; end if;
  if v_old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
  update public.employee_services set active=p_active,version=version+1,updated_at=now() where id=p_id;
  v_action:='employee_service.updated';
 else
  if p_version<>0 then raise exception 'revision_conflict' using errcode='40001'; end if;
  insert into public.employee_services(id,organization_id,location_id,employee_id,service_id,active)
   values(p_id,p_organization_id,p_location_id,p_employee_id,p_service_id,p_active);
  v_action:='employee_service.created';
 end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),v_action,p_id);
 return p_id;
end $$;
revoke all on function public.save_employee_service(uuid,uuid,uuid,uuid,uuid,boolean,integer) from public,anon;
grant execute on function public.save_employee_service(uuid,uuid,uuid,uuid,uuid,boolean,integer) to authenticated;
commit;
