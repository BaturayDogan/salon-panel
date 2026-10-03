import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// PostgreSQL executes the actual migration and RLS policies. Only Supabase's
// Auth identity interface is supplied here; this is NOT an Auth/API end-to-end test.
test("tenant schema and PostgreSQL permission boundaries", async t => {
  const db = new PGlite();
  const users = Array.from({length:6}, (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12,"0")}`);
  const request = n => `10000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
  async function asUser(id, sql, params = []) {
    await db.exec("set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    try { return await db.query(sql, params); }
    finally { await db.exec("reset role"); }
  }
  const create = (id,n,name) => asUser(id, "select public.create_organization($1,$2,$3) as id", [request(n),name,"Merkez"]);
  try {
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create schema auth;
      create table auth.users (id uuid primary key, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated;
    `);
    for (let i=0;i<users.length;i++) await db.query("insert into auth.users values ($1,$2)",[users[i],i===5?null:"2026-10-03T12:00:00Z"]);
    await db.exec(await readFile(new URL("../supabase/migrations/202610030001_identity_and_tenants.sql",import.meta.url),"utf8"));
    const orgA = (await create(users[0],1,"İşletme A")).rows[0].id;
    const orgB = (await create(users[1],2,"İşletme B")).rows[0].id;
    const locationA = (await db.query("select id from public.locations where organization_id=$1",[orgA])).rows[0].id;
    const locationB = (await db.query("select id from public.locations where organization_id=$1",[orgB])).rows[0].id;
    await db.query("insert into public.locations(organization_id,name) values ($1,'İkinci şube')",[orgA]);
    const employee = (await db.query("insert into public.business_members(organization_id,user_id,role) values($1,$2,'employee') returning id",[orgA,users[2]])).rows[0].id;
    const manager = (await db.query("insert into public.business_members(organization_id,user_id,role) values($1,$2,'manager') returning id",[orgA,users[3]])).rows[0].id;
    for(const member of [employee,manager]) await db.query("insert into public.member_location_access values($1,$2,$3)",[orgA,member,locationA]);

    await t.test("A sees only A; guessed B identifiers return no rows", async () => {
      assert.deepEqual((await asUser(users[0],"select id from public.organizations")).rows,[{id:orgA}]);
      for(const table of ["locations","business_members","member_location_access","audit_logs"]) {
        assert.equal((await asUser(users[0],`select * from public.${table} where organization_id=$1`,[orgB])).rows.length,0);
      }
      assert.equal((await asUser(users[1],"select * from public.organizations where id=$1",[orgA])).rows.length,0);
    });
    await t.test("owner sees own two locations and three members", async () => {
      assert.equal((await asUser(users[0],"select * from public.locations")).rows.length,2);
      assert.equal((await asUser(users[0],"select * from public.business_members")).rows.length,3);
    });
    await t.test("manager and employee see only assigned branch and own membership", async () => {
      for(const user of [users[2],users[3]]) {
        assert.deepEqual((await asUser(user,"select id from public.locations")).rows,[{id:locationA}]);
        assert.equal((await asUser(user,"select * from public.business_members")).rows.length,1);
        assert.equal((await asUser(user,"select * from public.audit_logs")).rows.length,0);
      }
    });
    await t.test("anonymous users have no table or onboarding privileges", async () => {
      await db.exec("set role anon");
      try {
        for(const table of ["organizations","locations","business_members","member_location_access","audit_logs"]) {
          await assert.rejects(db.query(`select * from public.${table}`),{code:"42501"});
        }
        await assert.rejects(db.query("select public.create_organization($1,'Hedef','Merkez')",[request(3)]),{code:"42501"});
      } finally { await db.exec("reset role"); }
    });
    await t.test("clients cannot promote a role, mutate tenants, delete owners or forge audit entries", async () => {
      const attempts = [
        ["update public.business_members set role='owner' where id=$1",[employee]],
        ["delete from public.business_members where organization_id=$1",[orgA]],
        ["update public.locations set organization_id=$1 where id=$2",[orgB,locationA]],
        ["insert into public.organizations(name) values('Bypass')",[]],
        ["insert into public.audit_logs(organization_id,action,target_id) values($1,'fake',$1)",[orgA]],
      ];
      for(const [sql,params] of attempts) await assert.rejects(asUser(users[0],sql,params),{code:"42501"});
      await assert.rejects(asUser(users[2],attempts[0][0],attempts[0][1]),{code:"42501"});
      await assert.rejects(asUser(users[0],"select * from private.organization_requests"),{code:"42501"});
    });
    await t.test("cross-tenant foreign keys reject assignments even for a privileged writer", async () => {
      await assert.rejects(db.query("insert into public.member_location_access values($1,$2,$3)",[orgA,employee,locationB]),{code:"23503"});
    });
    await t.test("same onboarding request is idempotent; changed input is rejected", async () => {
      assert.equal((await create(users[0],1,"İşletme A")).rows[0].id,orgA);
      assert.equal((await db.query("select count(*)::int as n from public.audit_logs where organization_id=$1",[orgA])).rows[0].n,1);
      await assert.rejects(create(users[0],1,"Değişmiş içerik"),{code:"22023"});
    });
    await t.test("unverified email and invalid input cannot create an organization", async () => {
      await assert.rejects(create(users[5],5,"Doğrulanmamış"),{code:"42501"});
      await assert.rejects(create(users[4],6,"x"),{code:"22023"});
    });
    await t.test("failure in audit creation rolls back every onboarding record", async () => {
      await db.exec(`create function public.test_reject_audit() returns trigger language plpgsql as $$ begin raise exception 'forced failure'; end $$;
        create trigger test_reject before insert on public.audit_logs for each row execute function public.test_reject_audit();`);
      await assert.rejects(create(users[4],7,"Rollback işletmesi"));
      assert.equal((await db.query("select count(*)::int as n from public.organizations")).rows[0].n,2);
      assert.equal((await db.query("select count(*)::int as n from public.business_members where user_id=$1",[users[4]])).rows[0].n,0);
      assert.equal((await db.query("select count(*)::int as n from private.organization_requests where user_id=$1",[users[4]])).rows[0].n,0);
      await db.exec("drop trigger test_reject on public.audit_logs; drop function public.test_reject_audit();");
    });
    await t.test("revocation takes effect without waiting for a JWT refresh", async () => {
      await db.query("update public.business_members set active=false where id=$1",[employee]);
      assert.equal((await asUser(users[2],"select * from public.organizations")).rows.length,0);
      assert.equal((await asUser(users[2],"select * from public.locations")).rows.length,0);
    });
    await t.test("inactive organizations are invisible to their owners", async () => {
      await db.query("update public.organizations set active=false where id=$1",[orgB]);
      assert.equal((await asUser(users[1],"select * from public.organizations")).rows.length,0);
      assert.equal((await asUser(users[1],"select * from public.locations")).rows.length,0);
      await assert.rejects(create(users[1],2,"İşletme B"),{code:"42501"});
    });
    await t.test("onboarding has a database-wide per-user creation limit", async () => {
      await create(users[0],8,"Üçüncü işletme");
      await create(users[0],9,"Dördüncü işletme");
      await assert.rejects(create(users[0],10,"Limit üstü işletme"),{code:"54000"});
    });
  } finally { await db.close(); }
});
