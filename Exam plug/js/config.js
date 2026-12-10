
"use strict";

const SUPABASE_URL = "https://nuflrixamkfdzqraivir.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_FZJJdl1Y1JTj5zbqF3pcew_vvizvI06";
if (
  !window.supabase ||
  typeof window.supabase.createClient !== "function"
) {
  console.error("Supabase client library did not load.");
  window.examplugSupabase = null;
} else {
  window.examplugSupabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );
}
