import { auth } from "@clerk/nextjs/server";

import {
  DEFAULT_PRODUCT_CATEGORY,
  isReorderEligibleCategory,
  parseProductCategory,
} from "@/lib/products/category";
import { createClerkClient } from "@/lib/supabase/server";
import type { PurchaseOrderStatus } from "@/lib/supabase/types";

import { countDistinctProductsWithSignificantPriceChange } from "@/lib/purchase-orders/po-price-comparison";
import { fetchPurchaseOrderLinePriceEvents } from "@/lib/purchase-orders/po-price-history";

import type { TopMover } from "./briefing-types";

export type DashboardErrorReason =
  | "unauthenticated"
  | "missing_clerk_jwt_template"
  | "supabase_config"
  | "query_failed";

export type RecentPurchaseOrderRow = {
  id: string;
  generatedAt: string;
  status: PurchaseOrderStatus;
  itemCount: number;
};

/** Matches analytics “medium+” threshold for recommended units. */
export const BRIEFING_REORDER_RECOMMENDED_MIN = 4;

export const BRIEFING_REORDER_PO_LOOKBACK_DAYS = 60;

export const BRIEFING_SALES_VELOCITY_LOOKBACK_DAYS = 30;

export const BRIEFING_STALE_PO_DAYS = 30;

export type DashboardBriefingAlertSeverity = "red" | "amber";

export type DashboardBriefingAlert = {
  id: string;
  severity: DashboardBriefingAlertSeverity;
  /** Lower sorts earlier within the same severity. */
  priority: number;
  title: string;
  context: string;
  actionHref: string;
  actionLabel: string;
};

export type DashboardHomeLoaded = {
  ok: true;
  storeId: string;
  storeDisplayName: string | null;
  purchaseOrderCount: number;
  purchaseOrdersThisMonth: number;
  productsCount: number;
  lastApprovedDateLabel: string | null;
  draftCount: number;
  latestPoGeneratedAt: string | null;
  purchaseOrderLineItemsCount: number;
  reorderRiskSkuCount: number;
  /** Alerts from server-side rules only; client may append analytics nudge. */
  briefingAlerts: DashboardBriefingAlert[];
  /** When true, client may show analytics alert if localStorage has no recent summary. */
  analyticsNudgeEligible: boolean;
  recentPurchaseOrders: RecentPurchaseOrderRow[];
  /** Top 3 products by summed `recommended_quantity` across all PO line items. */
  topMovers: TopMover[];
  /** Count of purchase_orders with status = 'sent'. */
  sentPoCount: number;
};

export type DashboardHomeFailed = {
  ok: false;
  reason: DashboardErrorReason;
  message?: string;
};

export type DashboardHomePayload = DashboardHomeLoaded | DashboardHomeFailed;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPurchaseOrderStatus(value: unknown): value is PurchaseOrderStatus {
  return value === "draft" || value === "approved" || value === "sent";
}

/**
 * Start of the current calendar month in UTC, as ISO 8601.
 * Used for `purchase_orders.generated_at >= …` so counts align with timestamptz storage.
 */
