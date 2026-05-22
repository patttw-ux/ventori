import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/types";

import type { PoLinePriceEvent } from "./po-price-comparison";

export async function fetchPurchaseOrderLinePriceEvents(
  supabase: SupabaseClient<Database>,
  storeId: string,
): Promise<PoLinePriceEvent[]> {
  const { data: pos, error: poErr } = await supabase
    .from("purchase_orders")
    .select("id, generated_at")
    .eq("store_id", storeId);

  if (poErr !== null) {
    throw new Error(poErr.message);
  }

  const poMeta = new Map<string, { generated_at: string }>();
  for (const r of pos ?? []) {
    if (
      typeof r === "object" &&
      r !== null &&
      "id" in r &&
      "generated_at" in r &&
      typeof (r as { id: unknown }).id === "string" &&
      typeof (r as { generated_at: unknown }).generated_at === "string"
    ) {
      const row = r as { id: string; generated_at: string };
      poMeta.set(row.id, { generated_at: row.generated_at });
    }
  }

  const poIds = [...poMeta.keys()];
  if (poIds.length === 0) {
    return [];
  }

  const { data: lines, error: liErr } = await supabase
    .from("purchase_order_items")
    .select("product_id, unit_price, purchase_order_id")
    .in("purchase_order_id", poIds);

  if (liErr !== null) {
    throw new Error(liErr.message);
  }

  const out: PoLinePriceEvent[] = [];
  for (const row of lines ?? []) {
    if (typeof row !== "object" || row === null) continue;
    const poId = (row as { purchase_order_id?: unknown }).purchase_order_id;
    const pid = (row as { product_id?: unknown }).product_id;
    const up = (row as { unit_price?: unknown }).unit_price;
    if (typeof poId !== "string" || typeof pid !== "string") continue;
    const meta = poMeta.get(poId);
    if (meta === undefined) continue;
    const unitPrice =
      typeof up === "number" && Number.isFinite(up) ? up : null;
    out.push({
      product_id: pid,
      unit_price: unitPrice,
      generated_at: meta.generated_at,
      purchase_order_id: poId,
    });
  }
  return out;
}
