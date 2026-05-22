import { auth } from "@clerk/nextjs/server";

import type { DashboardErrorReason } from "@/lib/dashboard/server-data";
import { createClerkClient } from "@/lib/supabase/server";

import type { CategoryBreakdownRow, ItemRankingRow } from "./analytics-types";
import { computePoAnalytics } from "./po-analytics-core";

export type {
  CategoryBreakdownRow,
  ItemRankingRow,
  TopMoverSellThrough,
} from "./analytics-types";
export { statusForQty } from "./po-analytics-core";

export type TopVendorInfo = {
  name: string;
  lineItemCount: number;
};

export type AnalyticsLoaded = {
  ok: true;
  storeId: string;
  totalSkus: number;
  totalPos: number;
  highestVelocityLabel: string;
  totalUnitsRecommended: number;
  totalUnitsOrderedApprovedPo: number;
  leadingCollectionDisplayName: string;
  leadingCollectionUnits: number;
  avgSellThroughPercent: number | null;
  deadStockRiskCount: number;
  singleOrderSkuCount: number;
  topVendor: TopVendorInfo | null;
  categoryBreakdown: CategoryBreakdownRow[];
  grandTotalUnitsForBreakdown: number;
  rankings: ItemRankingRow[];
  hasLineItems: boolean;
  hasSalesRecords: boolean;
};

export type AnalyticsFailed = {
  ok: false;
  reason: DashboardErrorReason;
  message?: string;
};

export type AnalyticsPayload = AnalyticsLoaded | AnalyticsFailed;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function loadAnalyticsData(): Promise<AnalyticsPayload> {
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
    .select("id")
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

  const [poCountRes, productsCountRes, itemsRes, salesRes] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("*", { count: "exact", head: true }),
    supabase.from("products").select("*", { count: "exact", head: true }),
    supabase.from("purchase_order_items").select(`
        id,
        product_id,
        purchase_order_id,
        recommended_quantity,
        reasoning,
        products ( sku, name, category ),
        purchase_orders!inner ( id, generated_at, status )
      `),
    supabase
      .from("sales_records")
      .select("product_id, quantity_sold")
      .eq("store_id", storeId),
  ]);

  const firstErr =
    poCountRes.error ??
    productsCountRes.error ??
    itemsRes.error ??
    salesRes.error;
  if (firstErr !== null) {
    return {
      ok: false,
      reason: "query_failed",
      message: firstErr.message,
    };
  }

  const totalSkus = productsCountRes.count ?? 0;
  const totalPos = poCountRes.count ?? 0;
  const rawLines = itemsRes.data ?? [];

  const unitsSoldByProduct = new Map<string, number>();
  for (const rowUnknown of salesRes.data ?? []) {
    if (!isRecord(rowUnknown)) continue;
    const pid = rowUnknown.product_id;
    const q = rowUnknown.quantity_sold;
    if (typeof pid !== "string") continue;
    const qty = typeof q === "number" && Number.isFinite(q) ? q : 0;
    unitsSoldByProduct.set(pid, (unitsSoldByProduct.get(pid) ?? 0) + qty);
  }

  const hasLineItems = rawLines.length > 0;
  const hasSalesRecords = (salesRes.data?.length ?? 0) > 0;

  const nowMs = Date.now();
  const computed = computePoAnalytics(rawLines, unitsSoldByProduct, nowMs, {
    hasSalesRecords,
  });

  let highestVelocityLabel = "—";
  if (computed.rankings.length > 0 && computed.rankings[0].totalRecommendedQty > 0) {
    const top = computed.rankings[0];
    highestVelocityLabel =
      top.sku !== "—" ? `${top.sku} — ${top.productName}` : top.productName;
  }

  return {
    ok: true,
    storeId,
    totalSkus,
    totalPos,
    highestVelocityLabel,
    totalUnitsRecommended: computed.totalUnitsRecommended,
    totalUnitsOrderedApprovedPo: computed.totalUnitsOrderedApprovedPo,
    leadingCollectionDisplayName: computed.leadingCollectionDisplayName,
    leadingCollectionUnits: computed.leadingCollectionUnits,
    avgSellThroughPercent: computed.avgSellThroughPercent,
    deadStockRiskCount: computed.deadStockRiskCount,
    singleOrderSkuCount: computed.singleOrderSkuCount,
    topVendor: null,
    categoryBreakdown: computed.categoryBreakdown,
    grandTotalUnitsForBreakdown: computed.totalUnitsRecommended,
    rankings: computed.rankings,
    hasLineItems,
    hasSalesRecords,
  };
}
