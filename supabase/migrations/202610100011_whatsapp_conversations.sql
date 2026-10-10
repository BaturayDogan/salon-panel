begin;
alter table public.whatsapp_channels add column automation_enabled boolean not null default false;
alter table public.whatsapp_channels add column automation_started_at timestamptz;
alter table public.whatsapp_channels add constraint whatsapp_automation_start_required check(not automation_enabled or automation_started_at is not null);
alter table public.whatsapp_inbox add column processing_state text not null default 'pending' check(processing_state in ('pending','claimed','done','ignored'));
alter table public.whatsapp_inbox add column processing_token uuid;
alter table public.whatsapp_inbox add column processing_until timestamptz;
alter table public.whatsapp_inbox add column conversation_version integer;
create index whatsapp_inbox_processing on public.whatsapp_inbox(processing_state,sent_at);
create table public.whatsapp_conversations (
 organization_id uuid not null,
 channel_id uuid not null,
 sender text not null,
 state jsonb not null default '{}'::jsonb check(jsonb_typeof(state)='object' and octet_length(state::text)<=16000),
 version integer not null default 0,
 expires_at timestamptz not null default now(),
 last_sent_at timestamptz,
 primary key(channel_id,sender),
 foreign key(organization_id,channel_id) references public.whatsapp_channels(organization_id,id)
);
create table public.whatsapp_conversation_outbox (
 id uuid primary key references public.whatsapp_inbox(id),
 organization_id uuid not null references public.organizations(id),
 conversation_version integer not null,
 body text not null check(char_length(body) between 1 and 4096),
 state text not null default 'queued' check(state in ('queued','sending','accepted','rejected','unknown','blocked')),
 created_at timestamptz not null default now(),
 claimed_at timestamptz,
 finished_at timestamptz,
 claim_token uuid,
 provider_message_id text,
 reason text
);
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_conversation_outbox enable row level security;
revoke all on public.whatsapp_conversations,public.whatsapp_conversation_outbox from public,anon,authenticated;
grant select on public.whatsapp_conversation_outbox to authenticated;
create policy conversation_outbox_owner on public.whatsapp_conversation_outbox for select to authenticated using(private.organization_role(organization_id)='owner');
create function public.whatsapp_booking_catalog(p_inbox_id uuid) returns jsonb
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
 from public.whatsapp_inbox i join public.whatsapp_channels p on p.id=i.channel_id and p.organization_id=i.organization_id join public.organizations o on o.id=p.organization_id join public.locations l on l.id=p.location_id and l.organization_id=p.organization_id
 where i.id=p_inbox_id and p.active and p.automation_enabled and o.active and l.active
$$;


create function public.whatsapp_booking_slots(p_inbox_id uuid,p_employee_id uuid,p_service_id uuid,p_date date)
returns table(start_at timestamptz,end_at timestamptz) language sql stable security definer set search_path='' as $$
 select s.* from public.whatsapp_inbox i join public.whatsapp_channels c on c.id=i.channel_id and c.organization_id=i.organization_id
 cross join lateral private.request_slots(c.organization_id,c.location_id,p_employee_id,p_service_id,p_date) s
 where i.id=p_inbox_id and c.active and c.automation_enabled
