"use client";

import { createBrowserClient } from "@supabase/ssr";

function getSupabaseConfig(): {
  url: string;
  anonKey: string;
} {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (
    typeof url !== "string" ||
    typeof anonKey !== "string" ||
    url.length === 0 ||
    anonKey.length === 0
  ) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY for the browser client.",
    );
  }
  return { url, anonKey };
}

/** Browser Supabase client for client components and hooks only. */
export function createClient() {
  const { url, anonKey } = getSupabaseConfig();
  return createBrowserClient(url, anonKey);
}
