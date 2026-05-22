import { auth } from "@clerk/nextjs/server";

import type { ItemRankingRow } from "@/lib/analytics/server-data";
import { statusForQty } from "@/lib/analytics/server-data";
import type { DashboardErrorReason } from "@/lib/dashboard/server-data";
import { createClerkClient } from "@/lib/supabase/server";
import type { PurchaseOrderStatus } from "@/lib/supabase/types";

import {
  computeLinePriceChangeForDetail,
  type PriceChangeFlag,
} from "@/lib/purchase-orders/po-price-comparison";
import { fetchPurchaseOrderLinePriceEvents } from "@/lib/purchase-orders/po-price-history";

export type PurchaseOrderListRow = {
  id: string;
  status: PurchaseOrderStatus;
  generatedAt: string;
  approvedAt: string | null;
  notes: string | null;
  itemCount: number;
  totalRecommendedUnits: number;
};

export type PurchaseOrderTabCounts = {
  all: number;
  draft: number;
  approved: number;
  sent: number;
};

export type PurchaseOrdersListLoaded = {
  ok: true;
  orders: PurchaseOrderListRow[];
  counts: PurchaseOrderTabCounts;
};

export type PurchaseOrdersListFailed = {
  ok: false;
  reason: DashboardErrorReason;
  message?: string;
};

export type PurchaseOrdersListPayload =
  | PurchaseOrdersListLoaded
  | PurchaseOrdersListFailed;

export type PurchaseOrderLineDetail = {
  id: string;
  recommendedQuantity: number;
  approvedQuantity: number | null;
  reasoning: string | null;
  productId: string;
  sku: string;
  productName: string;
  status: ItemRankingRow["status"];
  unitPrice?: number | null;
  priceChanged?: boolean;
  previousPrice?: number;
  newPrice?: number;
  priceChangePct?: number;
  priceChangeFlag?: PriceChangeFlag;
};

export type PurchaseOrderDetailLoaded = {
  ok: true;
  purchaseOrder: {
    id: string;
    storeId: string;
    status: PurchaseOrderStatus;
    generatedAt: string;
    approvedAt: string | null;
    notes: string | null;
  };
  lines: PurchaseOrderLineDetail[];
};

export type PurchaseOrderDetailFailed = {
  ok: false;
  reason: DashboardErrorReason;
  message?: string;
};

export type PurchaseOrderDetailPayload =
  | PurchaseOrderDetailLoaded
  | PurchaseOrderDetailFailed;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPurchaseOrderStatus(
  value: unknown,
): value is PurchaseOrderStatus {
  return value === "draft" || value === "approved" || value === "sent";
}

function qtyOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

async function getSupabaseForUser(): Promise<
  | {
      ok: true;
      supabase: Awaited<ReturnType<typeof createClerkClient>>;
      userId: string;
    }
  | PurchaseOrdersListFailed
> {
  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return { ok: false, reason: "unauthenticated" };
  }

  const token = (await getToken({ template: "supabase" })) ?? "";
  if (token.length === 0) {
    return { ok: false, reason: "missing_clerk_jwt_template" };
  }

  const fetchSupabaseJwt = async (): Promise<string | null> => token;

  try {
    const supabase = await createClerkClient(fetchSupabaseJwt);
    return { ok: true, supabase, userId };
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
}

export async function loadPurchaseOrdersList(): Promise<PurchaseOrdersListPayload> {
  const clientResult = await getSupabaseForUser();
  if (!clientResult.ok) {
    return clientResult;
  }
  const { supabase, userId } = clientResult;

  const { data: storeRow, error: storeError } = await supabase
    .from("stores")
    .select("id")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeError !== null) {
    return {
      ok: false,
      reason: "query_failed",
      message: storeError.message,
    };
  }

  if (storeRow === null || typeof storeRow.id !== "string") {
    return {
      ok: true,
      orders: [],
      counts: { all: 0, draft: 0, approved: 0, sent: 0 },
    };
  }

  const storeId = storeRow.id;

  const { data: rawRows, error: poError } = await supabase
    .from("purchase_orders")
    .select(
      `
      id,
      status,
      generated_at,
      approved_at,
      notes,
      purchase_order_items ( recommended_quantity )
    `,
    )
    .eq("store_id", storeId)
    .order("generated_at", { ascending: false });

  if (poError !== null) {
    return {
      ok: false,
      reason: "query_failed",
      message: poError.message,
    };
  }

  const orders: PurchaseOrderListRow[] = [];
  let draft = 0;
  let approved = 0;
  let sent = 0;

  for (const rowUnknown of rawRows ?? []) {
    if (!isRecord(rowUnknown)) continue;
    const id = rowUnknown.id;
    const statusRaw = rowUnknown.status;
    const generatedRaw = rowUnknown.generated_at;
    const approvedRaw = rowUnknown.approved_at;
    const notesRaw = rowUnknown.notes;
    const itemsRaw = rowUnknown.purchase_order_items;

    if (typeof id !== "string") continue;
    if (!isPurchaseOrderStatus(statusRaw)) continue;
    if (typeof generatedRaw !== "string") continue;

    if (statusRaw === "draft") draft += 1;
    else if (statusRaw === "approved") approved += 1;
    else sent += 1;

    let itemCount = 0;
    let totalRecommendedUnits = 0;
    if (Array.isArray(itemsRaw)) {
      itemCount = itemsRaw.length;
      for (const item of itemsRaw) {
        if (isRecord(item)) {
          totalRecommendedUnits += qtyOrZero(item.recommended_quantity);
        }
      }
    }

    orders.push({
      id,
      status: statusRaw,
      generatedAt: generatedRaw,
      approvedAt: typeof approvedRaw === "string" ? approvedRaw : null,
      notes: typeof notesRaw === "string" ? notesRaw : null,
      itemCount,
      totalRecommendedUnits,
    });
  }

  const all = orders.length;

  return {
    ok: true,
    orders,
    counts: { all, draft, approved, sent },
  };
}

