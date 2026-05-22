import {
  DEFAULT_PRODUCT_CATEGORY,
  isReorderEligibleCategory,
  parseProductCategory,
} from "@/lib/products/category";
import type { PurchaseOrderStatus } from "@/lib/supabase/types";

import type {
  CategoryBreakdownRow,
  IntelligenceAction,
  ItemRankingRow,
  TopMoverSellThrough,
} from "./analytics-types";
import { skuToCollection } from "./sku-collection";

const MS_PER_DAY = 86_400_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function qtyOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseNestedProduct(
  raw: unknown,
): {
  sku: string | null;
  name: string;
  category: ReturnType<typeof parseProductCategory>;
} | null {
  if (!isRecord(raw)) return null;
  const sku = raw.sku;
  const name = raw.name;
  return {
    sku: typeof sku === "string" ? sku : null,
    name: typeof name === "string" ? name : "",
    category: parseProductCategory(raw.category, DEFAULT_PRODUCT_CATEGORY),
  };
}

function parseNestedPurchaseOrder(
  raw: unknown,
): { id: string; generated_at: string; status: PurchaseOrderStatus } | null {
  if (!isRecord(raw)) return null;
  const id = raw.id;
  const generated_at = raw.generated_at;
  const status = raw.status;
  if (typeof id !== "string" || typeof generated_at !== "string") return null;
  if (status !== "draft" && status !== "approved" && status !== "sent") {
    return null;
  }
  return { id, generated_at, status };
}

export function statusForQty(total: number): ItemRankingRow["status"] {
  if (total >= 10) return "high";
  if (total >= 4) return "medium";
  return "watch";
}

type AggRow = {
  productId: string;
  sku: string;
  productName: string;
  category: ReturnType<typeof parseProductCategory>;
  totalQty: number;
  poIds: Set<string>;
  bestReasoning: string | null;
  bestSortKey: [number, number];
};

function computeIntelligenceAction(input: {
  lastOrderedMs: number;
  orderCount: number;
  deadStockRisk: boolean;
  nowMs: number;
}): IntelligenceAction {
  const ageMs = input.nowMs - input.lastOrderedMs;
  if (ageMs > 60 * MS_PER_DAY) return "reorder_soon";
  if (input.orderCount === 1 || input.deadStockRisk) return "review";
  return "healthy";
}

function isDeadStockRisk(input: {
  category: ReturnType<typeof parseProductCategory>;
  orderCount: number;
  lastOrderedMs: number;
  nowMs: number;
}): boolean {
  if (!isReorderEligibleCategory(input.category)) return false;
  if (input.orderCount === 1) return true;
  const stale =
    input.nowMs - input.lastOrderedMs > 90 * MS_PER_DAY;
  if (
    stale &&
    (input.category === "finished_good" || input.category === "third_party")
  ) {
    return true;
  }
  return false;
}

function deadStockStale90Badge(input: {
  category: ReturnType<typeof parseProductCategory>;
  lastOrderedMs: number;
  nowMs: number;
}): boolean {
  if (!isReorderEligibleCategory(input.category)) return false;
  return input.nowMs - input.lastOrderedMs > 90 * MS_PER_DAY;
}

export type PoAnalyticsComputed = {
  totalUnitsRecommended: number;
  totalUnitsOrderedApprovedPo: number;
  leadingCollectionDisplayName: string;
  leadingCollectionUnits: number;
  avgSellThroughPercent: number | null;
  deadStockRiskCount: number;
  deadStockRiskProductIds: ReadonlySet<string>;
  singleOrderSkuCount: number;
  categoryBreakdown: CategoryBreakdownRow[];
  rankings: ItemRankingRow[];
  distinctPurchaseOrderCount: number;
  topMoversWithSellThrough: TopMoverSellThrough[];
};

