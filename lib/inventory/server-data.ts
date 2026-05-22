import { cache } from "react";
import { auth } from "@clerk/nextjs/server";

import type { DashboardErrorReason } from "@/lib/dashboard/server-data";
import {
  DEFAULT_PRODUCT_CATEGORY,
  isReorderEligibleCategory,
  parseProductCategory,
  type ProductCategory,
} from "@/lib/products/category";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/settings/constants";
import { createClerkClient } from "@/lib/supabase/server";

export type AttentionFlagKind = "reorder_soon" | "review" | "first_order_only";

export type AttentionItem = {
  productId: string;
  sku: string;
  name: string;
  flag: AttentionFlagKind;
  flagLabel: string;
  flagColor: string;
  recommendedQtyDisplay: string;
  lastOrderedDate: string | null;
  lastOrderedLabel: string;
};

export type ReorderSignal = "order_soon" | "healthy" | "overstocked" | "none";

export type CatalogProductRow = {
  productId: string;
  sku: string;
  name: string;
  unit: string | null;
  category: ProductCategory;
  timesOrdered: number;
  totalUnitsRecommended: number;
  lastOrderedDate: string | null;
  avgRecommendedPerPo: number | null;
  /** Raw formula: (totalUnits / timesOrdered) / (totalUnits / 365); null when not applicable */
  estDaysOnHand: number | null;
  estDaysOnHandLabel: string;
  reorderSignal: ReorderSignal;
  reorderSignalLabel: string;
  /** "Order when below N units", or null when velocity is unknown */
  reorderPointLine: string | null;
  /** When true, append "(using default lead time)" in the catalog */
  reorderPointUsesDefaultLeadTime: boolean;
};

export type InventoryCatalogLoaded = {
  ok: true;
  storeId: string;
  productCount: number;
  attentionItems: AttentionItem[];
  catalogRows: CatalogProductRow[];
};

export type InventoryCatalogFailed = {
  ok: false;
  reason: DashboardErrorReason;
  message?: string;
};

export type InventoryCatalogPayload = InventoryCatalogLoaded | InventoryCatalogFailed;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function qtyOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseNestedProduct(
  raw: unknown,
): { sku: string | null; name: string } | null {
  if (!isRecord(raw)) return null;
  const sku = raw.sku;
  const name = raw.name;
  return {
    sku: typeof sku === "string" ? sku : null,
    name: typeof name === "string" ? name : "",
  };
}

function parseNestedPurchaseOrder(
  raw: unknown,
): { id: string; generated_at: string } | null {
  if (!isRecord(raw)) return null;
  const id = raw.id;
  const generated_at = raw.generated_at;
  if (typeof id !== "string" || typeof generated_at !== "string") return null;
  return { id, generated_at };
}

type Agg = {
  productId: string;
  sku: string;
  name: string;
  totalQty: number;
  poIds: Set<string>;
  maxSingleLineQty: number;
  lastOrderedMs: number;
};

function flagForProduct(agg: Agg, nowMs: number): AttentionFlagKind | null {
  const daysSinceLastPo =
    agg.poIds.size === 0
      ? Number.POSITIVE_INFINITY
      : (nowMs - agg.lastOrderedMs) / (1000 * 60 * 60 * 24);

  const reorderSoon = agg.maxSingleLineQty >= 10;
  const review =
    agg.poIds.size >= 1 &&
    daysSinceLastPo > 90 &&
    agg.totalQty <= 3;
  const firstOnly = agg.poIds.size === 1;

  if (reorderSoon) return "reorder_soon";
  if (review) return "review";
  if (firstOnly) return "first_order_only";
  return null;
}

