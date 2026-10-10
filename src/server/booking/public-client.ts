import "server-only";
import {createClient} from "@supabase/supabase-js";
import {supabaseConfig} from "@/server/env";

// Cookie-free public projection client. Never use the service-role key here.
export function publicBookingClient() {
  if (!supabaseConfig) throw new Error("booking_unavailable");
  return createClient(supabaseConfig.url, supabaseConfig.key, {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
  });
}
