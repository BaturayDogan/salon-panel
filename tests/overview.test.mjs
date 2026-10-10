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
const require=createRequire(import.meta.url);

async function overview({role='owner',queryError=null,financeError=null,count=3,authError=false}={}) {
 const calls=[],org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const supabase={from(table){const filters={};let head=false;const query={
  select(fields,options){head=options?.head;return query;},
  eq(key,value){filters[key]=value;return query;},gte(){return query;},lt(){return query;},gt(){return query;},order(){return query;},limit(){return query;},maybeSingle(){return query;},
  then(done){calls.push({table,filters});return Promise.resolve({error:table==='appointments'?queryError:null,count:head?count:null,data:table==='organizations'?{name:'Test salon'}:[]}).then(done);}
 };return query;},rpc(name,args){calls.push({rpc:name,args});return Promise.resolve({error:financeError,data:{total_kurus:45050,count:1,methods:[],employees:[],services:[]}});}};
 const file=resolve('src/app/workspace/[organizationId]/page.tsx'),mod=new Module(file);
 mod.filename=file;mod.require=id=>{
  if(id==='@/server/auth/session')return {requireMembership:async()=>{if(authError)throw Error('unauthorized');return {supabase,membership:{role}};}};
  if(id==='@/features/catalog/workspace-nav')return {WorkspaceNav:()=>null};
  if(id==='@/server/auth/actions')return {logout:()=>{}};
  if(id==='@/features/appointments/validation.mjs')return dates;
  if(id==='@/features/payments/validation.mjs')return payments;
  if(id==='next/link')return {__esModule:true,default:({children,...props})=>React.createElement('a',props,children)};
  if(id==='next/navigation')return {notFound:()=>{throw Error('404');}};
  return require(id);
 };
 mod._compile(ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
 const render=async()=>renderToStaticMarkup(await mod.exports.default({params:Promise.resolve({organizationId:org})}));
 return {render,calls,org};
}

test('overview owner reads scoped financial reports and exact appointment counts',async()=>{
 const {render,calls,org}=await overview();const html=await render();
 assert.match(html,/450,50/);assert.match(html,/Yaklaşan randevu yok/);
 assert.equal(calls.filter(x=>x.rpc).length,2);
 for(const call of calls)assert.equal(call.rpc?call.args.p_organization_id:call.filters[call.table==='organizations'?'id':'organization_id'],org);
});
test('overview employee and manager never request or render financial reports',async()=>{
 for(const role of ['employee','manager']){
  const {render,calls}=await overview({role});const html=await render();
  assert.equal(calls.filter(x=>x.rpc).length,0);assert.doesNotMatch(html,/İşletmenin hasılatı|450,50/);
 }
});
test('overview authentication failure prevents all data reads',async()=>{
 const {render,calls}=await overview({authError:true});await assert.rejects(render,/unauthorized/);assert.equal(calls.length,0);
});
test('overview does not show failed or missing counts as a successful zero',async()=>{
 for(const options of [{queryError:{code:'42501'}},{count:null},{financeError:{code:'57014'}}]){
  const {render}=await overview(options);await assert.rejects(render);
 }
});
test('overview distinguishes missing schema from empty data',async()=>{
 const {render}=await overview({queryError:{code:'PGRST205'},financeError:{code:'PGRST202'}});const html=await render();
 assert.match(html,/Takvim kurulumu bekleniyor/);assert.match(html,/Tahsilat kurulumu bekleniyor/);assert.doesNotMatch(html,/450,50/);
});
