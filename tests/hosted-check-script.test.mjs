import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('hosted SQL check rolls back fixtures and detects permissive tenant policies', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon nologin; create role authenticated nologin;
      create schema auth;
      create table auth.users(id uuid primary key, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated, anon;`);
    await db.exec(await readFile(new URL('../supabase/migrations/202610030001_identity_and_tenants.sql', import.meta.url), 'utf8'));
    const script = await readFile(new URL('../supabase/checks/tenant-isolation-rollback.sql', import.meta.url), 'utf8');
    await db.exec("insert into public.organizations(id,name) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Existing business')");
    await db.exec(script);
    for (const table of ['auth.users', 'public.organizations', 'public.locations', 'public.business_members', 'public.member_location_access', 'public.audit_logs', 'private.organization_requests']) {
      assert.equal((await db.query(`select count(*)::int as n from ${table}`)).rows[0].n, table === 'public.organizations' ? 1 : 0, table);
    }
    assert.equal((await db.query('select current_user as role')).rows[0].role, 'postgres');
    await db.exec('create policy deliberately_bad_policy on public.organizations for select to authenticated using (true)');
    await assert.rejects(db.exec(script), /FAIL: organizations isolation/);
    assert.equal((await db.query('select count(*)::int as n from auth.users')).rows[0].n, 0);
    assert.equal((await db.query('select count(*)::int as n from public.organizations')).rows[0].n, 1);
    assert.equal((await db.query('select name from public.organizations')).rows[0].name, 'Existing business');
  } finally { await db.close(); }
});
