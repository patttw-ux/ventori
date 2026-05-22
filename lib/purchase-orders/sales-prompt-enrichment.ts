import {
  classifyItemFromBlocks,
  PRODUCT_CATEGORY_LABELS,
  type ProductCategory,
  scanCategoryBlocks,
} from "@/lib/products/category";

/** Cap row scans for CPU — aggregates remain representative for very large sheets. */
export const MAX_ROWS_FOR_SKU_ROLLUP = 10_000;
const MAX_ROWS_FOR_CATEGORY_SCAN = 5_000;

export interface SkuRollupForPrompt {
  sku_identifier: string;
  display_name: string;
  total_quantity_sold: number;
  distinct_transactions: number;
  date_range_covered: string;
  average_quantity_per_transaction: number;
  inferred_item_type: string;
  transaction_counting_note: string;
}

export interface TabularRollupResult {
  rollups: SkuRollupForPrompt[];
  column_detection: {
    sku_column: string | null;
    name_column: string | null;
    quantity_column: string | null;
    date_column: string | null;
    transaction_column: string | null;
  };
  quantity_inference_note: string;
  rollup_row_count: number;
  rollup_row_cap: number;
  rollup_truncated: boolean;
}

function tabularRowsToScanText(
  headers: readonly string[],
  rows: readonly Record<string, string>[],
): string {
  const lines: string[] = [];
  for (const row of rows) {
    const cells = headers
      .map((h) => (row[h] ?? "").trim())
      .filter((cell) => cell.length > 0);
    if (cells.length > 0) {
      lines.push(cells.join(" "));
    }
  }
  return lines.join("\n");
}

function normalizeHeaderLabel(value: string): string {
  return value.trim().toLowerCase();
}

