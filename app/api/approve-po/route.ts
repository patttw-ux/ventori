import { auth } from "@clerk/nextjs/server";
import { randomUUID } from "node:crypto";

import {
  DEFAULT_PRODUCT_CATEGORY,
  isProductCategory,
  type ProductCategory,
} from "@/lib/products/category";
import { createClerkClient } from "@/lib/supabase/server";
import type { PurchaseOrderItemInsert } from "@/lib/supabase/types";
import {
  lookupKeyFromPoItem,
  lookupKeyFromProductRow,
} from "@/lib/purchase-orders/po-lookup-key";
import { isPoResponse, type PoItem } from "@/lib/types/po";

function logSupabaseFailure(context: string, error: unknown): void {
  console.log(`approve-po: ${context} — full Supabase error object:`, error);
}

function stringifyForLogPayload(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function parseCategoryByKey(value: unknown): Record<string, ProductCategory> {
  if (typeof value !== "object" || value === null) return {};
  const out: Record<string, ProductCategory> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof k !== "string" || k.length === 0) continue;
    if (isProductCategory(v)) {
      out[k] = v;
    }
  }
  return out;
}

export async function POST(request: Request): Promise<Response> {
  console.log("approve-po: route hit");

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isPoResponse(rawBody)) {
    return Response.json(
      { error: "Body must be a valid PoResponse object." },
      { status: 400 },
    );
  }

  const po = rawBody;
  const categoryByKey = parseCategoryByKey(
    (rawBody as { categoryByKey?: unknown }).categoryByKey,
  );

  const { userId, getToken } = await auth();
  console.log("approve-po: userId", userId);
  if (userId === null || userId.length === 0) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const fetchSupabaseJwt = async (): Promise<string | null> =>
    (await getToken({ template: "supabase" })) ?? null;
  const token = await fetchSupabaseJwt();
  console.log("approve-po: token", token ? "exists" : "null");

  try {
    const supabase = await createClerkClient(fetchSupabaseJwt);

    console.log(
      "approve-po: Supabase op — stores select",
      stringifyForLogPayload({ table: "stores", filter: { clerk_user_id: userId }, limit: 1 }),
    );
    const { data: existingStore, error: storeLookupError } = await supabase
      .from("stores")
      .select("id")
      .eq("clerk_user_id", userId)
      .limit(1)
      .maybeSingle();

    if (storeLookupError !== null) {
      logSupabaseFailure("stores select", storeLookupError);
      return Response.json(
        { error: storeLookupError.message },
        { status: 500 },
      );
    }

    let storeId: string;
    if (existingStore !== null) {
      storeId = existingStore.id;
    } else {
      const storeInsertPayload = {
        clerk_user_id: userId,
        name: "My Store",
      };
      console.log(
        "approve-po: Supabase op — stores insert",
        stringifyForLogPayload(storeInsertPayload),
      );
      const { data: insertedStore, error: storeInsertError } = await supabase
        .from("stores")
        .insert(storeInsertPayload)
        .select("id")
        .single();

      if (storeInsertError !== null || insertedStore === null) {
        if (storeInsertError !== null) {
          logSupabaseFailure("stores insert", storeInsertError);
        }
        return Response.json(
          { error: storeInsertError?.message ?? "Could not create store." },
          { status: 500 },
        );
      }
      storeId = insertedStore.id;
    }

    console.log(
      "approve-po: Supabase op — products select",
      stringifyForLogPayload({ table: "products", filter: { store_id: storeId } }),
    );
    const { data: productRows, error: productsLoadError } = await supabase
      .from("products")
      .select("id, sku, name")
      .eq("store_id", storeId);

    if (productsLoadError !== null) {
      logSupabaseFailure("products select", productsLoadError);
      return Response.json(
        { error: productsLoadError.message },
        { status: 500 },
      );
    }

    const idByLookupKey = new Map<string, string>();
    for (const row of productRows ?? []) {
      idByLookupKey.set(lookupKeyFromProductRow(row), row.id);
    }

    const missEntries: { key: string; item: PoItem }[] = [];
    const seenMissKeys = new Set<string>();
    for (const item of po.items) {
      const key = lookupKeyFromPoItem(item);
      if (!idByLookupKey.has(key) && !seenMissKeys.has(key)) {
        seenMissKeys.add(key);
        missEntries.push({ key, item });
      }
    }

    if (missEntries.length > 0) {
      const inserts = missEntries.map(({ key, item }) => {
        const skuTrim = item.sku.trim();
        const category: ProductCategory =
          categoryByKey[key] ?? DEFAULT_PRODUCT_CATEGORY;
        return {
          id: randomUUID(),
          store_id: storeId,
          sku: skuTrim.length > 0 ? skuTrim : null,
          name: item.name.trim().length > 0 ? item.name.trim() : "(Unnamed)",
          category,
        };
      });

      console.log(
        "approve-po: Supabase op — products insert",
        stringifyForLogPayload(inserts),
      );
      const { error: productInsertError } = await supabase.from("products").insert(inserts);

      if (productInsertError !== null) {
        logSupabaseFailure("products insert", productInsertError);
        return Response.json(
          { error: productInsertError.message },
          { status: 500 },
        );
      }

      for (let i = 0; i < missEntries.length; i++) {
        const entry = missEntries[i];
        const row = inserts[i];
        if (entry !== undefined && row !== undefined) {
          idByLookupKey.set(entry.key, row.id);
        }
      }
    }

    const purchaseOrderPayload = {
      store_id: storeId,
      status: "draft" as const,
      generated_at: po.generated_at,
      notes: po.summary,
    };
    console.log(
      "approve-po: Supabase op — purchase_orders insert",
      stringifyForLogPayload(purchaseOrderPayload),
    );
    const { data: purchaseOrderRow, error: poInsertError } = await supabase
      .from("purchase_orders")
      .insert(purchaseOrderPayload)
      .select("id")
      .single();

    if (poInsertError !== null || purchaseOrderRow === null) {
      if (poInsertError !== null) {
        logSupabaseFailure("purchase_orders insert", poInsertError);
      }
      return Response.json(
        { error: poInsertError?.message ?? "Could not save purchase order." },
        { status: 500 },
      );
    }

    const purchaseOrderId = purchaseOrderRow.id;

    if (po.items.length > 0) {
      const lineInserts: PurchaseOrderItemInsert[] = [];
      for (const item of po.items) {
        const key = lookupKeyFromPoItem(item);
        const productId = idByLookupKey.get(key);
        if (productId === undefined) {
          return Response.json(
            { error: "Could not resolve product for one or more line items." },
            { status: 500 },
          );
        }
        lineInserts.push({
          purchase_order_id: purchaseOrderId,
          product_id: productId,
          recommended_quantity: item.recommended_order_qty,
          reasoning: item.reasoning,
          unit_price: item.unit_price ?? null,
        });
      }

      console.log(
        "approve-po: Supabase op — purchase_order_items insert",
        stringifyForLogPayload(lineInserts),
      );
      const { error: linesError } = await supabase
        .from("purchase_order_items")
        .insert(lineInserts);

      if (linesError !== null) {
        logSupabaseFailure("purchase_order_items insert", linesError);
        return Response.json({ error: linesError.message }, { status: 500 });
      }
    }

    console.log("approve-po: success", { purchase_order_id: purchaseOrderId });
    return Response.json({ purchase_order_id: purchaseOrderId });
  } catch (error: unknown) {
    console.log("approve-po: uncaught exception — full error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to approve purchase order.";
    return Response.json({ error: message }, { status: 500 });
  }
}
