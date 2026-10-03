import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseClient } from "@/lib/supabase/server";
import { env, supabaseConfig } from "@/server/env";
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  let destination = "/login?notice=link-expired";
  if (supabaseConfig && tokenHash && tokenHash.length <= 1024 && (type === "signup" || type === "recovery")) {
    try {
      const supabase = await createSupabaseClient();
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (!error) destination = type === "recovery" ? "/reset-password" : "/dashboard";
    } catch { /* No tokens or external errors in logs or URLs. */ }
  }
  const response = NextResponse.redirect(new URL(destination, env.appUrl));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
