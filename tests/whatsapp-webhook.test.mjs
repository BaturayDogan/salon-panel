/* global Request */
import {Buffer} from "node:buffer";
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {webhookHandlers,extractMessages,verifySignature} from '../src/server/whatsapp/webhook.mjs';
const secret='test-app-secret-123456789',token='test-verify-token-12345678901234567890';
const message={from:'905551112233',id:'wamid.test',timestamp:'1791378000',type:'text',text:{body:'Yarın müsait mi?'}};
const payload=(messages=[message])=>({object:'whatsapp_business_account',entry:[{id:'100',changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:'200'},messages}}]}]});
const signed=(body=JSON.stringify(payload()),key=secret)=>new Request('http://localhost/api/webhooks/whatsapp',{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',key).update(body).digest('hex')}});
function app(store=async()=>{},extra={}){return webhookHandlers({enabled:true,verifyToken:token,appSecret:secret,store,...extra});}
test('WhatsApp handshake requires configured token and exact subscribe mode',async()=>{
 const url='http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.challenge=123&hub.verify_token=';
 const good=await app().GET(new Request(url+token));assert.equal(good.status,200);assert.equal(await good.text(),'123');
 assert.equal((await app().GET(new Request(url+'bad'))).status,403);
 assert.equal((await app(undefined,{enabled:false}).GET(new Request(url+token))).status,503);
});
test('WhatsApp validates original raw bytes and refuses spoofed signatures before store',async()=>{
 let calls=0;const handler=app(async()=>{calls++;});
 assert.equal((await handler.POST(signed(undefined,'wrong'))).status,401);
 assert.equal(verifySignature(Buffer.from('{} '),'sha256='+createHmac('sha256',secret).update('{}').digest('hex'),secret),false);
 assert.equal((await handler.POST(new Request('http://localhost',{method:'POST',body:'{}'}))).status,401);assert.equal(calls,0);
});
test('WhatsApp acknowledges messages only after storage and retries on failure',async()=>{
 let captured;const handler=app(async messages=>{captured=messages;});assert.equal((await handler.POST(signed())).status,200);
 assert.equal(captured[0].phone_number_id,'200');assert.equal(captured[0].sender,message.from);assert.equal(captured[0].body,message.text.body);
 assert.equal((await app(async()=>{throw Error('database secret must not leak');}).POST(signed())).status,503);
 const failing=await app(async()=>{throw Error('secret');}).POST(signed());assert.doesNotMatch(await failing.text(),/secret/);
});
test('WhatsApp parses every entry, strips unrelated fields, ignores delivery notifications',async()=>{
 const p=payload();p.entry.push({...p.entry[0],id:'101'});p.entry[0].changes[0].value.organization_id='untrusted';
 const result=extractMessages(p);assert.equal(result.length,2);assert.equal(result[1].waba_id,'101');assert.equal(result[0].organization_id,undefined);
 const status=payload();delete status.entry[0].changes[0].value.messages;status.entry[0].changes[0].value.statuses=[{status:'delivered'}];
 assert.deepEqual(extractMessages(status),[]);
 let calls=0;assert.equal((await app(async()=>{calls++;}).POST(signed(JSON.stringify(status)))).status,200);assert.equal(calls,0);
 const media=extractMessages(payload([{...message,type:'image',image:{id:'not-stored'}}]));assert.equal(media[0].body,null);assert.equal(media[0].image,undefined);
});
test('WhatsApp bounds payloads, rejects malformed messages and disabled requests',async()=>{
 for(const body of ['{',JSON.stringify(payload([{...message,from:'invalid'}])),JSON.stringify(payload(Array(101).fill(message))),JSON.stringify(payload([{...message,text:{body:'x'.repeat(4097)}}]))])assert.equal((await app().POST(signed(body))).status,400);
 assert.equal((await app().POST(signed('x'.repeat(1024*1024+1)))).status,413);
 assert.equal((await app(undefined,{enabled:false}).POST(signed())).status,503);
});
