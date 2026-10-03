begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create type public.business_role as enum ('owner', 'manager', 'employee');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  currency text not null default 'TRY' check (currency = 'TRY'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  timezone text not null default 'Europe/Istanbul' check (timezone = 'Europe/Istanbul'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);
create table public.business_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  user_id uuid not null references auth.users(id),
  role public.business_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  unique (organization_id, id)
);
create index business_members_user_idx on public.business_members(user_id, organization_id) where active;
create table public.member_location_access (
  organization_id uuid not null,
  member_id uuid not null,
  location_id uuid not null,
  primary key (member_id, location_id),
  foreign key (organization_id, member_id) references public.business_members(organization_id, id),
  foreign key (organization_id, location_id) references public.locations(organization_id, id)
);
create index member_location_location_idx on public.member_location_access(organization_id, location_id);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  actor_user_id uuid references auth.users(id),
  action text not null,
  target_id uuid not null,
  created_at timestamptz not null default now()
);
create index audit_logs_org_time_idx on public.audit_logs(organization_id, created_at desc);
-- Internal idempotency records have no Data API grants or client policies.
create table private.organization_requests (
  user_id uuid not null references auth.users(id),
  request_id uuid not null,
  organization_id uuid not null references public.organizations(id),
  business_name text not null,
  location_name text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

-- These helpers return only the caller's access, not arbitrary users' memberships.
-- Owner is the migration role; BYPASSRLS is confined to these small fixed functions.
create function private.organization_role(p_organization_id uuid)
returns public.business_role language sql stable security definer set search_path = '' as $$
  select m.role from public.business_members m
  join public.organizations o on o.id = m.organization_id and o.active
  where m.organization_id = p_organization_id and m.user_id = (select auth.uid()) and m.active
$$;
create function private.can_access_location(p_organization_id uuid, p_location_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    join public.organizations o on o.id = m.organization_id and o.active
    where m.organization_id = p_organization_id and m.user_id = (select auth.uid()) and m.active
      and (m.role = 'owner' or exists (
        select 1 from public.member_location_access a
        where a.organization_id = m.organization_id and a.member_id = m.id and a.location_id = p_location_id
      ))
  )
$$;
revoke all on function private.organization_role(uuid) from public, anon;
revoke all on function private.can_access_location(uuid, uuid) from public, anon;
grant execute on function private.organization_role(uuid), private.can_access_location(uuid, uuid) to authenticated;

alter table public.organizations enable row level security;
alter table public.locations enable row level security;
alter table public.business_members enable row level security;
alter table public.member_location_access enable row level security;
alter table public.audit_logs enable row level security;
alter table private.organization_requests enable row level security;

revoke all on public.organizations, public.locations, public.business_members,
  public.member_location_access, public.audit_logs, private.organization_requests from public, anon, authenticated;
grant select on public.organizations, public.locations, public.business_members,
  public.member_location_access, public.audit_logs to authenticated;

create policy organizations_read on public.organizations for select to authenticated
  using (private.organization_role(id) is not null);
create policy locations_read on public.locations for select to authenticated
  using (active and private.can_access_location(organization_id, id));
create policy members_read on public.business_members for select to authenticated
  using (private.organization_role(organization_id) is not null
    and (user_id = (select auth.uid()) or private.organization_role(organization_id) = 'owner'));
create policy location_access_read on public.member_location_access for select to authenticated
  using (private.organization_role(organization_id) = 'owner' or exists (
    select 1 from public.business_members m where m.id = member_id
      and m.organization_id = member_location_access.organization_id
      and m.user_id = (select auth.uid()) and m.active
  ));
create policy audit_read on public.audit_logs for select to authenticated
  using (private.organization_role(organization_id) = 'owner');

-- No direct INSERT/UPDATE/DELETE grants or policies in this phase.
-- Never accept a user_id, role or organization_id from the signup form.
create function public.create_organization(p_request_id uuid, p_business_name text, p_location_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_organization uuid;
  v_location uuid;
  v_member uuid;
  v_request private.organization_requests%rowtype;
  v_business text := btrim(p_business_name);
  v_branch text := btrim(p_location_name);
begin
  if v_user is null or not exists (
    select 1 from auth.users where id = v_user and email_confirmed_at is not null
  ) then raise exception 'verified_user_required' using errcode = '42501'; end if;
  if p_request_id is null or v_business is null or v_branch is null
    or char_length(v_business) not between 2 and 100
    or char_length(v_branch) not between 2 and 100
  then raise exception 'invalid_input' using errcode = '22023'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));
  select * into v_request from private.organization_requests where user_id = v_user and request_id = p_request_id;
  if found then
    if v_request.business_name <> v_business or v_request.location_name <> v_branch
      then raise exception 'idempotency_conflict' using errcode = '22023'; end if;
    if private.organization_role(v_request.organization_id) is null
      then raise exception 'access_revoked' using errcode = '42501'; end if;
    return v_request.organization_id;
  end if;
  if (select count(*) from private.organization_requests where user_id = v_user and created_at > now() - interval '1 day') >= 3
    then raise exception 'creation_rate_limit' using errcode = '54000'; end if;

  insert into public.organizations(name) values (v_business) returning id into v_organization;
  insert into public.locations(organization_id, name) values (v_organization, v_branch) returning id into v_location;
  insert into public.business_members(organization_id, user_id, role)
    values (v_organization, v_user, 'owner') returning id into v_member;
  insert into public.member_location_access values (v_organization, v_member, v_location);
  insert into public.audit_logs(organization_id, actor_user_id, action, target_id)
    values (v_organization, v_user, 'organization.created', v_organization);
  insert into private.organization_requests(user_id, request_id, organization_id, business_name, location_name)
    values (v_user, p_request_id, v_organization, v_business, v_branch);
  return v_organization;
end;
$$;
revoke all on function public.create_organization(uuid, text, text) from public, anon;
grant execute on function public.create_organization(uuid, text, text) to authenticated;

commit;