$$;
-- Provisioning-only opt-in: old messages must not receive surprise bot replies.
create function public.configure_whatsapp_automation(p_channel_id uuid,p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$
declare ch public.whatsapp_channels;
begin
 if p_enabled is null then raise exception 'invalid_input' using errcode='22023';end if;
 select * into ch from public.whatsapp_channels where id=p_channel_id for update;
 if not found or (p_enabled and not ch.active) then raise exception 'channel_unavailable' using errcode='42501';end if;
 if ch.automation_enabled=p_enabled then return;end if;
 update public.whatsapp_channels set automation_enabled=p_enabled,automation_started_at=case when p_enabled then now() else null end where id=p_channel_id;
 update public.whatsapp_inbox set processing_state='ignored' where channel_id=p_channel_id and processing_state in ('pending','claimed');
 update public.whatsapp_conversations set expires_at=now() where channel_id=p_channel_id;
end $$;
revoke all on function public.configure_whatsapp_automation(uuid,boolean) from public,anon,authenticated;
grant execute on function public.configure_whatsapp_automation(uuid,boolean) to service_role;
create function public.claim_whatsapp_conversation_message() returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.whatsapp_inbox; c public.whatsapp_conversations; token uuid;
begin
 update public.whatsapp_inbox set processing_state='ignored' where processing_state in ('pending','claimed') and (sent_at<=now()-interval '24 hours' or sent_at>now()+interval '2 minutes' or exists(select 1 from public.whatsapp_channels ch where ch.id=channel_id and ch.automation_enabled and (received_at<ch.automation_started_at or sent_at<date_trunc('second',ch.automation_started_at))));
 select i.* into m from public.whatsapp_inbox i join public.whatsapp_channels ch on ch.id=i.channel_id and ch.organization_id=i.organization_id
 join public.organizations o on o.id=ch.organization_id join public.locations l on l.id=ch.location_id and l.organization_id=ch.organization_id
 where ch.active and ch.automation_enabled and o.active and l.active and i.sent_at<=now()
 and (i.processing_state='pending' or (i.processing_state='claimed' and i.processing_until<now()))
 and not exists(select 1 from public.whatsapp_inbox prior where prior.channel_id=i.channel_id and prior.sender=i.sender and prior.processing_state in ('pending','claimed')
  and (prior.sent_at,prior.received_at,prior.id)<(i.sent_at,i.received_at,i.id))
 order by i.sent_at,i.received_at,i.id for update of i skip locked limit 1;
 if not found then return null; end if;
 if not pg_try_advisory_xact_lock(hashtextextended('wa-conversation:'||m.channel_id::text||':'||m.sender,0)) then return null; end if;
 insert into public.whatsapp_conversations(organization_id,channel_id,sender) values(m.organization_id,m.channel_id,m.sender) on conflict(channel_id,sender) do nothing;
 select * into c from public.whatsapp_conversations where channel_id=m.channel_id and sender=m.sender for update;
 if (c.last_sent_at is not null and m.sent_at<c.last_sent_at) or (select count(*) from public.whatsapp_inbox where channel_id=m.channel_id and sender=m.sender and processing_state='done' and received_at>now()-interval '24 hours')>=150 then
  update public.whatsapp_inbox set processing_state='ignored' where id=m.id;return jsonb_build_object('skipped',true);
 end if;
 token:=gen_random_uuid();
 update public.whatsapp_inbox set processing_state='claimed',processing_token=token,processing_until=now()+interval '1 minute',conversation_version=c.version where id=m.id;
 return jsonb_build_object('id',m.id,'token',token,'state',case when c.expires_at>now() then c.state else '{}'::jsonb end,'incoming',jsonb_build_object('body',m.body,'message_type',m.message_type));
end $$;
create function public.commit_whatsapp_conversation_message(p_id uuid,p_token uuid,p_state jsonb,p_reply text,p_submit boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare m public.whatsapp_inbox; c public.whatsapp_conversations; result uuid; minute integer;
begin
 select * into m from public.whatsapp_inbox where id=p_id for update;
 if not found or m.processing_token is distinct from p_token or p_token is null then raise exception 'claim_conflict' using errcode='40001'; end if;
 if m.processing_state='done' then return p_id; end if;
 if m.processing_state<>'claimed' or m.processing_until<=now() then raise exception 'claim_expired' using errcode='40001'; end if;
 perform 1 from public.whatsapp_channels ch join public.organizations o on o.id=ch.organization_id join public.locations l on l.id=ch.location_id and l.organization_id=ch.organization_id
 where ch.id=m.channel_id and ch.organization_id=m.organization_id and ch.active and ch.automation_enabled and o.active and l.active for share of ch,o,l;
 if not found then raise exception 'channel_unavailable' using errcode='42501'; end if;
 select * into c from public.whatsapp_conversations where channel_id=m.channel_id and sender=m.sender for update;
 if c.version is distinct from m.conversation_version then raise exception 'conversation_conflict' using errcode='40001'; end if;
 if p_submit is null or jsonb_typeof(p_state) is distinct from 'object' or octet_length(p_state::text)>16000 or (p_reply is not null and char_length(p_reply) not between 1 and 4096) then raise exception 'invalid_transition' using errcode='22023'; end if;
 if p_submit then
  if c.expires_at<=now() or m.message_type<>'text' or coalesce(c.state->>'confirmation','') !~ '^[0-9]{6}$' or c.state->>'stage' is distinct from 'confirm' or lower(btrim(m.body)) is distinct from 'onay '||(c.state->>'confirmation') then raise exception 'confirmation_required' using errcode='22023'; end if;
  if not exists(select 1 from public.services s where s.id=(c.state->'service'->>'id')::uuid and s.organization_id=m.organization_id and s.name=c.state->'service'->>'name') then raise exception 'catalog_changed' using errcode='40001';end if;
  minute:=extract(hour from (c.state->>'start_at')::timestamptz at time zone 'Europe/Istanbul')::integer*60+extract(minute from (c.state->>'start_at')::timestamptz at time zone 'Europe/Istanbul')::integer;
  result:=public.submit_whatsapp_booking_request(m.id,(c.state->'employee'->>'id')::uuid,(c.state->'service'->>'id')::uuid,(c.state->>'date')::date,minute,c.state->>'name',(c.state->'service'->>'price')::integer,(c.state->'service'->>'duration')::integer,true);
  p_state:='{"stage":"done"}'::jsonb;p_reply:=null;
 end if;
 update public.whatsapp_conversations set state=p_state,version=version+1,expires_at=now()+interval '30 minutes',last_sent_at=m.sent_at where channel_id=m.channel_id and sender=m.sender;
 if p_reply is not null then insert into public.whatsapp_conversation_outbox(id,organization_id,conversation_version,body) values(m.id,m.organization_id,c.version+1,p_reply);end if;
 update public.whatsapp_inbox set processing_state='done',processing_until=null where id=m.id;
 return p_id;
end $$;
create function public.claim_whatsapp_conversation_reply() returns jsonb language plpgsql security definer set search_path='' as $$
declare q public.whatsapp_conversation_outbox; m public.whatsapp_inbox; ch public.whatsapp_channels; c public.whatsapp_conversations; token uuid;
begin
 update public.whatsapp_conversation_outbox set state='unknown',reason='worker_interrupted',finished_at=now() where state='sending' and claimed_at<now()-interval '5 minutes';
 select * into q from public.whatsapp_conversation_outbox where state='queued' order by created_at,id for update skip locked limit 1;
 if not found then return null;end if;
 select * into m from public.whatsapp_inbox where id=q.id and organization_id=q.organization_id;
 if not pg_try_advisory_xact_lock(hashtextextended('wa-reply:'||m.channel_id::text||':'||m.sender,0)) then return null;end if;
 if exists(select 1 from public.whatsapp_conversation_outbox other join public.whatsapp_inbox i on i.id=other.id where other.state='sending' and other.id<>q.id and i.channel_id=m.channel_id and i.sender=m.sender) then return null;end if;
 select * into c from public.whatsapp_conversations where channel_id=m.channel_id and sender=m.sender;
 if c.version<>q.conversation_version or c.expires_at<=now() then
  update public.whatsapp_conversation_outbox set state='blocked',reason='superseded',finished_at=now() where id=q.id;return jsonb_build_object('skipped',true);
 end if;
 select channel.* into ch from public.whatsapp_channels channel join public.organizations o on o.id=channel.organization_id join public.locations l on l.id=channel.location_id and l.organization_id=channel.organization_id
 where channel.id=m.channel_id and channel.organization_id=m.organization_id and channel.active and channel.automation_enabled and o.active and l.active;
 if not found or m.sent_at>now() or m.sent_at<=now()-interval '24 hours' then
  update public.whatsapp_conversation_outbox set state='blocked',reason='channel_or_window_unavailable',finished_at=now() where id=q.id;return jsonb_build_object('skipped',true);
 end if;
 token:=gen_random_uuid();update public.whatsapp_conversation_outbox set state='sending',claimed_at=now(),claim_token=token where id=q.id;
 return jsonb_build_object('id',q.id,'token',token,'organizationId',m.organization_id,'channel',to_jsonb(ch),'incoming',jsonb_build_object('organization_id',m.organization_id,'channel_id',m.channel_id,'sender',m.sender,'message_id',m.message_id,'sent_at',m.sent_at),'text',q.body);
end $$;
create function public.finish_whatsapp_conversation_reply(p_id uuid,p_token uuid,p_state text,p_message_id text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_state is null or p_state not in ('accepted','rejected','unknown','blocked') or (p_state='accepted' and (p_message_id is null or char_length(p_message_id) not between 1 and 512))
 or (p_reason is not null and p_reason not in ('network_error','provider_error','invalid_response','sending_disabled','transport_not_configured','channel_not_configured','reply_window_closed','reply_forbidden','invalid_recipient','invalid_text','worker_error')) then raise exception 'invalid_result' using errcode='22023';end if;
 update public.whatsapp_conversation_outbox set state=p_state,provider_message_id=p_message_id,reason=p_reason,finished_at=now() where id=p_id and claim_token=p_token and state in ('sending','unknown');
 if not found then raise exception 'claim_conflict' using errcode='40001';end if;
end $$;
revoke all on function public.whatsapp_booking_catalog(uuid),public.whatsapp_booking_slots(uuid,uuid,uuid,date),public.claim_whatsapp_conversation_message(),public.commit_whatsapp_conversation_message(uuid,uuid,jsonb,text,boolean),public.claim_whatsapp_conversation_reply(),public.finish_whatsapp_conversation_reply(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.whatsapp_booking_catalog(uuid),public.whatsapp_booking_slots(uuid,uuid,uuid,date),public.claim_whatsapp_conversation_message(),public.commit_whatsapp_conversation_message(uuid,uuid,jsonb,text,boolean),public.claim_whatsapp_conversation_reply(),public.finish_whatsapp_conversation_reply(uuid,uuid,text,text,text) to service_role;
commit;