function scoreSkuColumn(header: string): number {
  const n = normalizeHeaderLabel(header);
  if (n === "sku") return 100;
  if (n.includes("sku") && !n.includes("non-sku")) return 80;
  if (/^item(\s|_)?(id|#|no|number)?$/i.test(n)) return 70;
  if (n === "item") return 65;
  if (n.includes("product") && !n.includes("description")) return 55;
  if (/^name$/i.test(n)) return 40;
  if (n.includes("description")) return 35;
  return 0;
}

function pickSkuColumn(headers: readonly string[]): string | null {
  let best: { header: string; score: number } | null = null;
  for (const h of headers) {
    const s = scoreSkuColumn(h);
    if (s <= 0) continue;
    if (best === null || s > best.score) {
      best = { header: h, score: s };
    }
  }
  if (best !== null) return best.header;
  return headers[0] ?? null;
}

function scoreNameColumn(header: string, skuCol: string | null): number {
  if (skuCol !== null && header === skuCol) return 0;
  const n = normalizeHeaderLabel(header);
  if (/desc|description|item name|product name/i.test(n)) return 90;
  if (n === "name") return 50;
  return 0;
}

function pickNameColumn(headers: readonly string[], skuCol: string | null): string | null {
  let best: { header: string; score: number } | null = null;
  for (const h of headers) {
    const s = scoreNameColumn(h, skuCol);
    if (s <= 0) continue;
    if (best === null || s > best.score) {
      best = { header: h, score: s };
    }
  }
  return best?.header ?? null;
}

function scoreQtyColumn(header: string): number {
  const n = normalizeHeaderLabel(header);
  if (/on hand|qty on hand|balance|price|rate|amount\s*\$|margin|tax/i.test(n)) {
    return 0;
  }
  if (/^qty$|^quantity$/i.test(n)) return 100;
  if (/\bqty\b|\bquantity\b|units?\s*sold|#\s*sold|sales\s*qty/i.test(n)) return 85;
  if (n === "amount" && !n.includes("price")) return 40;
  return 0;
}

function pickQtyColumn(headers: readonly string[]): string | null {
  let best: { header: string; score: number } | null = null;
  for (const h of headers) {
    const s = scoreQtyColumn(h);
    if (s <= 0) continue;
    if (best === null || s > best.score) {
      best = { header: h, score: s };
    }
  }
  return best?.header ?? null;
}

function scoreDateColumn(header: string): number {
  const n = normalizeHeaderLabel(header);
  if (/^date$|trans( action)?\s*date|invoice date|posting date|sale date|ship date/i.test(n)) {
    return 100;
  }
  if (/\bdate\b/i.test(n)) return 40;
  return 0;
}

function pickDateColumn(headers: readonly string[]): string | null {
  let best: { header: string; score: number } | null = null;
  for (const h of headers) {
    const s = scoreDateColumn(h);
    if (s <= 0) continue;
    if (best === null || s > best.score) {
      best = { header: h, score: s };
    }
  }
  return best?.header ?? null;
}

function scoreTxnColumn(header: string): number {
  const n = normalizeHeaderLabel(header);
  if (/^num$|doc(\s|_)?(no|num|#)?|invoice|inv\.?\s*#|ref(\s|_)?(no|num)?|transaction|trans\.?\s*id|order(\s|_)?(no|num|#)?|po(\s|_)?#/i.test(
    n,
  )) {
    return 100;
  }
  if (/\b(num|ref|invoice|document)\b/i.test(n)) return 50;
  return 0;
}

function pickTxnColumn(headers: readonly string[]): string | null {
  let best: { header: string; score: number } | null = null;
  for (const h of headers) {
    const s = scoreTxnColumn(h);
    if (s <= 0) continue;
    if (best === null || s > best.score) {
      best = { header: h, score: s };
    }
  }
  return best?.header ?? null;
}

function parseQuantityCell(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (cleaned.length === 0) return 0;
  const n = Number.parseFloat(cleaned);
  if (Number.isFinite(n)) return n;
  return 0;
}

function parseTimeMs(raw: string): number | null {
  const t = Date.parse(raw.trim());
  if (Number.isNaN(t)) return null;
  return t;
}

function formatYmd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function patternLikelyNonSellableFlag(sku: string, name: string): string | null {
  const combined = `${sku} ${name}`.toLowerCase();
  if (combined.includes("crystal")) {
    return "SKU/name text suggests crystal-related raw material or component — flag for owner review.";
  }
  if (/\bpins\b/i.test(sku) || /\bpins\b/i.test(name)) {
    return "SKU/name text suggests pins/hardware component — flag for owner review.";
  }
  if (combined.includes("s&h") || /\bshipping\b/i.test(combined)) {
    return "SKU/name text suggests shipping/handling (S&H) — likely non-sellable inventory line.";
  }
  if (combined.includes("light bulb") || combined.includes("lightbulb")) {
    return "SKU/name text suggests light bulb / consumable hardware — verify sell-through vs supplies.";
  }
  return null;
}

function buildInferredItemType(
  sku: string,
  name: string,
  category: ProductCategory,
  blocks: ReturnType<typeof scanCategoryBlocks>,
): string {
  const qbLabel = PRODUCT_CATEGORY_LABELS[category];
  const usedHeaders = blocks.length > 0;
  const headerNote = usedHeaders
    ? `Mapped from QuickBooks-style section headers in source text (${qbLabel}).`
    : `No QuickBooks section headers detected in flattened rows — defaulting to ${qbLabel} unless contradicted.`;
  const pattern = patternLikelyNonSellableFlag(sku, name);
  if (category === "raw_material" || category === "part") {
    const extra =
      category === "raw_material"
        ? " Treat as raw material for operations review."
        : " Treat as part/component for operations review.";
    return `${headerNote}${extra}${pattern ? ` ${pattern}` : ""}`;
  }
  if (pattern !== null) {
    return `${headerNote} ${pattern}`;
  }
  return headerNote;
}

interface Agg {
  totalQty: number;
  txnKeys: Set<string>;
  times: number[];
  displayName: string;
}

export function buildTabularSkuRollups(
  headers: readonly string[],
  rows: readonly Record<string, string>[],
): TabularRollupResult {
  const capped = rows.slice(0, MAX_ROWS_FOR_SKU_ROLLUP);
  const scanRows = rows.slice(0, Math.min(rows.length, MAX_ROWS_FOR_CATEGORY_SCAN));
  const scanText = tabularRowsToScanText(headers, scanRows);
  const blocks = scanCategoryBlocks(scanText);

  const skuCol = pickSkuColumn(headers);
  const nameCol = pickNameColumn(headers, skuCol);
  const qtyCol = pickQtyColumn(headers);
  const dateCol = pickDateColumn(headers);
  const txnCol = pickTxnColumn(headers);

  const txnNote =
    txnCol !== null
      ? `Distinct count uses column "${txnCol}" as transaction key.`
      : "No document/invoice column detected — each import row is counted as one transaction line.";

  const quantityInferenceNote =
    qtyCol !== null
      ? `Quantities summed from column "${qtyCol}".`
      : "No quantity column detected — each counted row contributes quantity 1 toward rollup totals (line-item rows).";

  const bySku = new Map<string, Agg>();

  capped.forEach((row, rowIndex) => {
    if (skuCol === null) return;
    const skuVal = (row[skuCol] ?? "").trim();
    if (skuVal.length === 0) return;

    const qty =
      qtyCol !== null ? parseQuantityCell(row[qtyCol] ?? "") : 1;

    const nameVal =
      nameCol !== null ? (row[nameCol] ?? "").trim() : "";
    const displayName = nameVal.length > 0 ? nameVal : skuVal;

    const txnKey =
      txnCol !== null
        ? (row[txnCol] ?? "").trim() || `empty-txn-row-${rowIndex}`
        : `row-line-${rowIndex}`;

    let tms: number | null = null;
    if (dateCol !== null) {
      tms = parseTimeMs(row[dateCol] ?? "");
    }

    let agg = bySku.get(skuVal);
    if (agg === undefined) {
      agg = {
        totalQty: 0,
        txnKeys: new Set<string>(),
        times: [],
        displayName,
      };
      bySku.set(skuVal, agg);
    }
    agg.totalQty += qty;
    agg.txnKeys.add(txnKey);
    if (tms !== null) agg.times.push(tms);
    if (agg.displayName === skuVal && nameVal.length > 0) {
      agg.displayName = nameVal;
    }
  });

  const rollups: SkuRollupForPrompt[] = [...bySku.entries()]
    .map(([sku_identifier, agg]) => {
      const distinct_transactions = agg.txnKeys.size;
      const average_quantity_per_transaction =
        distinct_transactions > 0 ? agg.totalQty / distinct_transactions : 0;

      let date_range_covered = "unknown (no parseable dates in detected date column)";
      if (agg.times.length > 0) {
        const minT = Math.min(...agg.times);
        const maxT = Math.max(...agg.times);
        date_range_covered = `${formatYmd(minT)} to ${formatYmd(maxT)}`;
      } else if (dateCol === null) {
        date_range_covered = "unknown (no date column detected)";
      }

      const category = classifyItemFromBlocks(blocks, sku_identifier, agg.displayName);
      const inferred_item_type = buildInferredItemType(
        sku_identifier,
        agg.displayName,
        category,
        blocks,
      );

      return {
        sku_identifier,
        display_name: agg.displayName,
        total_quantity_sold: roundQty(agg.totalQty),
        distinct_transactions,
        date_range_covered,
        average_quantity_per_transaction: roundAvg(average_quantity_per_transaction),
        inferred_item_type,
        transaction_counting_note: txnNote,
      };
    })
    .sort((a, b) => {
      if (b.total_quantity_sold !== a.total_quantity_sold) {
        return b.total_quantity_sold - a.total_quantity_sold;
      }
      return a.sku_identifier.toLowerCase().localeCompare(b.sku_identifier.toLowerCase());
    });

  return {
    rollups,
    column_detection: {
      sku_column: skuCol,
      name_column: nameCol,
      quantity_column: qtyCol,
      date_column: dateCol,
      transaction_column: txnCol,
    },
    quantity_inference_note: quantityInferenceNote,
    rollup_row_count: capped.length,
    rollup_row_cap: MAX_ROWS_FOR_SKU_ROLLUP,
    rollup_truncated: rows.length > MAX_ROWS_FOR_SKU_ROLLUP,
  };
}

function roundQty(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000) / 1000;
}

function roundAvg(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function summarizeCategoryBlocksForPdf(text: string): {
  sections: Array<{ category: string; preview: string }>;
} {
  const blocks = scanCategoryBlocks(text);
  return {
    sections: blocks.map((b) => ({
      category: PRODUCT_CATEGORY_LABELS[b.category],
      preview: b.content.slice(0, 400).replace(/\s+/g, " ").trim(),
    })),
  };
}
