import type { PoItem } from "@/lib/types/po";

import { lookupKeyFromPoItem } from "./po-lookup-key";

export const PRICE_CHANGE_THRESHOLD_PCT = 5;

export type PriceChangeFlag = "increase" | "decrease" | null;

export type PoLinePriceEvent = {
  product_id: string;
  unit_price: number | null;
  generated_at: string;
  purchase_order_id: string;
};

export function compareUnitPrices(
  newPrice: number,
  previousPrice: number,
):
  | {
      price_changed: boolean;
      price_change_pct: number;
      price_change_flag: PriceChangeFlag;
    }
  | null {
  if (!Number.isFinite(newPrice) || !Number.isFinite(previousPrice) || previousPrice === 0) {
    return null;
  }
  const pct = ((newPrice - previousPrice) / previousPrice) * 100;
  if (!Number.isFinite(pct)) return null;
  if (Math.abs(pct) <= PRICE_CHANGE_THRESHOLD_PCT) {
    return {
      price_changed: false,
      price_change_pct: pct,
      price_change_flag: null,
    };
  }
  return {
    price_changed: true,
    price_change_pct: pct,
    price_change_flag: pct > 0 ? "increase" : "decrease",
  };
}

/** Latest recorded unit_price per product (by PO time, newest first). */
export function buildLatestUnitPriceByProductId(
  rows: readonly PoLinePriceEvent[],
): Map<string, number> {
  const withPrice = rows.filter(
    (r): r is PoLinePriceEvent & { unit_price: number } =>
      r.unit_price !== null && Number.isFinite(r.unit_price),
  );
  withPrice.sort((a, b) => {
    const t = Date.parse(b.generated_at) - Date.parse(a.generated_at);
    if (t !== 0) return t;
    return b.purchase_order_id.localeCompare(a.purchase_order_id);
  });
  const out = new Map<string, number>();
  for (const r of withPrice) {
    if (!out.has(r.product_id)) {
      out.set(r.product_id, r.unit_price);
    }
  }
  return out;
}

/**
 * Distinct products where some line's unit_price differs by > threshold from the
 * immediately prior line for that product (global chronological order).
 */
export function countDistinctProductsWithSignificantPriceChange(
  rows: readonly PoLinePriceEvent[],
): number {
  const valid = rows.filter(
    (r): r is PoLinePriceEvent & { unit_price: number } =>
      r.unit_price !== null && Number.isFinite(r.unit_price),
  );
  const byProduct = new Map<string, (PoLinePriceEvent & { unit_price: number })[]>();
  for (const r of valid) {
    const arr = byProduct.get(r.product_id) ?? [];
    arr.push(r);
    byProduct.set(r.product_id, arr);
  }

  const products = new Set<string>();
  for (const [pid, arr] of byProduct) {
    arr.sort((a, b) => {
      const t = Date.parse(b.generated_at) - Date.parse(a.generated_at);
      if (t !== 0) return t;
      return b.purchase_order_id.localeCompare(a.purchase_order_id);
    });
    for (let i = 0; i < arr.length - 1; i++) {
      const newer = arr[i];
      const older = arr[i + 1];
      const cmp = compareUnitPrices(newer.unit_price, older.unit_price);
      if (cmp?.price_changed === true) {
        products.add(pid);
        break;
      }
    }
  }
  return products.size;
}

/**
 * For PO generation: merge new sales prices + DB history into line items.
 */
export function enrichPoItemsWithPriceFlags(
  items: readonly PoItem[],
  newPriceByLookupKey: ReadonlyMap<string, number>,
  productIdByLookupKey: ReadonlyMap<string, string>,
  previousUnitPriceByProductId: ReadonlyMap<string, number>,
): PoItem[] {
  return items.map((item) => {
    const key = lookupKeyFromPoItem(item);
    const newP = newPriceByLookupKey.get(key);
    const productId = productIdByLookupKey.get(key);
    const next: PoItem = { ...item };

    if (newP !== undefined && Number.isFinite(newP)) {
      next.unit_price = newP;
      next.new_price = newP;
    }

    if (newP === undefined || !Number.isFinite(newP) || productId === undefined) {
      return next;
    }

    const prev = previousUnitPriceByProductId.get(productId);
    if (prev === undefined || !Number.isFinite(prev)) {
      return next;
    }

    const cmp = compareUnitPrices(newP, prev);
    if (cmp === null) return next;

    if (cmp.price_changed) {
      next.price_changed = true;
      next.previous_price = prev;
      next.new_price = newP;
      next.price_change_pct = cmp.price_change_pct;
      next.price_change_flag = cmp.price_change_flag;
    } else {
      next.price_changed = false;
      next.price_change_flag = null;
    }

    return next;
  });
}

export function findPreviousUnitPriceForProduct(
  productId: string,
  currentPoGeneratedAtMs: number,
  historicalRows: readonly PoLinePriceEvent[],
): number | null {
  const candidates = historicalRows.filter((r) => {
    if (r.product_id !== productId) return false;
    if (r.unit_price === null || !Number.isFinite(r.unit_price)) return false;
    const g = Date.parse(r.generated_at);
    if (Number.isNaN(g)) return false;
    return g < currentPoGeneratedAtMs;
  });
  candidates.sort((a, b) => {
    const t = Date.parse(b.generated_at) - Date.parse(a.generated_at);
    if (t !== 0) return t;
    return b.purchase_order_id.localeCompare(a.purchase_order_id);
  });
  const top = candidates[0];
  return top?.unit_price ?? null;
}

export function computeLinePriceChangeForDetail(
  productId: string,
  currentUnitPrice: number | null,
  currentPoGeneratedAt: string,
  historicalRows: readonly PoLinePriceEvent[],
):
  | {
      priceChanged: true;
      previousPrice: number;
      newPrice: number;
      priceChangePct: number;
      priceChangeFlag: "increase" | "decrease";
    }
  | { priceChanged: false } {
  if (currentUnitPrice === null || !Number.isFinite(currentUnitPrice)) {
    return { priceChanged: false };
  }
  const currentMs = Date.parse(currentPoGeneratedAt);
  if (Number.isNaN(currentMs)) {
    return { priceChanged: false };
  }
  const prev = findPreviousUnitPriceForProduct(productId, currentMs, historicalRows);
  if (prev === null || !Number.isFinite(prev)) {
    return { priceChanged: false };
  }
  const cmp = compareUnitPrices(currentUnitPrice, prev);
  if (cmp === null || !cmp.price_changed || cmp.price_change_flag === null) {
    return { priceChanged: false };
  }
  return {
    priceChanged: true,
    previousPrice: prev,
    newPrice: currentUnitPrice,
    priceChangePct: cmp.price_change_pct,
    priceChangeFlag: cmp.price_change_flag,
  };
}
