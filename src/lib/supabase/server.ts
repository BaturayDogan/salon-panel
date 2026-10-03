import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "@/server/env";
import { env } from "@/server/env";

export async function createSupabaseClient() {
  if (!supabaseConfig) throw new Error("Supabase bağlantısı henüz yapılandırılmadı.");
  const store = await cookies();
  return createServerClient(supabaseConfig.url, supabaseConfig.key, {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: env.appUrl.startsWith("https:") },
    cookies: {
      getAll: () => store.getAll(),
      setAll: values => {
        try { values.forEach(({ name, value, options }) => store.set(name, value, options)); }
        catch { /* Read-only Server Components: the proxy owns refresh writes. */ }
      },
    },
  });
}
