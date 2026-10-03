begin;
create table public.employee_account_links (
 organization_id uuid not null references public.organizations(id),
 employee_id uuid primary key,
 member_id uuid not null unique,
 foreign key(organization_id,employee_id) references public.employees(organization_id,id),
 foreign key(organization_id,member_id) references public.business_members(organization_id,id)
);
alter table public.employee_account_links enable row level security;
revoke all on public.employee_account_links from public,anon,authenticated;
grant select on public.employee_account_links to authenticated;
create policy employee_links_read on public.employee_account_links for select to authenticated
 using(private.organization_role(organization_id)='owner' or exists(select 1 from public.business_members m where m.id=member_id and m.user_id=auth.uid() and m.active));
create table private.employee_link_codes (
 token_hash bytea primary key,
 organization_id uuid not null references public.organizations(id),
 employee_id uuid not null references public.employees(id),
 expires_at timestamptz not null,
 issued_by uuid not null references auth.users(id),
 used_by uuid references auth.users(id),
 used_at timestamptz
);
alter table private.employee_link_codes enable row level security;
revoke all on private.employee_link_codes from public,anon,authenticated;

create function private.can_manage_employee_time(p_org uuid,p_employee uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.employees e
 join public.locations l on l.id=e.location_id and l.organization_id=e.organization_id and l.active
 where e.id=p_employee and e.organization_id=p_org and e.active and
 (private.organization_role(p_org)='owner' or
  (private.can_access_location(p_org,e.location_id) and exists(select 1 from public.employee_account_links a
   join public.business_members m on m.id=a.member_id and m.organization_id=a.organization_id and m.active
   where a.employee_id=e.id and a.organization_id=p_org and m.user_id=auth.uid()))))
$$;
revoke all on function private.can_manage_employee_time(uuid,uuid) from public,anon;
grant execute on function private.can_manage_employee_time(uuid,uuid) to authenticated;

create function public.issue_employee_link_code(p_organization_id uuid,p_employee_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare token text; loc uuid;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 select location_id into loc from public.employees where id=p_employee_id and organization_id=p_organization_id and active;
 perform private.check_schedule_owner(p_organization_id,loc,p_employee_id);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('employee-link:'||p_employee_id::text,0));
 if exists(select 1 from public.employee_account_links where employee_id=p_employee_id) then raise exception 'already_linked' using errcode='22023'; end if;
 update private.employee_link_codes set expires_at=now() where employee_id=p_employee_id and used_by is null;
 token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into private.employee_link_codes values(sha256(convert_to(token,'UTF8')),p_organization_id,p_employee_id,now()+interval '30 minutes',auth.uid(),null,null);
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),'employee.link_code_created',p_employee_id);
 return token;
end;
$$;
create function public.accept_employee_link_code(p_token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare invitation private.employee_link_codes%rowtype; actor uuid:=auth.uid(); member uuid; loc uuid;
begin
 if actor is null or not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null) then raise exception 'verified_user_required' using errcode='42501'; end if;
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'invalid_code' using errcode='22023'; end if;
 -- Serialize each employee's issue/claim paths in the same order.
 select * into invitation from private.employee_link_codes where token_hash=sha256(convert_to(p_token,'UTF8'));
 if not found then raise exception 'invalid_code' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('employee-link:'||invitation.employee_id::text,0));
 select * into invitation from private.employee_link_codes where token_hash=sha256(convert_to(p_token,'UTF8')) for update;
 if invitation.used_by=actor and private.can_manage_employee_time(invitation.organization_id,invitation.employee_id) then return invitation.organization_id; end if;
 if not exists(select 1 from public.business_members where organization_id=invitation.organization_id and user_id=invitation.issued_by and role='owner' and active) then raise exception 'invalid_code' using errcode='22023'; end if;
 if invitation.used_by is not null or invitation.expires_at<=now() then raise exception 'invalid_code' using errcode='22023'; end if;
 select e.location_id into loc from public.employees e join public.organizations o on o.id=e.organization_id and o.active
 join public.locations l on l.id=e.location_id and l.active
 where e.id=invitation.employee_id and e.organization_id=invitation.organization_id and e.active;
 if loc is null then raise exception 'invalid_code' using errcode='22023'; end if;
 if exists(select 1 from public.employee_account_links where employee_id=invitation.employee_id) then raise exception 'already_linked' using errcode='22023'; end if;
 -- Serialize membership creation/assignment for this user in this organization.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('member-link:'||invitation.organization_id::text||actor::text,0));
 select id into member from public.business_members where organization_id=invitation.organization_id and user_id=actor and active;
 if member is null then
  if exists(select 1 from public.business_members where organization_id=invitation.organization_id and user_id=actor) then raise exception 'membership_revoked' using errcode='42501'; end if;
  insert into public.business_members(organization_id,user_id,role) values(invitation.organization_id,actor,'employee') returning id into member;
 end if;
 if exists(select 1 from public.employee_account_links where member_id=member) then raise exception 'account_already_linked' using errcode='22023'; end if;
 insert into public.employee_account_links values(invitation.organization_id,invitation.employee_id,member);
 insert into public.member_location_access values(invitation.organization_id,member,loc) on conflict do nothing;
 update private.employee_link_codes set used_by=actor,used_at=now() where token_hash=invitation.token_hash;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(invitation.organization_id,actor,'employee.account_linked',invitation.employee_id);
 return invitation.organization_id;
