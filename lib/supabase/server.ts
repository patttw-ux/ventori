import { auth } from "@clerk/nextjs/server";
import {
  createClient as createSupabaseJsClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import type { Database } from "./types";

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
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY for server operations.",
    );
  }
  return { url, anonKey };
}

export async function createClient() {
  const { url, anonKey } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from Server Component without mutable cookies.
        }
      },
    },
  });
}

async function defaultSupabaseTemplateToken(): Promise<string | null> {
  const { getToken } = await auth();
  return (await getToken({ template: "supabase" })) ?? null;
}

export type ClerkSupabaseTokenGetter = () => Promise<string | null>;

/**
 * Supabase client for Route Handlers: forwards the Clerk JWT so RLS sees `sub`.
 * Uses Clerk JWT template "supabase" by default.
 */
export async function createClerkClient(
  getAccessToken?: ClerkSupabaseTokenGetter,
): Promise<SupabaseClient<Database>> {
  const { url, anonKey } = getSupabaseConfig();
  const token = await (getAccessToken ?? defaultSupabaseTemplateToken)();
  if (token === null || token.length === 0) {
    throw new Error(
      "Missing Clerk Supabase JWT (template \"supabase\"). Ensure the user is signed in and the JWT template is configured.",
    );
  }

  return createSupabaseJsClient<Database>(url, anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
}
