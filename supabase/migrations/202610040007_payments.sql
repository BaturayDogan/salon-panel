begin;
alter table public.appointments drop constraint appointments_status_check;
alter table public.appointments add constraint appointments_status_check check(status in ('confirmed','cancelled','completed','no_show'));
-- Early completion does not offer the remaining reserved time to another customer.
alter table public.appointments drop constraint appointments_no_overlap;
alter table public.appointments add constraint appointments_no_overlap exclude using gist(employee_id with =,tstzrange(start_at,end_at,'[)') with &&) where(status in ('confirmed','completed'));

create table public.transactions (
 id uuid primary key,
 organization_id uuid not null,
 appointment_id uuid not null unique,
 amount_kurus integer not null check(amount_kurus between 0 and 10000000),
 payment_method text not null check(payment_method in ('cash','card','other')),
 received_at timestamptz not null default now(),
 version integer not null default 1 check(version>0),
 created_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,appointment_id) references public.appointments(organization_id,id)
);
create index transactions_received_idx on public.transactions(organization_id,received_at);
alter table public.transactions enable row level security;
revoke all on public.transactions from public,anon,authenticated;
grant select on public.transactions to authenticated;
create policy transactions_owner_read on public.transactions for select to authenticated using(private.organization_role(organization_id)='owner');
create table private.transaction_revisions (
 id uuid primary key default gen_random_uuid(),
 transaction_id uuid not null references public.transactions(id),
 previous_version integer not null,
 previous_amount_kurus integer not null,
 previous_payment_method text not null,
 reason text not null check(reason in ('amount','method','both')),
 actor_user_id uuid not null references auth.users(id),
 corrected_at timestamptz not null default now(),
 unique(transaction_id,previous_version)
);
alter table private.transaction_revisions enable row level security;
revoke all on private.transaction_revisions from public,anon,authenticated;

create function public.finish_appointment(p_id uuid,p_organization_id uuid,p_status text,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.appointments%rowtype;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_id is null or p_status is null or p_status not in ('completed','no_show') or p_version is null or p_version not between 1 and 1000000000 then raise exception 'invalid_input' using errcode='22023'; end if;
 select * into old from public.appointments where id=p_id and organization_id=p_organization_id;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hours:'||old.location_id::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('availability:'||old.employee_id::text,0));
 select * into old from public.appointments where id=p_id for update;
 if old.version=p_version+1 and old.status=p_status then return p_id; end if;
 if old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
 if old.status<>'confirmed' or old.start_at>now() then raise exception 'invalid_transition' using errcode='22023'; end if;
 update public.appointments set status=p_status,version=version+1,updated_at=now() where id=p_id;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),'appointment.'||p_status,p_id);
 return p_id;
end $$;

create function public.save_payment(p_id uuid,p_organization_id uuid,p_appointment_id uuid,p_amount_kurus integer,p_payment_method text,p_version integer,p_reason text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.transactions%rowtype; booking public.appointments%rowtype;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_id is null or p_appointment_id is null or p_amount_kurus is null or p_amount_kurus not between 0 and 10000000
 or p_payment_method is null or p_payment_method not in ('cash','card','other') or p_version is null or p_version not between 0 and 1000000000
 or (p_version=0 and p_reason is not null) or (p_version>0 and (p_reason is null or p_reason not in ('amount','method','both'))) then raise exception 'invalid_input' using errcode='22023'; end if;
 -- One payment per appointment; even different request UUIDs serialize here.
 select * into booking from public.appointments where id=p_appointment_id and organization_id=p_organization_id for update;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 if booking.status<>'completed' then raise exception 'completion_required' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('payment:'||p_id::text,0));
 select * into old from public.transactions where id=p_id for update;
 if found then
  if old.organization_id<>p_organization_id or old.appointment_id<>p_appointment_id then raise exception 'unavailable' using errcode='42501'; end if;
  if old.version=p_version+1 and old.amount_kurus=p_amount_kurus and old.payment_method=p_payment_method then return p_id; end if;
  if old.version<>p_version then raise exception 'revision_conflict' using errcode='40001'; end if;
  if old.amount_kurus=p_amount_kurus and old.payment_method=p_payment_method then return p_id; end if;
  insert into private.transaction_revisions(transaction_id,previous_version,previous_amount_kurus,previous_payment_method,reason,actor_user_id)
   values(p_id,old.version,old.amount_kurus,old.payment_method,p_reason,auth.uid());
  update public.transactions set amount_kurus=p_amount_kurus,payment_method=p_payment_method,version=version+1,updated_at=now() where id=p_id;
 else
  if p_version<>0 then raise exception 'revision_conflict' using errcode='40001'; end if;
  insert into public.transactions(id,organization_id,appointment_id,amount_kurus,payment_method,created_by)
   values(p_id,p_organization_id,p_appointment_id,p_amount_kurus,p_payment_method,auth.uid());
 end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id)
  values(p_organization_id,auth.uid(),case when old.id is null then 'payment.recorded' else 'payment.corrected' end,p_id);
 return p_id;
