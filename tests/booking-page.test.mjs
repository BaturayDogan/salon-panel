import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import Module, {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as validation from '../src/lib/validation.mjs';
import * as dates from '../src/features/appointments/validation.mjs';
import * as hours from '../src/features/hours/validation.mjs';
const require = createRequire(import.meta.url);
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function pageFixture({missing = false, error = null, ownerPage = false, role = 'owner', request = null} = {}) {
  const calls = [];
  const client = {
    async rpc(name, args) {
      calls.push({name, args});
      return {data: missing ? null : name === 'booking_catalog' ? {name: 'Örnek salon', location: 'Merkez', services: [{id, name: 'Kesim', price: 50000, duration: 30, employees: [{id, name: 'Deniz'}]}]} : [{start_at: '2026-10-11T10:00:00Z'}], error};
    },
    from(table) {
      const filters = {};
      const q = {select() {return q;}, eq(key, value) {filters[key] = value; return q;}, order() {return q;}, range() {return q;}, then(done) {
        calls.push({table, filters}); return Promise.resolve({data: table === 'booking_requests' && request ? [request] : [], count: request ? 1 : 0, error}).then(done);
      }}; return q;
    },
  };
  const file = resolve(ownerPage ? 'src/app/workspace/[organizationId]/booking/page.tsx' : 'src/app/book/[pageId]/page.tsx');
  const mod = new Module(file); mod.filename = file;
  mod.require = name => {
    if (name === '@/server/booking/public-client') return {publicBookingClient: () => client};
    if (name === '@/lib/validation.mjs') return validation;
    if (name === '@/features/appointments/validation.mjs') return dates;
    if (name === '@/features/hours/validation.mjs') return hours;
    if (name === '@/features/booking/forms') return {BookingRequestForm: props => React.createElement('div', {'data-page': props.page}, 'Talep formu'), BookingPageForm: () => null, BookingReviewForm: props => React.createElement('div', {'data-whatsapp': String(props.whatsapp)}, 'Talep onayı')};
    if (name === '@/server/auth/session') return {requireMembership: async () => ({supabase: client, membership: {role}})};
    if (name === '@/server/env') return {env: {appUrl: 'http://127.0.0.1:3000'}};
    if (name === '@/server/auth/actions') return {logout: () => {}};
    if (name === '@/features/catalog/workspace-nav') return {WorkspaceNav: () => null};
    if (name === 'next/link') return {__esModule: true, default: ({children, ...props}) => React.createElement('a', props, children)};
    if (name === 'next/navigation') return {notFound: () => {throw Error('404');}};
    return require(name);
  };
  mod._compile(ts.transpileModule(readFileSync(file, 'utf8'), {compilerOptions: {jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText, file);
  return {calls, render: async (pageId = id) => renderToStaticMarkup(await mod.exports.default({params: Promise.resolve({pageId, organizationId: id}), searchParams: Promise.resolve({})}))};
}

test('public page only calls narrow public RPCs and explains that request needs approval', async () => {
  const f = pageFixture(); const html = await f.render();
  assert.match(html, /Örnek salon/); assert.match(html, /İşletme onaylı/); assert.match(html, /kesinleşmesi için işletme onayı gerekir/);
  assert.deepEqual(f.calls.map(c => c.name), ['booking_catalog', 'booking_slots']);
  for (const c of f.calls) assert.equal(c.args.p_page_id, id);
});
test('public page fails closed on unpublished or invalid links and reports read errors', async () => {
  const invalid = pageFixture(); await assert.rejects(invalid.render('invalid'), /404/); assert.equal(invalid.calls.length, 0);
  const missing = pageFixture({missing: true}); await assert.rejects(missing.render(), /404/); assert.equal(missing.calls.length, 1);
  await assert.rejects(pageFixture({error: {code: '57014'}}).render(), /şu anda açılamıyor/);
});
test('online management does no reads for employees and scopes every owner read', async () => {
  for (const role of ['employee', 'manager']) {
    const f = pageFixture({ownerPage: true, role}); assert.match(await f.render(), /işletme sahibine açık/); assert.equal(f.calls.length, 0);
  }
  const owner = pageFixture({ownerPage: true}); await owner.render();
  assert.equal(owner.calls.length, 3); for (const call of owner.calls) assert.equal(call.filters.organization_id, id);
  assert.match(await pageFixture({ownerPage: true, error: {code: 'PGRST205'}}).render(), /kurulumu bekleniyor/);
  await assert.rejects(pageFixture({ownerPage: true, error: {code: '42501'}}).render());
});


test('owner list distinguishes WhatsApp source and pending provider acceptance from delivery', async () => {
 const request={id,source:'whatsapp',customer_name:'Örnek',phone:'+905551112233',service_name:'Kesim',price_kurus:50000,duration_minutes:30,start_at:'2090-01-01T10:00:00Z',created_at:new Date().toISOString(),status:'pending',employees:{name:'Deniz'},whatsapp_outbox:[{event:'pending',state:'accepted'}]};
 const html=await pageFixture({ownerPage:true,request}).render();
 assert.match(html,/WhatsApp/);assert.match(html,/Meta kabul etti; teslim bilgisi henüz yok/);assert.match(html,/data-whatsapp="true"/);
 const web=await pageFixture({ownerPage:true,request:{...request,source:'web',whatsapp_outbox:[]}}).render();assert.match(web,/data-whatsapp="false"/);assert.doesNotMatch(web,/Meta kabul etti/);
});
