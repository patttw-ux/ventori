import { auth } from "@clerk/nextjs/server";

import {
  buildLatestUnitPriceByProductId,
  enrichPoItemsWithPriceFlags,
} from "@/lib/purchase-orders/po-price-comparison";
import { fetchPurchaseOrderLinePriceEvents } from "@/lib/purchase-orders/po-price-history";
import {
  lookupKeyFromProductRow,
} from "@/lib/purchase-orders/po-lookup-key";
import { buildNewUnitPriceByLookupKey } from "@/lib/purchase-orders/po-sales-unit-price";
import { createClerkClient } from "@/lib/supabase/server";
import type { PoItem, SalesPayload } from "@/lib/types/po";

/**
 * Requires Clerk + Supabase JWT. Resolves optional store + product map for history.
 */
export async function applyTabularPriceEnrichment(
  payload: Extract<SalesPayload, { format: "tabular" }>,
  items: readonly PoItem[],
): Promise<{ ok: true; items: PoItem[] } | { ok: false; status: number; error: string }> {
  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }

  const token = (await getToken({ template: "supabase" })) ?? "";
  if (token.length === 0) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }

  const fetchSupabaseJwt = async (): Promise<string | null> => token;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Supabase client unavailable.";
    return { ok: false, status: 500, error: message };
  }

  const { data: storeRow, error: storeErr } = await supabase
    .from("stores")
    .select("id")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeErr !== null) {
    return { ok: false, status: 500, error: storeErr.message };
  }

  const storeId =
    storeRow !== null &&
    typeof storeRow === "object" &&
    "id" in storeRow &&
    typeof (storeRow as { id: unknown }).id === "string"
      ? (storeRow as { id: string }).id
      : null;

  const idByLookupKey = new Map<string, string>();
  let previousByProduct = new Map<string, number>();

  if (storeId !== null && storeId.length > 0) {
    const { data: productRows, error: prodErr } = await supabase
      .from("products")
      .select("id, sku, name")
      .eq("store_id", storeId);

    if (prodErr !== null) {
      return { ok: false, status: 500, error: prodErr.message };
    }

    for (const row of productRows ?? []) {
      if (typeof row !== "object" || row === null) continue;
      const id = (row as { id?: unknown }).id;
      const sku = (row as { sku?: unknown }).sku;
      const name = (row as { name?: unknown }).name;
      if (typeof id !== "string") continue;
      idByLookupKey.set(
        lookupKeyFromProductRow({
          sku: typeof sku === "string" ? sku : null,
          name: typeof name === "string" ? name : "",
        }),
        id,
      );
    }

    try {
      const events = await fetchPurchaseOrderLinePriceEvents(supabase, storeId);
      previousByProduct = buildLatestUnitPriceByProductId(events);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load price history.";
      return { ok: false, status: 500, error: message };
    }
  }

  const newPrices = buildNewUnitPriceByLookupKey(payload.headers, payload.rows);
  const enriched = enrichPoItemsWithPriceFlags(items, newPrices, idByLookupKey, previousByProduct);
  return { ok: true, items: enriched };
}
