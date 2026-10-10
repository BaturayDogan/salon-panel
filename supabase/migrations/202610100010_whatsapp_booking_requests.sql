begin;
alter table public.booking_requests alter column page_id drop not null;
alter table public.booking_requests add column source text not null default 'web' check(source in ('web','whatsapp'));
alter table public.booking_requests add column whatsapp_inbox_id uuid unique references public.whatsapp_inbox(id);
alter table public.booking_requests add constraint booking_request_source_identity check(
 (source='web' and page_id is not null and whatsapp_inbox_id is null) or
 (source='whatsapp' and page_id is null and whatsapp_inbox_id is not null));
alter table public.appointments drop constraint appointments_source_check;
alter table public.appointments add constraint appointments_source_check check(source in ('manual','online','whatsapp'));
create index booking_requests_whatsapp_limits on public.booking_requests(organization_id,phone,created_at) where source='whatsapp';
create function private.request_slots(p_organization_id uuid,p_location_id uuid,p_employee_id uuid,p_service_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare p public.booking_pages; duration integer; work tstzmultirange; blocked tstzmultirange;
begin
 if p_date is null or p_date<(now() at time zone 'Europe/Istanbul')::date or p_date>(now() at time zone 'Europe/Istanbul')::date+30 then return; end if;
 if not exists(select 1 from public.organizations where id=p_organization_id and active)
 or not exists(select 1 from public.locations where id=p_location_id and organization_id=p_organization_id and active) then return; end if;
 p.organization_id:=p_organization_id; p.location_id:=p_location_id;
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

revoke all on function private.request_slots(uuid,uuid,uuid,uuid,date) from public,anon,authenticated;
create or replace function public.booking_slots(p_page_id uuid,p_employee_id uuid,p_service_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz) language sql stable security definer set search_path='' as $$
 select s.* from public.booking_pages p cross join lateral private.request_slots(p.organization_id,p.location_id,p_employee_id,p_service_id,p_date) s
 where p.id=p_page_id and p.enabled
$$;
-- Only trusted conversation processing may call this. The confirmed inbox message
-- supplies tenant, branch and recipient; none can be supplied by the browser/model.
create function public.submit_whatsapp_booking_request(p_inbox_id uuid,p_employee_id uuid,p_service_id uuid,p_date date,p_minute integer,p_name text,p_price integer,p_duration integer,p_customer_confirmed boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare msg public.whatsapp_inbox; ch public.whatsapp_channels; old public.booking_requests; svc public.services; starts timestamptz;
begin
 select * into msg from public.whatsapp_inbox where id=p_inbox_id for update;
 if not found then raise exception 'message_unavailable' using errcode='42501'; end if;
 select * into ch from public.whatsapp_channels where id=msg.channel_id and organization_id=msg.organization_id and active for share;
 if not found then raise exception 'channel_unavailable' using errcode='42501'; end if;
 if p_customer_confirmed is distinct from true or msg.message_type<>'text'
 or p_employee_id is null or p_service_id is null or p_date is null or p_minute is null or p_minute not between 0 and 1439 or p_minute%15<>0
 or p_name is null or char_length(btrim(p_name)) not between 2 and 100 or p_price is null or p_duration is null
 or msg.sender !~ '^[1-9][0-9]{7,14}$' then raise exception 'invalid_confirmation' using errcode='22023'; end if;
 starts:=(p_date::timestamp+make_interval(mins=>p_minute)) at time zone 'Europe/Istanbul';
 select * into old from public.booking_requests where whatsapp_inbox_id=p_inbox_id;
 if found then
  if old.employee_id=p_employee_id and old.service_id=p_service_id and old.start_at=starts and old.customer_name=btrim(p_name)
   and old.price_kurus=p_price and old.duration_minutes=p_duration then return old.id; end if;
  raise exception 'request_conflict' using errcode='40001';
 end if;
 if msg.sent_at>now() or msg.sent_at<=now()-interval '24 hours' then raise exception 'confirmation_expired' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('whatsapp-request:'||ch.id::text,0));
 if (select count(*) from public.booking_requests where organization_id=ch.organization_id and location_id=ch.location_id and source='whatsapp' and created_at>now()-interval '1 day')>=100
 or (select count(*) from public.booking_requests where organization_id=ch.organization_id and phone='+'||msg.sender and source='whatsapp' and created_at>now()-interval '1 day')>=3 then raise exception 'request_limit' using errcode='P0001'; end if;
 select * into svc from public.services where id=p_service_id and organization_id=ch.organization_id and location_id=ch.location_id and active for share;
 if not found then raise exception 'service_unavailable' using errcode='42501'; end if;
 if svc.price_kurus<>p_price or svc.duration_minutes<>p_duration then raise exception 'catalog_changed' using errcode='40001'; end if;
 if not exists(select 1 from private.request_slots(ch.organization_id,ch.location_id,p_employee_id,p_service_id,p_date) s where s.start_at=starts) then raise exception 'slot_unavailable' using errcode='23P01'; end if;
 insert into public.booking_requests(id,page_id,organization_id,location_id,employee_id,service_id,customer_name,phone,service_name,price_kurus,duration_minutes,start_at,source,whatsapp_inbox_id)
 values(p_inbox_id,null,ch.organization_id,ch.location_id,p_employee_id,p_service_id,btrim(p_name),'+'||msg.sender,svc.name,svc.price_kurus,svc.duration_minutes,starts,'whatsapp',p_inbox_id);
 return p_inbox_id;
end $$;
revoke all on function public.submit_whatsapp_booking_request(uuid,uuid,uuid,date,integer,text,integer,integer,boolean) from public,anon,authenticated;
grant execute on function public.submit_whatsapp_booking_request(uuid,uuid,uuid,date,integer,text,integer,integer,boolean) to service_role;
create or replace function public.review_booking_request(p_id uuid,p_organization_id uuid,p_approve boolean,p_contact_confirmed boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.booking_requests; customer public.customers; svc public.services; result uuid; d date; minute integer;
begin
 if private.organization_role(p_organization_id) is distinct from 'owner' then raise exception 'owner_required' using errcode='42501'; end if;
 if p_approve is null then raise exception 'contact_required' using errcode='22023'; end if;
 select * into r from public.booking_requests where id=p_id and organization_id=p_organization_id;
 if not found then raise exception 'unavailable' using errcode='42501'; end if;
 if p_approve and r.source='web' and p_contact_confirmed is distinct from true then raise exception 'contact_required' using errcode='22023'; end if;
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
  update public.appointments set source=case when r.source='whatsapp' then 'whatsapp' else 'online' end where id=result;
 end if;
 update public.booking_requests set status=case when p_approve then 'approved' else 'rejected' end,appointment_id=result,reviewed_at=now() where id=p_id;
 insert into public.audit_logs(organization_id,actor_user_id,action,target_id) values(p_organization_id,auth.uid(),case when p_approve then 'booking_request.approved' else 'booking_request.rejected' end,p_id);
 return p_id;
end $$;

create table public.whatsapp_outbox (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 request_id uuid not null references public.booking_requests(id),
 event text not null check(event in ('pending','approved','rejected')),
 state text not null default 'queued' check(state in ('queued','sending','accepted','rejected','unknown','blocked')),
 created_at timestamptz not null default now(),
 claimed_at timestamptz,
 finished_at timestamptz,
 claim_token uuid,
 provider_message_id text,
 reason text,
 unique(request_id,event)
);
create index whatsapp_outbox_queue on public.whatsapp_outbox(created_at) where state='queued';
alter table public.whatsapp_outbox enable row level security;
revoke all on public.whatsapp_outbox from public,anon,authenticated;
grant select on public.whatsapp_outbox to authenticated;
create policy whatsapp_outbox_owner on public.whatsapp_outbox for select to authenticated using(private.organization_role(organization_id)='owner');
create function private.queue_booking_notification() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.source='whatsapp' then
  if tg_op='INSERT' or new.status is distinct from old.status then
   insert into public.whatsapp_outbox(organization_id,request_id,event) values(new.organization_id,new.id,new.status) on conflict(request_id,event) do nothing;
  end if;
 end if;
 return new;
end $$;
revoke all on function private.queue_booking_notification() from public,anon,authenticated;
create trigger booking_notification after insert or update of status on public.booking_requests for each row execute function private.queue_booking_notification();

-- Atomic claiming prevents concurrent workers sending the same item. An interrupted
-- send is uncertain and is NEVER automatically returned to the queue.
create function public.claim_whatsapp_booking_notification() returns jsonb language plpgsql security definer set search_path='' as $$
declare item public.whatsapp_outbox; r public.booking_requests; msg public.whatsapp_inbox; incoming public.whatsapp_inbox; ch public.whatsapp_channels; body text; token uuid;
begin
 update public.whatsapp_outbox set state='unknown',reason='worker_interrupted',finished_at=now() where state='sending' and claimed_at<now()-interval '5 minutes';
 select q.* into item from public.whatsapp_outbox q where q.state='queued'
 and not exists(select 1 from public.whatsapp_outbox prior where prior.request_id=q.request_id and prior.state='sending')
 order by q.created_at,q.id for update skip locked limit 1;
 if not found then return null; end if;
 select * into r from public.booking_requests where id=item.request_id and organization_id=item.organization_id;
 if item.event='pending' and r.status<>'pending' then
  update public.whatsapp_outbox set state='blocked',reason='superseded',finished_at=now() where id=item.id; return jsonb_build_object('skipped',true);
 end if;
 if (item.event='pending' and (r.start_at<=now() or r.created_at<=now()-interval '24 hours'))
 or (item.event='approved' and not exists(select 1 from public.appointments a where a.id=r.appointment_id and a.organization_id=r.organization_id and a.status in ('confirmed','completed') and a.start_at=r.start_at and a.end_at=r.start_at+make_interval(mins=>r.duration_minutes))) then
  update public.whatsapp_outbox set state='blocked',reason='appointment_changed',finished_at=now() where id=item.id; return jsonb_build_object('skipped',true);
 end if;
 select * into msg from public.whatsapp_inbox where id=r.whatsapp_inbox_id and organization_id=r.organization_id;
 select c.* into ch from public.whatsapp_channels c join public.organizations o on o.id=c.organization_id join public.locations l on l.id=c.location_id and l.organization_id=c.organization_id
 where c.id=msg.channel_id and c.organization_id=r.organization_id and c.location_id=r.location_id and c.active and o.active and l.active;
 if not found then
  update public.whatsapp_outbox set state='blocked',reason='channel_unavailable',finished_at=now() where id=item.id; return jsonb_build_object('skipped',true);
 end if;
 select * into incoming from public.whatsapp_inbox where channel_id=ch.id and organization_id=ch.organization_id and sender=msg.sender and sent_at<=now() order by sent_at desc,id limit 1;
 if not found or incoming.sent_at<=now()-interval '24 hours' then
  update public.whatsapp_outbox set state='blocked',reason='template_required',finished_at=now() where id=item.id; return jsonb_build_object('skipped',true);
 end if;
 body:=case item.event when 'pending' then 'Talebiniz alındı. Randevunuz henüz kesinleşmedi; işletme onayı bekleniyor.' when 'approved' then 'Randevunuz onaylandı.' else 'Randevu talebiniz onaylanamadı. Başka bir saat için bize yazabilirsiniz.' end
  || E'\n'||r.service_name||' · '||to_char(r.start_at at time zone 'Europe/Istanbul','DD.MM.YYYY HH24:MI')||' (Türkiye saati)';
 token:=gen_random_uuid();
 update public.whatsapp_outbox set state='sending',claimed_at=now(),claim_token=token where id=item.id;
 return jsonb_build_object('id',item.id,'token',token,'organizationId',r.organization_id,'channel',to_jsonb(ch),'incoming',jsonb_build_object('organization_id',incoming.organization_id,'channel_id',incoming.channel_id,'sender',incoming.sender,'message_id',incoming.message_id,'sent_at',incoming.sent_at),'text',body);
end $$;
create function public.finish_whatsapp_booking_notification(p_id uuid,p_token uuid,p_state text,p_message_id text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_state is null or p_state not in ('accepted','rejected','unknown','blocked')
 or (p_state='accepted' and (p_message_id is null or char_length(p_message_id) not between 1 and 512))
 or (p_reason is not null and p_reason not in ('network_error','provider_error','invalid_response','sending_disabled','transport_not_configured','channel_not_configured','reply_window_closed','reply_forbidden','invalid_recipient','invalid_text','worker_error')) then raise exception 'invalid_result' using errcode='22023'; end if;
 update public.whatsapp_outbox set state=p_state,provider_message_id=p_message_id,reason=p_reason,finished_at=now()
 where id=p_id and claim_token=p_token and state in ('sending','unknown');
 if not found then raise exception 'claim_conflict' using errcode='40001'; end if;
end $$;
revoke all on function public.claim_whatsapp_booking_notification(),public.finish_whatsapp_booking_notification(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_whatsapp_booking_notification(),public.finish_whatsapp_booking_notification(uuid,uuid,text,text,text) to service_role;
commit;