function flagMeta(kind: AttentionFlagKind): {
  label: string;
  color: string;
} {
  switch (kind) {
    case "reorder_soon":
      return { label: "Reorder soon", color: "#2D5A3D" };
    case "review":
      return { label: "Review", color: "#B45309" };
    case "first_order_only":
      return { label: "First order only", color: "#9E9B92" };
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

/** Uses store low-stock threshold (days) instead of a hard-coded constant. */
function reorderSignalFromDays(days: number, lowStockThresholdDays: number): {
  signal: ReorderSignal;
  label: string;
} {
  const threshold =
    typeof lowStockThresholdDays === "number" &&
    Number.isFinite(lowStockThresholdDays)
      ? Math.min(90, Math.max(7, lowStockThresholdDays))
      : 30;
  if (days < threshold) {
    return { signal: "order_soon", label: "Order soon" };
  }
  if (days <= 90) {
    return { signal: "healthy", label: "Healthy" };
  }
  return { signal: "overstocked", label: "Overstocked?" };
}

function formatDate(iso: string | null): string {
  if (iso === null || iso.length === 0) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function computeEstDaysOnHand(totalUnits: number, timesOrdered: number): number | null {
  if (totalUnits <= 0 || timesOrdered <= 0) return null;
  const avgPerPo = totalUnits / timesOrdered;
  const denom = totalUnits / 365;
  if (denom === 0 || !Number.isFinite(denom)) return null;
  const raw = avgPerPo / denom;
  if (!Number.isFinite(raw) || raw <= 0) return null;
  return Math.round(raw);
}

/**
 * Reorder point in units: average daily demand × lead time + average daily demand × safety buffer.
 */
export function calculateReorderPoint(
  avgDailyVelocity: number,
  leadTimeDays: number,
  safetyStockDays: number,
): number {
  return avgDailyVelocity * leadTimeDays + avgDailyVelocity * safetyStockDays;
}

async function loadInventoryCatalogDataInner(): Promise<InventoryCatalogPayload> {
  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return { ok: false, reason: "unauthenticated" };
  }

  const token = (await getToken({ template: "supabase" })) ?? "";
  if (token.length === 0) {
    return { ok: false, reason: "missing_clerk_jwt_template" };
  }

  const fetchSupabaseJwt = async (): Promise<string | null> => token;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    if (
      message.includes("NEXT_PUBLIC_SUPABASE_URL") ||
      message.includes("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    ) {
      return {
        ok: false,
        reason: "supabase_config",
        message,
      };
    }
    return {
      ok: false,
      reason: "query_failed",
      message,
    };
  }

  const storeRes = await supabase
    .from("stores")
    .select("*")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeRes.error !== null) {
    return {
      ok: false,
      reason: "query_failed",
      message: storeRes.error.message,
    };
  }

  const storeRow = storeRes.data;
  if (
    storeRow === null ||
    typeof storeRow.id !== "string" ||
    storeRow.id.length === 0
  ) {
    return {
      ok: false,
      reason: "query_failed",
      message: "No store found for this account.",
    };
  }

  const storeId = storeRow.id;
  const leadTimeDays =
    typeof storeRow.default_lead_time_days === "number" &&
    Number.isFinite(storeRow.default_lead_time_days)
      ? storeRow.default_lead_time_days
      : DEFAULT_LEAD_TIME_DAYS;
  const safetyStockDays =
    typeof storeRow.safety_stock_days === "number" && Number.isFinite(storeRow.safety_stock_days)
      ? storeRow.safety_stock_days
      : 7;

  const storeRowExtras = storeRow as unknown as Record<string, unknown>;
  const lowStockThresholdDays =
    typeof storeRowExtras.low_stock_threshold_days === "number" &&
    Number.isFinite(storeRowExtras.low_stock_threshold_days)
      ? storeRowExtras.low_stock_threshold_days
      : 30;

  const [productsRes, itemsRes] = await Promise.all([
    supabase
      .from("products")
      .select("id, sku, name, unit, category, store_id")
      .eq("store_id", storeId),
    supabase.from("purchase_order_items").select(`
        id,
        product_id,
        purchase_order_id,
        recommended_quantity,
        products ( sku, name, unit ),
        purchase_orders!inner ( id, generated_at )
      `),
  ]);

  const firstErr = productsRes.error ?? itemsRes.error;
  if (firstErr !== null) {
    return {
      ok: false,
      reason: "query_failed",
      message: firstErr.message,
    };
  }

  const productRows = productsRes.data ?? [];
  const rawLines = itemsRes.data ?? [];

  const aggregateByProduct = new Map<string, Agg>();

  for (const rowUnknown of rawLines) {
    if (!isRecord(rowUnknown)) continue;
    const productId = rowUnknown.product_id;
    const purchaseOrderId = rowUnknown.purchase_order_id;
    const recQty = qtyOrZero(rowUnknown.recommended_quantity);

    const product = parseNestedProduct(rowUnknown.products);
    const po = parseNestedPurchaseOrder(rowUnknown.purchase_orders);

    if (typeof productId !== "string") continue;
    if (typeof purchaseOrderId !== "string") continue;

    const skuDisplay = product?.sku?.trim() ?? "";
    const nameDisplay =
      product !== null && product.name.length > 0 ? product.name : "—";

    const generatedAtMs =
      po !== null ? Date.parse(po.generated_at) : Number.NaN;
    const sortTime = Number.isNaN(generatedAtMs) ? 0 : generatedAtMs;

    let agg = aggregateByProduct.get(productId);
    if (agg === undefined) {
      agg = {
        productId,
        sku: skuDisplay.length > 0 ? skuDisplay : "—",
        name: nameDisplay,
        totalQty: 0,
        poIds: new Set<string>(),
        maxSingleLineQty: 0,
        lastOrderedMs: 0,
      };
      aggregateByProduct.set(productId, agg);
    }

    agg.totalQty += recQty;
    agg.poIds.add(purchaseOrderId);
    if (recQty > agg.maxSingleLineQty) {
      agg.maxSingleLineQty = recQty;
    }
    if (sortTime > agg.lastOrderedMs) {
      agg.lastOrderedMs = sortTime;
    }
  }

  const nowMs = Date.now();

  const catalogRows: CatalogProductRow[] = productRows.map((p) => {
    const agg = aggregateByProduct.get(p.id);
    const timesOrdered = agg?.poIds.size ?? 0;
    const totalUnits = agg?.totalQty ?? 0;
    const lastMs = agg?.lastOrderedMs ?? 0;
    const lastOrderedDate =
      timesOrdered > 0 && lastMs > 0
        ? new Date(lastMs).toISOString()
        : null;

    const avgRecommendedPerPo =
      timesOrdered > 0 ? totalUnits / timesOrdered : null;

    const estDaysOnHand = computeEstDaysOnHand(totalUnits, timesOrdered);
    const estDaysOnHandLabel =
      estDaysOnHand !== null ? `~${estDaysOnHand} days` : "—";

    let reorderSignal: ReorderSignal = "none";
    let reorderSignalLabel = "—";
    if (estDaysOnHand !== null) {
      const r = reorderSignalFromDays(estDaysOnHand, lowStockThresholdDays);
      reorderSignal = r.signal;
      reorderSignalLabel = r.label;
    }

    const avgDailyVelocity = totalUnits / 365;
    let reorderPointLine: string | null = null;
    let reorderPointUsesDefaultLeadTime = false;
    if (totalUnits > 0 && Number.isFinite(avgDailyVelocity) && avgDailyVelocity > 0) {
      const rawPoint = calculateReorderPoint(
        avgDailyVelocity,
        leadTimeDays,
        safetyStockDays,
      );
      const units = Math.max(0, Math.ceil(rawPoint));
      reorderPointLine = `Order when below ${units.toLocaleString()} units`;
      reorderPointUsesDefaultLeadTime = leadTimeDays === DEFAULT_LEAD_TIME_DAYS;
    }

    const skuStr = typeof p.sku === "string" && p.sku.trim().length > 0 ? p.sku.trim() : "—";

    const productExtras = p as unknown as Record<string, unknown>;
    const category = parseProductCategory(
      productExtras.category,
      DEFAULT_PRODUCT_CATEGORY,
    );

    return {
      productId: p.id,
      sku: skuStr,
      name: p.name,
      unit: p.unit,
      category,
      timesOrdered,
      totalUnitsRecommended: totalUnits,
      lastOrderedDate,
      avgRecommendedPerPo,
      estDaysOnHand,
      estDaysOnHandLabel,
      reorderSignal,
      reorderSignalLabel,
      reorderPointLine,
      reorderPointUsesDefaultLeadTime,
    };
  });

  const attentionItems: AttentionItem[] = [];

  for (const p of productRows) {
    const agg = aggregateByProduct.get(p.id);
    if (!agg) continue;

    const productExtras = p as unknown as Record<string, unknown>;
    const productCategory = parseProductCategory(
      productExtras.category,
      DEFAULT_PRODUCT_CATEGORY,
    );
    if (!isReorderEligibleCategory(productCategory)) continue;

    const flagKind = flagForProduct(agg, nowMs);
    if (flagKind === null) continue;

    const meta = flagMeta(flagKind);
    const lastIso =
      agg.poIds.size > 0 && agg.lastOrderedMs > 0
        ? new Date(agg.lastOrderedMs).toISOString()
        : null;

    attentionItems.push({
      productId: p.id,
      sku: typeof p.sku === "string" && p.sku.trim().length > 0 ? p.sku.trim() : "—",
      name: p.name,
      flag: flagKind,
      flagLabel: meta.label,
      flagColor: meta.color,
      recommendedQtyDisplay:
        agg.totalQty === 0 && agg.poIds.size > 0
          ? "0"
          : agg.totalQty.toLocaleString(),
      lastOrderedDate: lastIso,
      lastOrderedLabel: formatDate(lastIso),
    });
  }

  attentionItems.sort((a, b) => {
    const order: AttentionFlagKind[] = [
      "reorder_soon",
      "review",
      "first_order_only",
    ];
    const ai = order.indexOf(a.flag);
    const bi = order.indexOf(b.flag);
    if (ai !== bi) return ai - bi;
    return a.sku.localeCompare(b.sku);
  });

  return {
    ok: true,
    storeId,
    productCount: productRows.length,
    attentionItems,
    catalogRows,
  };
}

export const loadInventoryCatalogData = cache(loadInventoryCatalogDataInner);
