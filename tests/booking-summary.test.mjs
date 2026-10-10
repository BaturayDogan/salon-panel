import test from 'node:test';
import {setImmediate} from 'node:timers';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import Module from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
import {validUUID} from '../src/lib/validation.mjs';
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function fixture({role = 'owner', user = {id: 'user', email_confirmed_at: 'yes'}, error = null} = {}) {
  const calls = [];
  const client = {auth: {getUser: async () => ({data: {user}})}, from(table) {
    const call = {table, filters: {}, selected: ''}; calls.push(call);
    const q = {select(s) {call.selected = s; return q;}, eq(k,v) {call.filters[k] = v; return q;}, lte(k,v) {call.cutoff = {[k]:v}; return q;}, not() {return q;}, order() {return q;}, limit() {return q;}, maybeSingle: async () => ({data: {role}}), then(done) {return Promise.resolve({data: [], count: 3, error}).then(done);}};
    return q;
  }};
  const file = resolve('src/app/api/workspace/[organizationId]/booking-summary/route.ts');
  const mod = new Module(file);
  mod.require = name => name === '@/lib/supabase/server' ? {createSupabaseClient: async () => client} : {validUUID};
  mod._compile(ts.transpileModule(readFileSync(file,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,file);
  return {calls, get: (org = id) => mod.exports.GET(new globalThis.Request('http://localhost'), {params:Promise.resolve({organizationId:org})})};
}
test('booking summary requires verified owner membership before reading requests', async () => {
  for (const options of [{user:null}, {user:{id:'u'}}, {role:'employee'}, {role:'manager'}]) {
    const f=fixture(options); const response=await f.get();
    assert.ok([401,403].includes(response.status)); assert.equal(f.calls.filter(c=>c.table==='booking_requests').length,0);
  }
  const f=fixture(); assert.equal((await f.get('invalid')).status,404); assert.equal(f.calls.length,0);
});
test('booking summary scopes reads, returns no personal data and does not cache errors or counts', async () => {
  const f=fixture(); const response=await f.get(); const body=await response.json();
  assert.equal(body.count,3); assert.equal(response.headers.get('cache-control'),'private, no-store');
  for (const call of f.calls) assert.equal(call.filters.organization_id,id);
  assert.equal(f.calls[0].filters.user_id,'user'); assert.equal(f.calls[0].filters.active,true);
  assert.equal(f.calls[1].filters.status,'pending');
  for(const call of f.calls) assert.doesNotMatch(call.selected,/phone|customer_name/);
  const failure=await fixture({error:{code:'57014'}}).get(); assert.equal(failure.status,503); assert.deepEqual(await failure.json(),{});
});

test('indicator refreshes only changed booking lists, polls on focus, pauses hidden tabs and cleans up', async () => {
  const file=resolve('src/features/booking/request-indicator.tsx');
  const mod=new Module(file); let effect, cleanup, tick, refreshes=0, fetches=0, revision='a';
  const events=new Map(); const old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval};
  const target={hidden:false,addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k)};
  globalThis.window=target; globalThis.document=target;
  globalThis.setInterval=f=>{tick=f;return 99;}; let cleared=false;
  globalThis.clearInterval=id=>{if(id===99)cleared=true;};
  globalThis.fetch=async()=>{fetches++;return {ok:true,status:200,json:async()=>({count:2,overdue:0,revision})};};
  mod.require=name=>name==='react'?{useEffect:f=>{effect=f;},useState:()=>[null,()=>{}]}:name==='next/navigation'?{useRouter:()=>({refresh:()=>refreshes++})}:{jsx:()=>null,jsxs:()=>null};
  try {
    mod._compile(ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
    const flush=()=>new Promise(resolve=>setImmediate(resolve));
    mod.exports.useBookingRequestSummary({organizationId:id,active:true}); cleanup=effect(); await flush();
    assert.equal(refreshes,1); tick(); await flush(); assert.equal(refreshes,1);
    revision='b'; events.get('focus')(); await flush(); assert.equal(refreshes,2);
    target.hidden=true; const before=fetches; tick(); await flush(); assert.equal(fetches,before);
    cleanup(); cleanup=null; assert.equal(cleared,true); assert.equal(events.size,0);
    target.hidden=false; refreshes=0;
    mod.exports.useBookingRequestSummary({organizationId:id,active:false}); cleanup=effect(); await flush();
    revision='c'; tick(); await flush(); assert.equal(refreshes,0);
  } finally {cleanup?.(); Object.assign(globalThis,old);}
});


test('overdue count includes only pending requests at least five minutes old in the owner tenant', async () => {
 const before=Date.now();const f=fixture();const response=await f.get();const body=await response.json();const after=Date.now();
 assert.equal(body.overdue,3);
 const call=f.calls.find(c=>c.cutoff);assert.equal(call.table,'booking_requests');assert.equal(call.filters.status,'pending');assert.equal(call.filters.organization_id,id);
 const cutoff=Date.parse(call.cutoff.created_at);assert.ok(cutoff>=before-300000 && cutoff<=after-300000);
});

test('overdue banner hides without overdue requests, links to pending and marks stale data', () => {
 const file=resolve('src/features/booking/request-indicator.tsx');const mod=new Module(file);
 mod.require=name=>name==='next/link'?{__esModule:true,default:({children,...props})=>React.createElement('a',props,children)}:name==='next/navigation'?{}:require(name);
 mod._compile(ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
 const render=summary=>renderToStaticMarkup(React.createElement(mod.exports.BookingRequestAlert,{summary,organizationId:id}));
 assert.equal(render(null),'');assert.equal(render({organizationId:id,count:2,overdue:0,stale:false}),'');
 assert.equal(render({organizationId:'different',count:2,overdue:2,stale:false}),'');
 const summary={organizationId:id,count:3,overdue:2,stale:false};const html=render(summary);
 assert.match(html,/2 randevu talebi en az 5 dakikadır/);assert.match(html,/booking\?status=pending/);
 assert.match(render({...summary,stale:true}),/bilgi güncel olmayabilir/);
 assert.equal(render({...summary,count:0,overdue:0}),'');
});
