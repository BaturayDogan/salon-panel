/** Only explicitly selected public values are returned. Never spread process.env. */
export function parsePublicEnv(values) {
  const name = (values.NEXT_PUBLIC_APP_NAME ?? "Salon").trim();
  if (!name || name.length > 60) throw new Error("Uygulama adı 1–60 karakter olmalıdır.");
  let url;
  try { url = new URL(values.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"); }
  catch { throw new Error("Uygulama adresi geçerli bir URL olmalıdır."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Uygulama adresi kimlik bilgisi içermeyen bir HTTP(S) adresi olmalıdır.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!local && url.protocol !== "https:") throw new Error("Uzak uygulama adresi HTTPS kullanmalıdır.");
  if (url.pathname !== "/" || url.search || url.hash) throw new Error("Uygulama adresi yalnızca origin içermelidir.");
  return Object.freeze({ appName: name, appUrl: url.origin });
}