function startOfCurrentMonthUtcIso(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

function ymdUtcDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function parseNestedPurchaseOrder(
  raw: unknown,
): { generated_at: string } | null {
  if (!isRecord(raw)) return null;
  const generated_at = raw.generated_at;
  if (typeof generated_at !== "string" || generated_at.length === 0) return null;
  return { generated_at };
}

function categoryFromNestedProducts(raw: unknown): ReturnType<typeof parseProductCategory> {
  const record = Array.isArray(raw) ? raw[0] : raw;
  if (!isRecord(record)) return DEFAULT_PRODUCT_CATEGORY;
  return parseProductCategory(record.category, DEFAULT_PRODUCT_CATEGORY);
}

function qtyOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function buildServerBriefingAlerts(input: {
  draftCount: number;
  reorderRiskSkuCount: number;
  staleNoRecentPo: boolean;
  priceChangeSkuCount: number;
}): DashboardBriefingAlert[] {
  const out: DashboardBriefingAlert[] = [];

  if (input.reorderRiskSkuCount > 0) {
    const n = input.reorderRiskSkuCount;
    out.push({
      id: "reorder-risk",
      severity: "red",
      priority: 0,
      title: `${n} SKU${n === 1 ? "" : "s"} at reorder risk`,
      context: "Based on recent order velocity",
      actionHref: "/inventory",
      actionLabel: "View Inventory",
    });
  }

  if (input.draftCount > 0) {
    const d = input.draftCount;
    out.push({
      id: "draft-pos",
      severity: "amber",
      priority: 1,
      title: `${d} draft order${d === 1 ? "" : "s"} need review`,
      context: "Approve or edit before sending to vendors",
      actionHref: "/orders?status=draft",
      actionLabel: "Review Orders",
    });
  }

  if (input.priceChangeSkuCount > 0) {
    const n = input.priceChangeSkuCount;
    out.push({
      id: "price-change-since-last-order",
      severity: "amber",
      priority: 2,
      title: `${n} SKU${n === 1 ? "" : "s"} have price changes since last order`,
      context: "Review before approving new orders",
      actionHref: "/orders",
      actionLabel: "Review Orders",
    });
  }

  if (input.staleNoRecentPo) {
    out.push({
      id: "stale-pos",
      severity: "amber",
      priority: 3,
      title: "No new orders in 30 days",
      context: "Consider uploading your latest sales data",
      actionHref: "/upload",
      actionLabel: "Upload Sales Report",
    });
  }

  out.sort((a, b) => {
    if (a.severity !== b.severity) {
      if (a.severity === "red") return -1;
      if (b.severity === "red") return 1;
    }
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    return a.id.localeCompare(b.id);
  });

  return out;
}

export async function loadDashboardHomeData(): Promise<DashboardHomePayload> {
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

  const monthStartIso = startOfCurrentMonthUtcIso();
  const salesSinceYmd = ymdUtcDaysAgo(BRIEFING_SALES_VELOCITY_LOOKBACK_DAYS);
  const reorderPoCutoffMs =
    Date.now() - BRIEFING_REORDER_PO_LOOKBACK_DAYS * 24 * 60 * 60 * 1000;
  const staleCutoffMs =
    Date.now() - BRIEFING_STALE_PO_DAYS * 24 * 60 * 60 * 1000;

  const [
    storeRes,
    poCountRes,
    productsCountRes,
    draftCountRes,
    lastApprovedRes,
    recentRes,
    poThisMonthRes,
    latestPoRes,
    poLineItemsCountRes,
    reorderRiskItemsRes,
    salesRecentRes,
    sentPoCountRes,
    topMoversItemsRes,
  ] = await Promise.all([
    supabase
      .from("stores")
      .select("id, name")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("purchase_orders")
      .select("*", { count: "exact", head: true }),
    supabase.from("products").select("*", { count: "exact", head: true }),
    supabase
      .from("purchase_orders")
      .select("*", { count: "exact", head: true })
      .eq("status", "draft"),
    supabase
      .from("purchase_orders")
      .select("approved_at")
      .eq("status", "approved")
      .not("approved_at", "is", null)
      .order("approved_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("purchase_orders")
      .select(
        `
        id,
        generated_at,
        status,
        purchase_order_items ( id )
      `,
      )
      .order("generated_at", { ascending: false })
      .limit(3),
    supabase
      .from("purchase_orders")
      .select("*", { count: "exact", head: true })
      .gte("generated_at", monthStartIso),
    supabase
      .from("purchase_orders")
      .select("generated_at")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("purchase_order_items")
      .select("*", { count: "exact", head: true }),
    supabase
      .from("purchase_order_items")
      .select(
        `
        product_id,
        recommended_quantity,
        products!inner ( category ),
        purchase_orders!inner ( generated_at )
      `,
      )
      .gte("recommended_quantity", BRIEFING_REORDER_RECOMMENDED_MIN),
    supabase
      .from("sales_records")
      .select("product_id")
      .gte("sale_date", salesSinceYmd)
      .gt("quantity_sold", 0),
    supabase
      .from("purchase_orders")
      .select("*", { count: "exact", head: true })
      .eq("status", "sent"),
    supabase
      .from("purchase_order_items")
      .select(
        `
        product_id,
        purchase_order_id,
        recommended_quantity,
        products ( sku, name, category )
      `,
      ),
  ]);

  const firstDbError =
    storeRes.error ??
    poCountRes.error ??
    productsCountRes.error ??
    draftCountRes.error ??
    lastApprovedRes.error ??
    recentRes.error ??
    poThisMonthRes.error ??
    latestPoRes.error ??
    poLineItemsCountRes.error ??
    reorderRiskItemsRes.error ??
    salesRecentRes.error ??
    sentPoCountRes.error ??
    topMoversItemsRes.error;

  if (firstDbError !== null) {
    return {
      ok: false,
      reason: "query_failed",
      message: firstDbError.message,
    };
  }

  const storeRow = storeRes.data;
  const storeId =
    storeRow !== null &&
    typeof storeRow === "object" &&
    "id" in storeRow &&
    typeof (storeRow as { id: unknown }).id === "string"
      ? (storeRow as { id: string }).id
      : null;

  if (storeId === null || storeId.length === 0) {
    return {
      ok: false,
      reason: "query_failed",
      message: "No store found for this account.",
    };
  }

  let priceChangeSkuCount = 0;
  try {
    const priceEvents = await fetchPurchaseOrderLinePriceEvents(supabase, storeId);
    priceChangeSkuCount =
      countDistinctProductsWithSignificantPriceChange(priceEvents);
  } catch (e: unknown) {
    return {
      ok: false,
      reason: "query_failed",
      message:
        e instanceof Error ? e.message : "Failed to load purchase order price data.",
    };
  }

  const rawRecent = recentRes.data ?? [];

  let lastApprovedDateLabel: string | null = null;
  const approvedRow = lastApprovedRes.data;
  if (
    approvedRow !== null &&
    typeof approvedRow.approved_at === "string" &&
    approvedRow.approved_at.length > 0
  ) {
    const parsed = Date.parse(approvedRow.approved_at);
    if (!Number.isNaN(parsed)) {
      lastApprovedDateLabel = new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(parsed));
    }
  }

  const recentPurchaseOrders: RecentPurchaseOrderRow[] = [];

  for (const rowUnknown of rawRecent) {
    if (!isRecord(rowUnknown)) continue;
    const id = rowUnknown.id;
    const generatedRaw = rowUnknown.generated_at;
    const statusRaw = rowUnknown.status;
    const itemsRaw = rowUnknown.purchase_order_items;

    if (typeof id !== "string") continue;
    if (typeof generatedRaw !== "string") continue;
    if (!isPurchaseOrderStatus(statusRaw)) continue;

    let itemCount = 0;
    if (Array.isArray(itemsRaw)) {
      itemCount = itemsRaw.length;
    }

    recentPurchaseOrders.push({
      id,
      generatedAt: generatedRaw,
      status: statusRaw,
      itemCount,
    });
  }

  const latestPoRow = latestPoRes.data;
  let latestPoGeneratedAt: string | null = null;
  if (
    latestPoRow !== null &&
    typeof latestPoRow === "object" &&
    "generated_at" in latestPoRow &&
    typeof (latestPoRow as { generated_at: unknown }).generated_at === "string"
  ) {
    const g = (latestPoRow as { generated_at: string }).generated_at;
    if (g.length > 0) latestPoGeneratedAt = g;
  }

  let staleNoRecentPo = false;
  if (latestPoGeneratedAt === null) {
    staleNoRecentPo = true;
  } else {
    const t = Date.parse(latestPoGeneratedAt);
    if (Number.isNaN(t) || t < staleCutoffMs) {
      staleNoRecentPo = true;
    }
  }

  const productsWithRecentSales = new Set<string>();
  for (const rowUnknown of salesRecentRes.data ?? []) {
    if (!isRecord(rowUnknown)) continue;
    const pid = rowUnknown.product_id;
    if (typeof pid === "string" && pid.length > 0) {
      productsWithRecentSales.add(pid);
    }
  }

  const reorderCandidates = new Set<string>();
  for (const rowUnknown of reorderRiskItemsRes.data ?? []) {
    if (!isRecord(rowUnknown)) continue;
    const productId = rowUnknown.product_id;
    const poRaw = rowUnknown.purchase_orders;
    const recQty = qtyOrZero(rowUnknown.recommended_quantity);
    const category = categoryFromNestedProducts(rowUnknown.products);
    if (!isReorderEligibleCategory(category)) continue;
    const po = Array.isArray(poRaw)
      ? parseNestedPurchaseOrder(poRaw[0])
      : parseNestedPurchaseOrder(poRaw);
    if (typeof productId !== "string" || productId.length === 0) continue;
    if (recQty < BRIEFING_REORDER_RECOMMENDED_MIN) continue;
    if (po === null) continue;
    const genMs = Date.parse(po.generated_at);
    if (Number.isNaN(genMs) || genMs < reorderPoCutoffMs) continue;
    if (productsWithRecentSales.has(productId)) {
      reorderCandidates.add(productId);
    }
  }

  const reorderRiskSkuCount = reorderCandidates.size;
  const draftCount = draftCountRes.count ?? 0;
  const purchaseOrderLineItemsCount = poLineItemsCountRes.count ?? 0;
  const sentPoCount = sentPoCountRes.count ?? 0;

  type TopMoverAgg = {
    productId: string;
    sku: string;
    name: string;
    total: number;
    poIds: Set<string>;
  };

  const topMoverAggByProduct = new Map<string, TopMoverAgg>();

  for (const rowUnknown of topMoversItemsRes.data ?? []) {
    if (!isRecord(rowUnknown)) continue;
    const productId = rowUnknown.product_id;
    const purchaseOrderId = rowUnknown.purchase_order_id;
    if (typeof productId !== "string" || productId.length === 0) continue;
    if (typeof purchaseOrderId !== "string" || purchaseOrderId.length === 0) {
      continue;
    }
    const recQty = qtyOrZero(rowUnknown.recommended_quantity);

    const prodRaw = rowUnknown.products;
    const prodRecord = Array.isArray(prodRaw)
      ? prodRaw[0]
      : prodRaw;
    let skuDisplay = "—";
    let nameDisplay = "—";
    let category = DEFAULT_PRODUCT_CATEGORY;
    if (isRecord(prodRecord)) {
      const sku = prodRecord.sku;
      const name = prodRecord.name;
      if (typeof sku === "string" && sku.trim().length > 0) {
        skuDisplay = sku.trim();
      }
      if (typeof name === "string" && name.length > 0) {
        nameDisplay = name;
      }
      category = parseProductCategory(prodRecord.category, DEFAULT_PRODUCT_CATEGORY);
    }
    if (!isReorderEligibleCategory(category)) continue;

    let agg = topMoverAggByProduct.get(productId);
    if (agg === undefined) {
      agg = {
        productId,
        sku: skuDisplay,
        name: nameDisplay,
        total: 0,
        poIds: new Set<string>(),
      };
      topMoverAggByProduct.set(productId, agg);
    }
    agg.total += recQty;
    agg.poIds.add(purchaseOrderId);
  }

  const topMovers: TopMover[] = [...topMoverAggByProduct.values()]
    .filter((row) => row.total > 0)
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.sku.toLowerCase().localeCompare(b.sku.toLowerCase());
    })
    .slice(0, 3)
    .map((row) => ({
      productId: row.productId,
      sku: row.sku,
      name: row.name,
      totalUnitsRecommended: row.total,
      orderCount: row.poIds.size,
    }));

  const briefingAlerts = buildServerBriefingAlerts({
    draftCount,
    reorderRiskSkuCount,
    staleNoRecentPo,
    priceChangeSkuCount,
  });

  return {
    ok: true,
    storeId,
    storeDisplayName:
      typeof storeRes.data?.name === "string" && storeRes.data.name.length > 0
        ? storeRes.data.name
        : null,
    purchaseOrderCount: poCountRes.count ?? 0,
    purchaseOrdersThisMonth: poThisMonthRes.count ?? 0,
    productsCount: productsCountRes.count ?? 0,
    lastApprovedDateLabel,
    draftCount,
    latestPoGeneratedAt,
    purchaseOrderLineItemsCount,
    reorderRiskSkuCount,
    briefingAlerts,
    analyticsNudgeEligible: purchaseOrderLineItemsCount > 0,
    recentPurchaseOrders,
    topMovers,
    sentPoCount,
  };
}