export function computePoAnalytics(
  rawLines: unknown[],
  unitsSoldByProduct: ReadonlyMap<string, number>,
  nowMs: number,
  options?: { hasSalesRecords?: boolean },
): PoAnalyticsComputed {
  const hasSalesRecords = options?.hasSalesRecords ?? false;
  const aggregateByProduct = new Map<string, AggRow>();
  let totalUnitsRecommended = 0;
  let totalUnitsOrderedApprovedPo = 0;
  const distinctPoIds = new Set<string>();

  const bucketUnits = new Map<string, number>();
  const bucketSkuIds = new Map<string, Set<string>>();
  const bucketUnitsSold = new Map<string, number>();

  for (const rowUnknown of rawLines) {
    if (!isRecord(rowUnknown)) continue;
    const productId = rowUnknown.product_id;
    const purchaseOrderId = rowUnknown.purchase_order_id;
    const recQty = qtyOrZero(rowUnknown.recommended_quantity);
    const reasoningRaw = rowUnknown.reasoning;
    const reasoning =
      typeof reasoningRaw === "string" || reasoningRaw === null
        ? reasoningRaw
        : null;

    const product = parseNestedProduct(rowUnknown.products);
    const po = parseNestedPurchaseOrder(rowUnknown.purchase_orders);

    if (typeof productId !== "string") continue;
    if (typeof purchaseOrderId !== "string") continue;
    if (po === null) continue;

    distinctPoIds.add(purchaseOrderId);
    totalUnitsRecommended += recQty;
    if (po.status === "approved") {
      totalUnitsOrderedApprovedPo += recQty;
    }

    const skuForBucket = product?.sku?.trim() ?? "";
    const coll = skuToCollection(skuForBucket.length > 0 ? skuForBucket : "—");
    const prevU = bucketUnits.get(coll.bucketId) ?? 0;
    bucketUnits.set(coll.bucketId, prevU + recQty);
    let idSet = bucketSkuIds.get(coll.bucketId);
    if (idSet === undefined) {
      idSet = new Set<string>();
      bucketSkuIds.set(coll.bucketId, idSet);
    }
    idSet.add(productId);

    const category = product?.category ?? DEFAULT_PRODUCT_CATEGORY;
    if (!isReorderEligibleCategory(category)) continue;

    const skuDisplay = product?.sku?.trim() ?? "";
    const nameDisplay =
      product !== null && product.name.length > 0 ? product.name : "—";

    const generatedAtMs = Date.parse(po.generated_at);
    const sortTime = Number.isNaN(generatedAtMs) ? 0 : generatedAtMs;
    const sortKey: [number, number] = [sortTime, recQty];

    let agg = aggregateByProduct.get(productId);
    if (agg === undefined) {
      agg = {
        productId,
        sku: skuDisplay.length > 0 ? skuDisplay : "—",
        productName: nameDisplay,
        category,
        totalQty: 0,
        poIds: new Set<string>(),
        bestReasoning: reasoning,
        bestSortKey: sortKey,
      };
      aggregateByProduct.set(productId, agg);
    }

    agg.totalQty += recQty;
    agg.poIds.add(purchaseOrderId);

    if (
      sortKey[0] > agg.bestSortKey[0] ||
      (sortKey[0] === agg.bestSortKey[0] && sortKey[1] >= agg.bestSortKey[1])
    ) {
      agg.bestSortKey = sortKey;
      if (reasoning !== null && reasoning.length > 0) {
        agg.bestReasoning = reasoning;
      }
    }
  }

  const sortedAggs = [...aggregateByProduct.values()].sort((a, b) => {
    if (b.totalQty !== a.totalQty) return b.totalQty - a.totalQty;
    return a.sku.toLowerCase().localeCompare(b.sku.toLowerCase());
  });

  const sellThroughRates: number[] = [];
  if (hasSalesRecords) {
    for (const row of sortedAggs) {
      const sold = unitsSoldByProduct.get(row.productId) ?? 0;
      if (row.totalQty > 0 && sold > 0) {
        sellThroughRates.push(Math.min(1, sold / row.totalQty));
      }
    }
  }

  const avgSellThroughPercent =
    sellThroughRates.length > 0
      ? (sellThroughRates.reduce((a, b) => a + b, 0) / sellThroughRates.length) *
        100
      : null;

  const deadStockRiskProductIds = new Set<string>();
  let singleOrderSkuCount = 0;

  for (const row of sortedAggs) {
    const orderCount = row.poIds.size;
    const lastOrderedMs = row.bestSortKey[0];
    if (orderCount === 1) singleOrderSkuCount += 1;
    if (
      isDeadStockRisk({
        category: row.category,
        orderCount,
        lastOrderedMs,
        nowMs,
      })
    ) {
      deadStockRiskProductIds.add(row.productId);
    }
  }

  const grandBucketUnits = [...bucketUnits.values()].reduce((a, b) => a + b, 0);

  for (const row of sortedAggs) {
    const sold = unitsSoldByProduct.get(row.productId) ?? 0;
    if (sold <= 0 || !hasSalesRecords) continue;
    const coll = skuToCollection(row.sku);
    const prev = bucketUnitsSold.get(coll.bucketId) ?? 0;
    bucketUnitsSold.set(coll.bucketId, prev + sold);
  }

  const categoryBreakdown: CategoryBreakdownRow[] = [];
  const bucketOrder: { id: string; name: string }[] = [
    { id: "1089", name: "1089 Collection" },
    { id: "1800", name: "1800 Collection" },
    { id: "2800", name: "2800 Collection" },
    { id: "8000", name: "8000 Collection" },
    { id: "SP", name: "SP Collection" },
    { id: "FR", name: "FR Collection" },
    { id: "other", name: "Other / Parts" },
  ];

  for (const { id, name } of bucketOrder) {
    const u = bucketUnits.get(id) ?? 0;
    const skuCount = bucketSkuIds.get(id)?.size ?? 0;
    if (u <= 0 && skuCount === 0) continue;
    const soldB = bucketUnitsSold.get(id) ?? 0;
    const st =
      hasSalesRecords && u > 0 && soldB > 0
        ? Math.min(100, (soldB / u) * 100)
        : null;
    const share = grandBucketUnits > 0 ? u / grandBucketUnits : 0;
    const pct = share * 100;
    let narrative: CategoryBreakdownRow["narrative"] = "minor";
    if (pct > 30) narrative = "dominates";
    else if (pct >= 10) narrative = "steady";
    categoryBreakdown.push({
      bucketId: id,
      displayName: name,
      skuCount,
      totalUnitsRecommended: u,
      unitsSoldInBucket: soldB,
      sellThroughPercent: st,
      shareOfTotalUnits: share,
      narrative,
    });
  }

  let leadingCollectionDisplayName = "—";
  let leadingCollectionUnits = 0;
  for (const row of categoryBreakdown) {
    if (row.totalUnitsRecommended > leadingCollectionUnits) {
      leadingCollectionUnits = row.totalUnitsRecommended;
      leadingCollectionDisplayName = row.displayName;
    }
  }
  if (leadingCollectionUnits === 0) {
    leadingCollectionDisplayName = "—";
  }

  const rankings: ItemRankingRow[] = sortedAggs.map((row, i) => {
    const orderCount = row.poIds.size;
    const lastMs = row.bestSortKey[0];
    const lastIso = new Date(lastMs).toISOString();
    const sold = unitsSoldByProduct.get(row.productId) ?? 0;
    const stRaw =
      hasSalesRecords && row.totalQty > 0 && sold > 0
        ? Math.min(100, (sold / row.totalQty) * 100)
        : null;
    const deadRisk = isDeadStockRisk({
      category: row.category,
      orderCount,
      lastOrderedMs: lastMs,
      nowMs,
    });
    const intelligenceAction = computeIntelligenceAction({
      lastOrderedMs: lastMs,
      orderCount,
      deadStockRisk: deadRisk,
      nowMs,
    });

    return {
      rank: i + 1,
      productId: row.productId,
      sku: row.sku,
      productName: row.productName,
      totalRecommendedQty: row.totalQty,
      timesInPo: orderCount,
      reasoning: row.bestReasoning,
      status: statusForQty(row.totalQty),
      productCategory: row.category,
      unitsSold: sold,
      sellThroughPercent: stRaw,
      lastOrderedAtIso: lastIso,
      avgUnitsPerOrder: orderCount > 0 ? row.totalQty / orderCount : row.totalQty,
      deadStockStale90: deadStockStale90Badge({
        category: row.category,
        lastOrderedMs: lastMs,
        nowMs,
      }),
      deadStockRisk: deadRisk,
      intelligenceAction,
    };
  });

  const topMoversWithSellThrough: TopMoverSellThrough[] = sortedAggs
    .slice(0, 12)
    .map((row) => {
      const sold = unitsSoldByProduct.get(row.productId) ?? 0;
      const rate =
        hasSalesRecords && row.totalQty > 0
          ? Math.min(1, sold / row.totalQty)
          : 0;
      return {
        sku: row.sku,
        name: row.productName,
        units_recommended: row.totalQty,
        units_sold: sold,
        sell_through_rate: rate,
        order_count: row.poIds.size,
      };
    });

  return {
    totalUnitsRecommended,
    totalUnitsOrderedApprovedPo,
    leadingCollectionDisplayName,
    leadingCollectionUnits,
    avgSellThroughPercent,
    deadStockRiskCount: deadStockRiskProductIds.size,
    deadStockRiskProductIds,
    singleOrderSkuCount,
    categoryBreakdown,
    rankings,
    distinctPurchaseOrderCount: distinctPoIds.size,
    topMoversWithSellThrough,
  };
}

export function reorderWindowFromAvg(avgUnitsPerOrder: number): string {
  if (avgUnitsPerOrder > 15) return "Monthly";
  if (avgUnitsPerOrder >= 5) return "Quarterly";
  return "As needed";
}

export function velocityDisplay(
  orderCount: number,
  category: ReturnType<typeof parseProductCategory>,
): string {
  if (category === "raw_material") return "⚠ Raw material";
  if (orderCount >= 2) return "↑ Consistent";
  return "→ Single order";
}
