import { Buffer } from "node:buffer";

export function parseSupabaseEnv(values) {
  const urlValue = values.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!urlValue && !key) return null;
  if (!urlValue || !key) throw new Error("Supabase URL ve publishable anahtarı birlikte tanımlanmalıdır.");
  const url = new URL(urlValue);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((!local && url.protocol !== "https:") || !["http:", "https:"].includes(url.protocol)
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Supabase adresi geçerli ve güvenli bir origin olmalıdır.");
  }
  let publicKey = /^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
  if (!publicKey && key.split(".").length === 3) {
    try { publicKey = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "anon"; }
    catch { publicKey = false; }
  }
  if (!publicKey) throw new Error("Yalnızca publishable veya anon anahtarı kullanılabilir; secret/service-role anahtarı yasaktır.");
  return Object.freeze({ url: url.origin, key });
}
