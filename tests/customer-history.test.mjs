import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import Module, {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as dates from '../src/features/appointments/validation.mjs';
import * as payments from '../src/features/payments/validation.mjs';
import * as validation from '../src/lib/validation.mjs';
const require=createRequire(import.meta.url);
async function fixture({role='owner',missing=false,page,queryError=null,count=21,customerId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}={}) {
 const calls=[],org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const entry={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',location_id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',service_name:'Saç kesimi',start_at:'2026-10-03T22:30:00Z',end_at:'2026-10-03T23:00:00Z',status:'completed',employees:{name:'Örnek çalışan',locations:{name:'Merkez'}}};
 const supabase={from(table){const filters={},orders=[];let slice,columns;const query={
  select(fields){columns=fields;return query;},eq(k,v){filters[k]=v;return query;},gt(k,v){filters[k]={gt:v};return query;},order(k,v){orders.push([k,v]);return query;},range(a,b){slice=[a,b];return query;},limit(n){slice=[0,n-1];return query;},maybeSingle(){return query;},
  then(done){calls.push({table,filters,orders,slice,columns});return Promise.resolve({error:table==='appointments'?queryError:null,count:filters.status==='completed'?2:count,data:table==='customers'?(missing?null:{id:customerId,name:'Test müşteri',phone:'+905550000000',active:true}):filters.status==='confirmed'?[]:[entry]}).then(done);}
 };return query;}};
 const file=resolve('src/app/workspace/[organizationId]/customers/[customerId]/page.tsx'),mod=new Module(file);
 mod.filename=file;mod.require=id=>{
  if(id==='@/server/auth/session')return {requireMembership:async()=>({supabase,membership:{role}})};
  if(id==='@/features/catalog/workspace-nav')return {WorkspaceNav:()=>null};
  if(id==='@/server/auth/actions')return {logout:()=>{}};
  if(id==='@/features/appointments/validation.mjs')return dates;
  if(id==='@/features/payments/validation.mjs')return payments;
  if(id==='@/lib/validation.mjs')return validation;
  if(id==='next/link')return {__esModule:true,default:({children,...props})=>React.createElement('a',props,children)};
  if(id==='next/navigation')return {notFound:()=>{throw Error('404');}};
  return require(id);
 };
 mod._compile(ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
 return {calls,org,customerId,render:async()=>renderToStaticMarkup(await mod.exports.default({params:Promise.resolve({organizationId:org,customerId}),searchParams:Promise.resolve({page})}))};
}
test('customer history requires owner before reading personal data',async()=>{
 for(const role of ['employee','manager']){const {render,calls}=await fixture({role});await assert.rejects(render,/404/);assert.equal(calls.length,0);}
});
test('customer history rejects malformed identifiers/pages without data reads',async()=>{
 for(const options of [{customerId:'invalid'},{page:'0'},{page:'1.5'},{page:'1e2'},{page:'100001'}]){const {render,calls}=await fixture(options);await assert.rejects(render,/404/);assert.equal(calls.length,0);}
});
test('foreign or missing customer cannot trigger appointment reads',async()=>{
 const {render,calls}=await fixture({missing:true});await assert.rejects(render,/404/);assert.deepEqual(calls.map(x=>x.table),['customers']);
});
test('history scopes every appointment by tenant and customer, paginates and formats Istanbul date',async()=>{
 const {render,calls,org,customerId}=await fixture({page:'2'});const html=await render();assert.match(html,/Sayfa 2/);assert.match(html,/4 Eki 2026/);assert.match(html,/01:30/);
 for(const call of calls){assert.equal(call.filters.organization_id,org);assert.equal(call.filters[call.table==='customers'?'id':'customer_id'],customerId);}
 const history=calls.find(x=>x.table==='appointments'&&!x.filters.status);assert.deepEqual(history.slice,[20,39]);
 assert.equal(calls.filter(x=>x.filters.status==='completed').length,2);
 assert.ok(calls.filter(x=>x.table==='appointments'&&!x.filters.status).every(x=>x.columns.includes('employees(name,locations(name))')));
});
test('history distinguishes read failures and out of bounds pagination',async()=>{
 for(const options of [{queryError:{code:'42501'}},{count:null},{page:'3'}]){const {render}=await fixture(options);await assert.rejects(render);}
 const {render}=await fixture({queryError:{code:'PGRST205'}});assert.match(await render(),/kurulum bekliyor/);
});
