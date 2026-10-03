-- Development project only. Run this ENTIRE file in SQL Editor as postgres.
-- Creates two random test identities without passwords/emails or Auth API calls.
-- Success and failure both roll back the inner block's test records automatically.
-- Does not verify JWT signatures, email delivery, or browser sessions.
do $check$
begin
  begin
    declare
      user_a uuid := gen_random_uuid();
      user_b uuid := gen_random_uuid();
      org_a uuid;
      org_b uuid;
      actor uuid;
      own_org uuid;
      foreign_org uuid;
      table_name text;
      own_count integer;
      foreign_count integer;
      all_count integer;
    begin
      if current_user <> 'postgres' then
        raise exception 'Run this check using the SQL Editor postgres role.';
      end if;
      insert into auth.users(id, email_confirmed_at)
        values (user_a, now()), (user_b, now());

      perform set_config('request.jwt.claim.sub', user_a::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
      set local role authenticated;
      org_a := public.create_organization(gen_random_uuid(), 'Temporary isolation test A', 'Test branch');
      reset role;

      perform set_config('request.jwt.claim.sub', user_b::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'role', 'authenticated')::text, true);
      set local role authenticated;
      org_b := public.create_organization(gen_random_uuid(), 'Temporary isolation test B', 'Test branch');
      reset role;

      foreach actor in array array[user_a, user_b] loop
        own_org := case when actor = user_a then org_a else org_b end;
        foreign_org := case when actor = user_a then org_b else org_a end;
        perform set_config('request.jwt.claim.sub', actor::text, true);
        perform set_config('request.jwt.claims', json_build_object('sub', actor, 'role', 'authenticated')::text, true);
        set local role authenticated;
        if current_user <> 'authenticated' or auth.uid() <> actor then
          raise exception 'Test identity switch failed.';
        end if;

        select count(*) into own_count from public.organizations where id = own_org;
        select count(*) into foreign_count from public.organizations where id = foreign_org;
        select count(*) into all_count from public.organizations;
        if own_count <> 1 or foreign_count <> 0 or all_count <> 1 then
          raise exception 'FAIL: organizations isolation.';
        end if;
        foreach table_name in array array['locations', 'business_members', 'member_location_access', 'audit_logs'] loop
          execute format('select count(*) from public.%I where organization_id = $1', table_name)
            into own_count using own_org;
          execute format('select count(*) from public.%I where organization_id = $1', table_name)
            into foreign_count using foreign_org;
          execute format('select count(*) from public.%I', table_name) into all_count;
          if own_count <> 1 or foreign_count <> 0 or all_count <> 1 then
            raise exception 'FAIL: % isolation.', table_name;
          end if;
        end loop;

        begin
          update public.organizations set name = 'Unauthorized test change' where id = foreign_org;
          raise exception 'FAIL: direct organization update is permitted.';
        exception when insufficient_privilege then null;
        end;
        begin
          update public.business_members set role = 'owner' where organization_id = foreign_org;
          raise exception 'FAIL: direct role update is permitted.';
        exception when insufficient_privilege then null;
        end;
        reset role;
      end loop;
      -- Deliberately unwind the subtransaction even on success.
      raise exception using errcode = 'ZX001', message = 'All isolation assertions passed.';
    end;
  exception when sqlstate 'ZX001' then
    -- The exception handler runs AFTER all inserts and role/claim changes roll back.
    raise notice 'PASS: two-way tenant isolation and direct-write restrictions. All test records rolled back.';
  end;
end
$check$;
