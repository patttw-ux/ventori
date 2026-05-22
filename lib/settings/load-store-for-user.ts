import { auth } from "@clerk/nextjs/server";

import { createClerkClient } from "@/lib/supabase/server";
import type { Store } from "@/lib/supabase/types";

export type LoadStoreFailure =
  | { kind: "unauthenticated" }
  | { kind: "missing_jwt" }
  | { kind: "supabase_init"; message: string }
  | { kind: "query_failed"; message: string }
  | { kind: "no_store" };

export type LoadStoreResult =
  | { ok: true; store: Store }
  | { ok: false; error: LoadStoreFailure };

export async function loadStoreForUser(): Promise<LoadStoreResult> {
  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return { ok: false, error: { kind: "unauthenticated" } };
  }

  const token = (await getToken({ template: "supabase" })) ?? "";
  if (token.length === 0) {
    return { ok: false, error: { kind: "missing_jwt" } };
  }

  const fetchSupabaseJwt = async (): Promise<string | null> => token;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, error: { kind: "supabase_init", message } };
  }

  const { data: storeRow, error } = await supabase
    .from("stores")
    .select("*")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (error !== null) {
    return { ok: false, error: { kind: "query_failed", message: error.message } };
  }

  if (storeRow === null) {
    return { ok: false, error: { kind: "no_store" } };
  }

  return { ok: true, store: storeRow as Store };
}
