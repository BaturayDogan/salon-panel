import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseClient } from "@/lib/supabase/server";
import { env, supabaseConfig } from "@/server/env";
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  let destination = "/login?notice=link-expired";
  if (supabaseConfig && code && code.length <= 2048) {
    try {
      const supabase = await createSupabaseClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) destination = request.nextUrl.searchParams.get("flow") === "recovery" ? "/reset-password" : "/dashboard";
    } catch { /* Fail closed; never redirect to a caller-provided URL. */ }
  }
  const response = NextResponse.redirect(new URL(destination, env.appUrl));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