end $$;

create function public.get_appointment_list_price(p_organization_id uuid,p_appointment_id uuid)
returns integer language plpgsql stable security definer set search_path='' as $$
declare amount integer;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 select p.list_price_kurus into amount from private.appointment_prices p join public.appointments a on a.id=p.appointment_id
 where a.id=p_appointment_id and a.organization_id=p_organization_id;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 return amount;
end $$;

create function public.get_revenue_report(p_organization_id uuid,p_date_from date,p_date_through date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare starts timestamptz; ends timestamptz; result jsonb;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_date_from is null or p_date_through is null or p_date_from<date '2000-01-01' or p_date_through>date '2100-12-31' or p_date_through<p_date_from or p_date_through-p_date_from>365 then raise exception 'invalid_dates' using errcode='22023'; end if;
 starts:=p_date_from::timestamp at time zone 'Europe/Istanbul';
 ends:=(p_date_through+1)::timestamp at time zone 'Europe/Istanbul';
 with paid as (
  select t.amount_kurus,t.payment_method,a.employee_id,a.service_id,a.service_name,e.name employee_name
  from public.transactions t join public.appointments a on a.id=t.appointment_id and a.organization_id=t.organization_id
  join public.employees e on e.id=a.employee_id and e.organization_id=a.organization_id
  where t.organization_id=p_organization_id and t.received_at>=starts and t.received_at<ends and a.status='completed'
 )
 select jsonb_build_object(
  'total_kurus',(select coalesce(sum(amount_kurus),0) from paid),
  'count',(select count(*) from paid),
  'methods',coalesce((select jsonb_agg(x) from (select payment_method as name,sum(amount_kurus) as total_kurus,count(*) as count from paid group by payment_method order by payment_method) x),'[]'::jsonb),
  'employees',coalesce((select jsonb_agg(x) from (select employee_id as id,employee_name as name,sum(amount_kurus) as total_kurus,count(*) as count from paid group by employee_id,employee_name order by sum(amount_kurus) desc,employee_name) x),'[]'::jsonb),
  'services',coalesce((select jsonb_agg(x) from (select service_id as id,service_name as name,sum(amount_kurus) as total_kurus,count(*) as count from paid group by service_id,service_name order by sum(amount_kurus) desc,service_name) x),'[]'::jsonb)
 ) into result;
 return result;
end $$;
revoke all on function public.finish_appointment(uuid,uuid,text,integer),public.save_payment(uuid,uuid,uuid,integer,text,integer,text),public.get_appointment_list_price(uuid,uuid),public.get_revenue_report(uuid,date,date) from public,anon;
grant execute on function public.finish_appointment(uuid,uuid,text,integer),public.save_payment(uuid,uuid,uuid,integer,text,integer,text),public.get_appointment_list_price(uuid,uuid),public.get_revenue_report(uuid,date,date) to authenticated;

create or replace function public.get_available_slots(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_service_id uuid,p_date date)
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
 and not exists(select 1 from public.appointments a where a.employee_id=p_employee_id and a.status in ('confirmed','completed') and tstzrange(a.start_at,a.end_at,'[)') && tstzrange(slot.starts,slot.starts+make_interval(mins=>duration),'[)'))
 order by 1;
end $$;
commit;
