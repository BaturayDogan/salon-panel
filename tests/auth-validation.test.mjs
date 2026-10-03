import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { parseSupabaseEnv } from "../src/lib/env/supabase.mjs";
import { validEmail, validName, validPassword, validUUID } from "../src/lib/validation.mjs";
const url = "https://example.supabase.co";
const key = "sb_publishable_example";
test("missing connection is explicit; partial config fails closed",()=>{
  assert.equal(parseSupabaseEnv({}),null);
  assert.throws(()=>parseSupabaseEnv({NEXT_PUBLIC_SUPABASE_URL:url}));
});
test("public config rejects secret and service-role keys",()=>{
  const jwt=role=>`header.${Buffer.from(JSON.stringify({role})).toString("base64url")}.signature`;
  for(const value of ["sb_secret_hidden",jwt("service_role"),"arbitrary"]){
    assert.throws(()=>parseSupabaseEnv({NEXT_PUBLIC_SUPABASE_URL:url,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:value}));
  }
  for(const value of [key,jwt("anon")]) assert.equal(parseSupabaseEnv({NEXT_PUBLIC_SUPABASE_URL:url,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:value}).key,value);
});
test("Supabase config rejects unsafe URL variants",()=>{
  for(const value of ["http://example.com","https://u:p@example.com","https://example.com?secret=x","javascript:alert(1)"]){
    assert.throws(()=>parseSupabaseEnv({NEXT_PUBLIC_SUPABASE_URL:value,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key}));
  }
});
test("auth and onboarding inputs have explicit type and size boundaries",()=>{
  assert.equal(validEmail("user@example.com"),true);assert.equal(validEmail("not-an-email"),false);
  assert.equal(validPassword("short"),false);assert.equal(validPassword("x".repeat(129)),false);assert.equal(validPassword("x".repeat(12)),true);
  assert.equal(validName("  "),false);assert.equal(validName("x".repeat(101)),false);assert.equal(validName(" Salon "),true);
  assert.equal(validUUID("00000000-0000-4000-8000-000000000001"),true);assert.equal(validUUID("../another-tenant"),false);
});