function parseProduct(
  raw: unknown,
): { id: string; sku: string | null; name: string } | null {
  if (!isRecord(raw)) return null;
  const id = raw.id;
  const sku = raw.sku;
  const name = raw.name;
  if (typeof id !== "string") return null;
  return {
    id,
    sku: typeof sku === "string" ? sku : null,
    name: typeof name === "string" ? name : "",
  };
}

export async function loadPurchaseOrderDetail(
  purchaseOrderId: string,
): Promise<PurchaseOrderDetailPayload> {
  if (purchaseOrderId.length === 0) {
    return { ok: false, reason: "query_failed", message: "Invalid id." };
  }

  const clientResult = await getSupabaseForUser();
  if (!clientResult.ok) {
    return clientResult;
  }
  const { supabase, userId } = clientResult;

  const { data: storeRow, error: storeError } = await supabase
    .from("stores")
    .select("id")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeError !== null) {
    return {
      ok: false,
      reason: "query_failed",
      message: storeError.message,
    };
  }

  if (storeRow === null || typeof storeRow.id !== "string") {
    return { ok: false, reason: "query_failed", message: "Store not found." };
  }

  const storeId = storeRow.id;

  const { data: poRow, error: poError } = await supabase
    .from("purchase_orders")
    .select(
      `
      id,
      store_id,
      status,
      generated_at,
      approved_at,
      notes,
      purchase_order_items (
        id,
        recommended_quantity,
        approved_quantity,
        reasoning,
        unit_price,
        products ( id, sku, name )
      )
    `,
    )
    .eq("id", purchaseOrderId)
    .eq("store_id", storeId)
    .maybeSingle();

  if (poError !== null) {
    return {
      ok: false,
      reason: "query_failed",
      message: poError.message,
    };
  }

  if (poRow === null || !isRecord(poRow)) {
    return { ok: false, reason: "query_failed", message: "Not found." };
  }

  const poId = poRow.id;
  const poStoreId = poRow.store_id;
  const statusRaw = poRow.status;
  const generatedRaw = poRow.generated_at;
  const approvedRaw = poRow.approved_at;
  const notesRaw = poRow.notes;
  const linesRaw = poRow.purchase_order_items;

  if (typeof poId !== "string" || typeof poStoreId !== "string") {
    return { ok: false, reason: "query_failed", message: "Invalid row." };
  }
  if (!isPurchaseOrderStatus(statusRaw)) {
    return { ok: false, reason: "query_failed", message: "Invalid status." };
  }
  if (typeof generatedRaw !== "string") {
    return { ok: false, reason: "query_failed", message: "Invalid dates." };
  }

  let historicalPriceRows: Awaited<
    ReturnType<typeof fetchPurchaseOrderLinePriceEvents>
  > = [];
  try {
    const allEvents = await fetchPurchaseOrderLinePriceEvents(supabase, storeId);
    historicalPriceRows = allEvents.filter((e) => e.purchase_order_id !== poId);
  } catch (e: unknown) {
    return {
      ok: false,
      reason: "query_failed",
      message: e instanceof Error ? e.message : "Failed to load price context.",
    };
  }

  const lines: PurchaseOrderLineDetail[] = [];

  if (Array.isArray(linesRaw)) {
    for (const lineUnknown of linesRaw) {
      if (!isRecord(lineUnknown)) continue;
      const lineId = lineUnknown.id;
      const rec = lineUnknown.recommended_quantity;
      const appr = lineUnknown.approved_quantity;
      const unitPriceRaw = lineUnknown.unit_price;
      const reasoning =
        typeof lineUnknown.reasoning === "string" ? lineUnknown.reasoning : null;
      const productRaw = lineUnknown.products;
      const product = parseProduct(productRaw);
      if (typeof lineId !== "string" || product === null) continue;

      const recommendedQuantity = qtyOrZero(rec);
      const approvedQuantity =
        typeof appr === "number" && Number.isFinite(appr) ? appr : null;
      const unitPrice =
        typeof unitPriceRaw === "number" && Number.isFinite(unitPriceRaw)
          ? unitPriceRaw
          : null;

      const priceOut = computeLinePriceChangeForDetail(
        product.id,
        unitPrice,
        generatedRaw,
        historicalPriceRows,
      );

      const base: PurchaseOrderLineDetail = {
        id: lineId,
        recommendedQuantity,
        approvedQuantity,
        reasoning,
        productId: product.id,
        sku: product.sku ?? "—",
        productName: product.name.length > 0 ? product.name : "(Unnamed)",
        status: statusForQty(recommendedQuantity),
        unitPrice,
      };

      if (priceOut.priceChanged) {
        base.priceChanged = true;
        base.previousPrice = priceOut.previousPrice;
        base.newPrice = priceOut.newPrice;
        base.priceChangePct = priceOut.priceChangePct;
        base.priceChangeFlag = priceOut.priceChangeFlag;
      }

      lines.push(base);
    }
  }

  return {
    ok: true,
    purchaseOrder: {
      id: poId,
      storeId: poStoreId,
      status: statusRaw,
      generatedAt: generatedRaw,
      approvedAt: typeof approvedRaw === "string" ? approvedRaw : null,
      notes: typeof notesRaw === "string" ? notesRaw : null,
    },
    lines,
  };
}
