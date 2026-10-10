import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {appointmentsDb} from './helpers/appointments-db.mjs';
import {parseBookingRequest} from '../src/features/booking/validation.mjs';

test('public request validation normalizes phone and rejects tampering', () => {
  const now = Date.parse('2026-10-10T10:00:00Z');
  const input = {id: randomUUID(), page: randomUUID(), employee: randomUUID(), service: randomUUID(), date: '2026-10-11', time: '10:15', name: ' Test kişi ', phone: '0555 111 22 33', price: '50000', duration: '30', consent: 'yes', website: ''};
  assert.equal(parseBookingRequest(input, now).phone, '+905551112233');
  for (const patch of [{id: 'invalid'}, {phone: 'abc'}, {time: '10:17'}, {date: '2026-02-30'}, {date: '2026-11-11'}, {consent: ''}, {website: 'spam'}, {price: '-1'}, {duration: '0'}]) assert.equal(parseBookingRequest({...input, ...patch}, now), null);
});

test('online requests are opt-in, tenant scoped, bounded and approved atomically', async t => {
  const {db, asUser, fixtures: [a, b], book} = await appointmentsDb();
  const day = (await db.query("select to_char((now() at time zone 'Europe/Istanbul')::date+1,'YYYY-MM-DD') d")).rows[0].d;
  async function anon(sql, args = []) {
    await db.exec('set role anon'); await db.query("select set_config('request.jwt.claim.sub','',false)");
    try { return await db.query(sql, args); } finally { await db.exec('reset role'); }
  }
  const catalog = page => anon('select public.booking_catalog($1) c', [page]);
  const slots = (page, emp = a.emp, svc = a.svc, date = day) => anon('select * from public.booking_slots($1,$2,$3,$4)', [page, emp, svc, date]);
  const submit = (page, id, minute = 600, phone = '+905551112233', extra = {}) => anon('select public.submit_booking_request($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id', [id, page, extra.emp ?? a.emp, extra.svc ?? a.svc, day, minute, extra.name ?? 'Online müşteri', phone, extra.price ?? 50000, 30]);
  const review = (id, approve = true, contact = true, f = a) => asUser(f.owner, 'select public.review_booking_request($1,$2,$3,$4)', [id, f.org, approve, contact]);
  let page, req;
  try {
    await t.test('only owners publish and public sees only explicit catalog projection', async () => {
      const args = [a.org, a.loc, false, 0];
      await assert.rejects(asUser(a.worker, 'select public.save_booking_page($1,$2,$3,$4)', args), {code: '42501'});
      await assert.rejects(asUser(b.owner, 'select public.save_booking_page($1,$2,$3,$4)', args), {code: '42501'});
      page = (await asUser(a.owner, 'select public.save_booking_page($1,$2,$3,$4) id', args)).rows[0].id;
      assert.equal((await catalog(page)).rows[0].c, null);
      await asUser(a.owner, 'select public.save_booking_page($1,$2,true,1)', [a.org, a.loc]);
      const c = (await catalog(page)).rows[0].c;
      assert.equal(c.services.length, 1); assert.equal(c.services[0].price, 50000);
      assert.deepEqual(Object.keys(c).sort(), ['location', 'name', 'services']);
      assert.doesNotMatch(JSON.stringify(c), /phone|customer|organization_id|5000000000/);
      assert.equal((await catalog(randomUUID())).rows[0].c, null);
      for (const table of ['customers', 'appointments', 'booking_requests', 'booking_pages']) await assert.rejects(anon(`select * from public.${table}`), {code: '42501'});
      await assert.rejects(anon('select * from private.booking_working_intervals($1,$2,$3,$4)', [a.org, a.loc, a.emp, day]), {code: '42501'});
    });
    await t.test('availability follows working hours, breaks, blocks and occupied slots', async () => {
      const baseline = await slots(page); assert.ok(baseline.rows.length > 0);
      assert.equal((await slots(page, b.emp)).rows.length, 0); assert.equal((await slots(page, a.emp, b.svc)).rows.length, 0);
      assert.equal((await slots(page, a.emp, a.svc, '2090-01-01')).rows.length, 0);
      const minute = row => {const d = new Date(row.start_at); return ((d.getUTCHours() + 3) % 24) * 60 + d.getUTCMinutes();};
      assert.equal(baseline.rows.some(row => minute(row) === 720), false);
      await asUser(a.owner, "select public.save_time_block($1,$2,$3,$4,$5,660,690,'meal',true,0)", [randomUUID(), a.org, a.loc, a.emp, day]);
      const booking = randomUUID(); await book(a, booking, 840, 0, day);
      const available = (await slots(page)).rows.map(minute);
      assert.equal(available.includes(660), false); assert.equal(available.includes(645), false);
      assert.equal(available.includes(840), false); assert.equal(available.includes(870), true);
    });
    await t.test('submitting creates no appointment/customer and exact retry is idempotent', async () => {
      req = randomUUID();
      const before = (await db.query('select count(*)::int n from public.appointments')).rows[0].n;
      assert.equal((await submit(page, req)).rows[0].id, req);
      assert.equal((await submit(page, req)).rows[0].id, req);
      assert.equal((await db.query('select count(*)::int n from public.booking_requests')).rows[0].n, 1);
      assert.equal((await db.query('select count(*)::int n from public.appointments')).rows[0].n, before);
      assert.equal((await db.query('select count(*)::int n from public.customers where phone=$1', ['+905551112233'])).rows[0].n, 0);
      await assert.rejects(submit(page, req, 615), {code: '40001'});
      await assert.rejects(submit(page, randomUUID(), 600, '+905551112233', {emp: b.emp}), {code: '23P01'});
      await assert.rejects(submit(page, randomUUID(), 600, '+905551112233', {price: 1}), {code: '40001'});
      assert.equal((await asUser(b.owner, 'select * from public.booking_requests')).rows.length, 0);
      assert.equal((await asUser(a.worker, 'select * from public.booking_requests')).rows.length, 0);
      await assert.rejects(review(req, true, true, b), {code: '42501'});
      await assert.rejects(review(req, true, false), {code: '22023'});
    });
    await t.test('approval creates one appointment and retry cannot duplicate it', async () => {
      await review(req); await review(req);
      const row = (await db.query('select * from public.booking_requests where id=$1', [req])).rows[0];
      assert.equal(row.status, 'approved'); assert.ok(row.appointment_id);
      const appt = (await db.query('select * from public.appointments where id=$1', [row.appointment_id])).rows[0];
      assert.equal(appt.source, 'online'); assert.equal(appt.organization_id, a.org);
      await assert.rejects(review(req, false), {code: '40001'});
      assert.equal((await db.query('select count(*)::int n from public.transactions')).rows[0].n, 0);
    });
    await t.test('competing requests reserve no slot; second approval rolls back customer and audit', async () => {
      const first = randomUUID(), second = randomUUID();
      await submit(page, first, 900, '+905551112234'); await submit(page, second, 900, '+905551112235');
      await review(first);
      await assert.rejects(review(second), {code: '23P01'});
      assert.equal((await db.query('select count(*)::int n from public.customers where phone=$1', ['+905551112235'])).rows[0].n, 0);
      assert.equal((await db.query('select status from public.booking_requests where id=$1', [second])).rows[0].status, 'pending');
      await review(second, false); await review(second, false);
    });
    await t.test('existing customer identity is preserved; stale prices and expired requests cannot be approved', async () => {
      const existing = randomUUID(); await submit(page, existing, 960, '+905000000000', {name: 'Different submitted name'}); await review(existing);
      assert.equal((await db.query('select name from public.customers where id=$1', [a.customer])).rows[0].name, 'Test müşteri');
      const stale = randomUUID(); await submit(page, stale, 1020, '+905551112236');
      await db.query('update public.services set price_kurus=60000 where id=$1', [a.svc]);
      await assert.rejects(review(stale), {code: '40001'});
      await db.query('update public.services set price_kurus=50000 where id=$1', [a.svc]);
      await db.query("update public.booking_requests set created_at=now()-interval '2 days' where id=$1", [stale]);
      await assert.rejects(review(stale), {code: '22023'}); await review(stale, false);
    });
    await t.test('public per-phone cap is database enforced and closing prevents new reads/writes', async () => {
      for (let i = 0; i < 3; i++) await submit(page, randomUUID(), 570, '+905551119999');
      await assert.rejects(submit(page, randomUUID(), 570, '+905551119999'), {code: 'P0001'});
      await asUser(a.owner, 'select public.save_booking_page($1,$2,false,2)', [a.org, a.loc]);
      assert.equal((await catalog(page)).rows[0].c, null); assert.equal((await slots(page)).rows.length, 0);
      await assert.rejects(submit(page, randomUUID(), 570), {code: '42501'});
    });
  } finally { await db.close(); }
});