end;
$$;
create table public.time_blocks (
 id uuid primary key,
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null,
 employee_id uuid not null,
 on_date date not null check(on_date between date '2000-01-01' and date '2100-12-31'),
 start_minute integer not null,
 end_minute integer not null,
 reason text not null check(reason in ('meal','emergency','personal','other')),
 active boolean not null default true,
 version integer not null default 1 check(version>0),
 created_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now(),
 check(start_minute>=0 and end_minute<=1439 and start_minute<end_minute),
 foreign key(organization_id,location_id) references public.locations(organization_id,id),
 foreign key(organization_id,employee_id) references public.employees(organization_id,id)
);
create index time_blocks_day_idx on public.time_blocks(organization_id,employee_id,on_date) where active;
alter table public.time_blocks enable row level security;
revoke all on public.time_blocks from public,anon,authenticated;
grant select on public.time_blocks to authenticated;
-- Branch-scoped visibility supports future calendar display. Reasons are categories only.
create policy time_blocks_read on public.time_blocks for select to authenticated using(private.can_access_location(organization_id,location_id));
create function public.save_time_block(p_id uuid,p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_on_date date,p_start_minute integer,p_end_minute integer,p_reason text,p_active boolean,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.time_blocks%rowtype;
begin
 if not private.can_manage_employee_time(p_organization_id,p_employee_id) or not exists(select 1 from public.employees where id=p_employee_id and organization_id=p_organization_id and location_id=p_location_id) then raise exception 'access_denied' using errcode='42501'; end if;
 if p_id is null or p_on_date is null or p_on_date<date '2000-01-01' or p_on_date>date '2100-12-31' or p_start_minute is null or p_end_minute is null
 or p_start_minute<0 or p_end_minute>1439 or p_start_minute>=p_end_minute or p_reason is null or p_reason not in ('meal','emergency','personal','other')
 or p_active is null or p_version is null or p_version<0 or p_version>1000000000 then raise exception 'invalid_block' using errcode='22023'; end if;
 -- Future appointment writers must share this employee availability lock and recheck.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('availability:'||p_employee_id::text,0));
 select * into old from public.time_blocks where id=p_id for update;
 if found then
  if old.organization_id<>p_organization_id or old.location_id<>p_location_id or old.employee_id<>p_employee_id then raise exception 'item_unavailable' using errcode='42501'; end if;
  if old.version=p_version+1 and old.on_date=p_on_date and old.start_minute=p_start_minute and old.end_minute=p_end_minute and old.reason=p_reason and old.active=p_active then return p_id; end if;
  if old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
  update public.time_blocks set on_date=p_on_date,start_minute=p_start_minute,end_minute=p_end_minute,reason=p_reason,active=p_active,version=version+1,updated_at=now() where id=p_id;
 else
  if p_version<>0 then raise exception 'revision_conflict' using errcode='40001'; end if;
  insert into public.time_blocks(id,organization_id,location_id,employee_id,on_date,start_minute,end_minute,reason,active,created_by)
  values(p_id,p_organization_id,p_location_id,p_employee_id,p_on_date,p_start_minute,p_end_minute,p_reason,p_active,auth.uid());
 end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),'time_block.saved',p_id);
 return p_id;
end;
$$;
-- Preserve the schedule/leave calculation internally; subtract the union of blocks.
alter function public.get_working_intervals(uuid,uuid,uuid,date) set schema private;
create function public.get_working_intervals(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select lower(piece),upper(piece)
 from private.get_working_intervals(p_organization_id,p_location_id,p_employee_id,p_date) w
 cross join lateral unnest(tstzmultirange(tstzrange(w.start_at,w.end_at,'[)')) - coalesce((
  select range_agg(tstzrange(
   (b.on_date::timestamp+make_interval(mins=>b.start_minute)) at time zone 'Europe/Istanbul',
   (b.on_date::timestamp+make_interval(mins=>b.end_minute)) at time zone 'Europe/Istanbul','[)'))
  from public.time_blocks b where b.organization_id=p_organization_id and b.location_id=p_location_id and b.employee_id=p_employee_id and b.on_date=p_date and b.active
 ),'{}'::tstzmultirange)) piece
 order by 1
$$;
revoke all on function public.issue_employee_link_code(uuid,uuid),public.accept_employee_link_code(text),public.save_time_block(uuid,uuid,uuid,uuid,date,integer,integer,text,boolean,integer),public.get_working_intervals(uuid,uuid,uuid,date) from public,anon;
grant execute on function public.issue_employee_link_code(uuid,uuid),public.accept_employee_link_code(text),public.save_time_block(uuid,uuid,uuid,uuid,date,integer,integer,text,boolean,integer),public.get_working_intervals(uuid,uuid,uuid,date) to authenticated;
commit;
