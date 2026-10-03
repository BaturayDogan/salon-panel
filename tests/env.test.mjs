import test from "node:test";
import assert from "node:assert/strict";
import { parsePublicEnv } from "../src/lib/env/public.mjs";

test("yalnızca izin verilen public değerleri döndürür", () => {
  const result = parsePublicEnv({ OPENAI_API_KEY: "test-secret", NEXT_PUBLIC_APP_NAME: " Salon " });
  assert.deepEqual(result, { appName: "Salon", appUrl: "http://localhost:3000" });
  assert.ok(Object.isFrozen(result));
});
test("kimlik bilgisi, script URL, uzak HTTP ve geçersiz adres reddedilir", () => {
  for (const value of ["javascript:alert(1)", "http://example.com", "https://user:pass@example.com", "broken", "https://example.com/path", "https://example.com?token=x"]) {
    assert.throws(() => parsePublicEnv({ NEXT_PUBLIC_APP_URL: value }));
  }
});
test("HTTPS ve yerel geliştirme adresi kabul edilir", () => {
  for (const value of ["https://example.com", "http://localhost:3001", "http://127.0.0.1:3000"]) {
    assert.equal(parsePublicEnv({ NEXT_PUBLIC_APP_URL: value }).appUrl, value);
  }
});
test("boş veya aşırı uzun uygulama adı reddedilir", () => {
  for (const value of [" ", "x".repeat(61)]) assert.throws(() => parsePublicEnv({ NEXT_PUBLIC_APP_NAME: value }));
});
