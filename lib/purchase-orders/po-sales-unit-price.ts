import {
  buildTabularSkuRollups,
  MAX_ROWS_FOR_SKU_ROLLUP,
} from "@/lib/purchase-orders/sales-prompt-enrichment";

import { lookupKeyFromPoItem } from "./po-lookup-key";

function normalizeHeaderLabel(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Pick a column that holds per-line unit or sales price (not extended totals).
 * Excludes detected SKU, quantity, name, date, and transaction columns when possible.
 */
function pickPriceColumn(
  headers: readonly string[],
  skuCol: string | null,
  nameCol: string | null,
  qtyCol: string | null,
  dateCol: string | null,
  txnCol: string | null,
): string | null {
  const excluded = new Set(
    [skuCol, nameCol, qtyCol, dateCol, txnCol].filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    ),
  );

  function scorePriceColumn(header: string): number {
    if (excluded.has(header)) return 0;
    const n = normalizeHeaderLabel(header);
    if (/total|subtotal|extended|balance|amount\s*due|gross|net\s*sales/i.test(n)) {
      return 0;
    }
    if (/on hand|qty|quantity|#?\s*sold(?!.*price)/i.test(n) && !n.includes("price")) {
      return 0;
    }
    if (n === "sales_price" || n === "sales price") return 100;
    if (/\bunit\s*price\b|\bprice\s*\/\s*ea\b/i.test(n)) return 95;
    if (n === "rate" && !n.includes("tax")) return 88;
    if (/\bsales\s*price\b|\bitem\s*price\b|\bunit\s*cost\b/i.test(n)) return 85;
    if (n === "price" || n.endsWith(" price")) return 70;
    if (/\bprice\b/i.test(n) && !/total|extended|list\s*price\s*total/i.test(n)) return 55;
    if (n === "amount" && !n.includes("total")) return 35;
    return 0;
  }

  let best: { header: string; score: number } | null = null;
  for (const h of headers) {
    const s = scorePriceColumn(h);
    if (s <= 0) continue;
    if (best === null || s > best.score) {
      best = { header: h, score: s };
    }
  }
  return best?.header ?? null;
}

function parseMoneyCell(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, "").trim();
  if (cleaned.length === 0) return null;
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function parseQuantityCell(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (cleaned.length === 0) return 0;
  const n = Number.parseFloat(cleaned);
  if (Number.isFinite(n) && n > 0) return n;
  return 0;
}

/**
 * Weighted average unit price from tabular sales rows, keyed like approve-po (`sku:` / `name:`).
 */
export function buildNewUnitPriceByLookupKey(
  headers: readonly string[],
  rows: readonly Record<string, string>[],
): Map<string, number> {
  const rollup = buildTabularSkuRollups(headers, rows);
  const { sku_column, name_column, quantity_column, date_column, transaction_column } =
    rollup.column_detection;

  const capped = rows.slice(0, MAX_ROWS_FOR_SKU_ROLLUP);
  const priceCol = pickPriceColumn(
    headers,
    sku_column,
    name_column,
    quantity_column,
    date_column,
    transaction_column,
  );
  if (priceCol === null || sku_column === null) {
    return new Map();
  }

  const agg = new Map<
    string,
    { sumPxQty: number; sumQty: number; sumPx: number; count: number }
  >();

  for (const row of capped) {
    const skuVal = (row[sku_column] ?? "").trim();
    if (skuVal.length === 0) continue;

    const nameVal =
      name_column !== null ? (row[name_column] ?? "").trim() : "";

    const key = lookupKeyFromPoItem({
      sku: skuVal,
      name: nameVal.length > 0 ? nameVal : skuVal,
    });

    const px = parseMoneyCell(row[priceCol] ?? "");
    if (px === null) continue;

    const qty =
      quantity_column !== null ? parseQuantityCell(row[quantity_column] ?? "") : 0;
    const weight = qty > 0 ? qty : 1;

    let a = agg.get(key);
    if (a === undefined) {
      a = { sumPxQty: 0, sumQty: 0, sumPx: 0, count: 0 };
      agg.set(key, a);
    }
    a.sumPxQty += px * weight;
    a.sumQty += weight;
    a.sumPx += px;
    a.count += 1;
  }

  const out = new Map<string, number>();
  for (const [key, a] of agg) {
    if (a.sumQty > 0) {
      out.set(key, a.sumPxQty / a.sumQty);
    } else if (a.count > 0) {
      out.set(key, a.sumPx / a.count);
    }
  }
  return out;
}
