begin;
-- Provisioned by the operator after Meta ownership verification, never by browser input.
create table public.whatsapp_channels (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null,
 waba_id text not null check(waba_id ~ '^[0-9]{1,32}$'),
 phone_number_id text not null unique check(phone_number_id ~ '^[0-9]{1,32}$'),
 active boolean not null default false,
 created_at timestamptz not null default now(),
 foreign key(organization_id,location_id) references public.locations(organization_id,id),
 unique(organization_id,id)
);
create table public.whatsapp_inbox (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 channel_id uuid not null,
 message_id text not null check(char_length(message_id) between 1 and 512),
 sender text not null check(sender ~ '^[0-9]{5,20}$'),
 message_type text not null check(message_type ~ '^[a-z_]{1,64}$'),
 body text check(char_length(body)<=4096),
 sent_at timestamptz not null,
 received_at timestamptz not null default now(),
 status text not null default 'received' check(status='received'),
 foreign key(organization_id,channel_id) references public.whatsapp_channels(organization_id,id),
 unique(channel_id,message_id),
 check((message_type='text' and body is not null) or (message_type<>'text' and body is null))
);
create index whatsapp_inbox_org_received on public.whatsapp_inbox(organization_id,received_at desc);
alter table public.whatsapp_channels enable row level security;
alter table public.whatsapp_inbox enable row level security;
revoke all on public.whatsapp_channels,public.whatsapp_inbox from public,anon,authenticated;
grant select on public.whatsapp_channels,public.whatsapp_inbox to authenticated;
create policy whatsapp_channels_owner on public.whatsapp_channels for select to authenticated using(private.organization_role(organization_id)='owner');
create policy whatsapp_inbox_owner on public.whatsapp_inbox for select to authenticated using(private.organization_role(organization_id)='owner');
-- Only the signature-verifying server may call this atomic, idempotent ingress.
create function public.receive_whatsapp_messages(p_messages jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v jsonb; c public.whatsapp_channels; old public.whatsapp_inbox; n integer:=0; inserted uuid; sent timestamptz;
begin
 if jsonb_typeof(p_messages) is distinct from 'array' or jsonb_array_length(p_messages) not between 1 and 100 then raise exception 'invalid_batch' using errcode='22023';end if;
 for v in select value from jsonb_array_elements(p_messages) loop
  if jsonb_typeof(v) is distinct from 'object' or not(v ?& array['waba_id','phone_number_id','message_id','sender','message_type','sent_at','body']) then raise exception 'invalid_message' using errcode='22023';end if;
  select ch.* into c from public.whatsapp_channels ch join public.organizations o on o.id=ch.organization_id join public.locations l on l.id=ch.location_id and l.organization_id=ch.organization_id
   where ch.waba_id=v->>'waba_id' and ch.phone_number_id=v->>'phone_number_id' and ch.active and o.active and l.active for share of ch,o,l;
  if not found then raise exception 'channel_unavailable' using errcode='22023';end if;
  sent:=(v->>'sent_at')::timestamptz;
  if sent is null or sent<'2000-01-01'::timestamptz or sent>='2101-01-01'::timestamptz then raise exception 'invalid_timestamp' using errcode='22023';end if;
  inserted:=null;
  insert into public.whatsapp_inbox(organization_id,channel_id,message_id,sender,message_type,body,sent_at)
   values(c.organization_id,c.id,v->>'message_id',v->>'sender',v->>'message_type',v->>'body',sent)
   on conflict(channel_id,message_id) do nothing returning id into inserted;
  if inserted is null then
   select * into old from public.whatsapp_inbox where channel_id=c.id and message_id=v->>'message_id';
   if old.sender is distinct from v->>'sender' or old.message_type is distinct from v->>'message_type' or old.body is distinct from v->>'body' or old.sent_at is distinct from sent then raise exception 'message_conflict' using errcode='23505';end if;
  else n:=n+1;end if;
 end loop;
 return n;
end $$;
revoke all on function public.receive_whatsapp_messages(jsonb) from public,anon,authenticated;
grant execute on function public.receive_whatsapp_messages(jsonb) to service_role;
commit;
