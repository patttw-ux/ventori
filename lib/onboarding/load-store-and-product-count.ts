import { cache } from "react";

import { auth } from "@clerk/nextjs/server";

import { createClerkClient } from "@/lib/supabase/server";
import type { Store } from "@/lib/supabase/types";

export type LoadStoreAndProductCountFailure =
  | { kind: "unauthenticated" }
  | { kind: "missing_jwt" }
  | { kind: "supabase_init"; message: string }
  | { kind: "query_failed"; message: string }
  | { kind: "no_store" };

export type LoadStoreAndProductCountResult =
  | { ok: true; store: Store; productsCount: number }
  | { ok: false; error: LoadStoreAndProductCountFailure };

async function loadStoreAndProductCountInner(): Promise<LoadStoreAndProductCountResult> {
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

  const storeRes = await supabase.from("stores").select("*").eq("clerk_user_id", userId).limit(1).maybeSingle();

  if (storeRes.error !== null) {
    return {
      ok: false,
      error: { kind: "query_failed", message: storeRes.error.message },
    };
  }

  if (storeRes.data === null) {
    return { ok: false, error: { kind: "no_store" } };
  }

  const store = storeRes.data as Store;

  const productsCountRes = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("store_id", store.id);

  if (productsCountRes.error !== null) {
    return {
      ok: false,
      error: { kind: "query_failed", message: productsCountRes.error.message },
    };
  }

  const productsCount = productsCountRes.count ?? 0;

  return {
    ok: true,
    store,
    productsCount,
  };
}

export const loadStoreAndProductCount = cache(loadStoreAndProductCountInner);
