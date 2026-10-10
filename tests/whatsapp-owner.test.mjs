import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import Module, {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as cloud from '../src/server/whatsapp/cloud-client.mjs';
const require = createRequire(import.meta.url);
const org = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const incoming = {organization_id: org, channel_id: id, sender: '905551112233', message_id: 'wamid.fixture', sent_at: new Date().toISOString()};
const channel = {id, organization_id: org, waba_id: '100', phone_number_id: '200', active: true};

function fixture({role = 'owner', authError = false, missing = false, error = null, page = false} = {}) {
  const calls = [];
  const supabase = {from(table) {
    const filters = {};
    const q = {select() {return q;}, eq(key, value) {filters[key] = value; return q;}, order() {return q;}, limit() {return q;}, maybeSingle() {return q;},
      then(done) {
        calls.push({table, filters});
        const data = missing ? null : table === 'whatsapp_inbox' ? incoming : channel;
        return Promise.resolve({data: page ? table === 'whatsapp_inbox' ? [] : [channel] : data, error}).then(done);
      }};
    return q;
  }};
  const file = resolve(page ? 'src/app/workspace/[organizationId]/whatsapp/page.tsx' : 'src/server/whatsapp/reply-preview.ts');
  const mod = new Module(file);
  mod.filename = file;
  mod.require = name => {
    if (name === 'server-only') return {};
    if (name === '@/server/auth/session') return {requireMembership: async () => {
      if (authError) throw Error('unauthorized'); return {supabase, membership: {role}};
    }};
    if (name === './cloud-client.mjs') return cloud;
    if (name === '@/server/whatsapp/readiness') return {whatsappReadiness: () => ({label: 'Bağlantı bilgileri hazır · Canlı test gerekli'})};
    if (name === '@/features/catalog/workspace-nav') return {WorkspaceNav: () => null};
    if (name === '@/server/auth/actions') return {logout: () => {}};
    if (name === 'next/link') return {__esModule: true, default: ({children, ...props}) => React.createElement('a', props, children)};
    return require(name);
  };
  mod._compile(ts.transpileModule(readFileSync(file, 'utf8'), {compilerOptions: {jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText, file);
  return {calls, preview: (messageId = id) => mod.exports.ownerReplyPreview(org, messageId, 'Merhaba'),
    render: async () => renderToStaticMarkup(await mod.exports.default({params: Promise.resolve({organizationId: org})}))};
}

test('owner reply preparation denies other roles and invalid identifiers before reading', async () => {
  for (const options of [{role: 'employee'}, {role: 'manager'}, {authError: true}]) {
    const f = fixture(options); await assert.rejects(f.preview()); assert.equal(f.calls.length, 0);
  }
  const f = fixture(); await assert.rejects(f.preview('invalid')); assert.equal(f.calls.length, 0);
});

test('owner reply reads both rows under tenant scope and derives recipient from storage', async () => {
  const f = fixture(); const body = await f.preview();
  assert.equal(body.to, incoming.sender);
  assert.equal(f.calls.length, 2);
  for (const call of f.calls) assert.equal(call.filters.organization_id, org);
  assert.equal(f.calls[0].filters.id, id); assert.equal(f.calls[1].filters.id, incoming.channel_id);
  for (const options of [{missing: true}, {error: {code: '42501'}}]) {
    const unavailable = fixture(options); await assert.rejects(unavailable.preview(), /message_unavailable/);
    assert.equal(unavailable.calls.length, 1);
  }
});

test('WhatsApp page explains shop-owned setup without showing a fake connected state', async () => {
  const f = fixture({page: true}); const html = await f.render();
  assert.match(html, /İşletmenize ait hesapla kurulum/);
  assert.match(html, /Canlı test gerekli/);
  assert.match(html, /Otomatik yanıt ve randevu asistanı kapalıdır/);
  for (const call of f.calls) assert.equal(call.filters.organization_id, org);
});

test('WhatsApp page is owner-only and errors do not become empty success', async () => {
  for (const role of ['employee', 'manager']) {
    const f = fixture({page: true, role}); const html = await f.render();
    assert.match(html, /Bu bölüm işletme sahibine açık/); assert.equal(f.calls.length, 0);
    assert.doesNotMatch(html, /Numara kimliği/);
  }
  const denied = fixture({page: true, authError: true}); await assert.rejects(denied.render()); assert.equal(denied.calls.length, 0);
  await assert.rejects(fixture({page: true, error: {code: '42501'}}).render());
  const missing = await fixture({page: true, error: {code: 'PGRST205'}}).render();
  assert.match(missing, /Veritabanı kurulumu bekleniyor/); assert.doesNotMatch(missing, /Numara kimliği/);
});
