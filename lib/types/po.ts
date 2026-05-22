/**
 * Purchase order recommendation shape returned by Claude (plus server-added metadata).
 */

export const PENDING_PO_STORAGE_KEY = "ventori_pending_po";

export type PriceChangeFlag = "increase" | "decrease" | null;

export interface PoItem {
  sku: string;
  name: string;
  qty_sold_ytd: number;
  avg_monthly_velocity: number;
  recommended_order_qty: number;
  reasoning: string;
  unit_price?: number;
  price_changed?: boolean;
  previous_price?: number;
  new_price?: number;
  price_change_pct?: number;
  price_change_flag?: PriceChangeFlag;
}

export interface PoResponse {
  items: PoItem[];
  summary: string;
  generated_at: string;
}

export type SalesPayload =
  | { format: "tabular"; headers: string[]; rows: Record<string, string>[] }
  | { format: "pdf"; text: string };

function optionalFiniteNumber(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function optionalBoolean(value: unknown): boolean {
  return value === undefined || value === null || typeof value === "boolean";
}

function optionalPriceChangeFlag(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "increase" ||
    value === "decrease"
  );
}

function isPoItem(value: unknown): value is PoItem {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  if (
    typeof v.sku !== "string" ||
    typeof v.name !== "string" ||
    typeof v.qty_sold_ytd !== "number" ||
    typeof v.avg_monthly_velocity !== "number" ||
    typeof v.recommended_order_qty !== "number" ||
    typeof v.reasoning !== "string"
  ) {
    return false;
  }
  if (!optionalFiniteNumber(v.unit_price)) return false;
  if (!optionalFiniteNumber(v.previous_price)) return false;
  if (!optionalFiniteNumber(v.new_price)) return false;
  if (!optionalFiniteNumber(v.price_change_pct)) return false;
  if (!optionalBoolean(v.price_changed)) return false;
  if (!optionalPriceChangeFlag(v.price_change_flag)) return false;
  return true;
}

/** Validates Claude JSON output before attaching generated_at. */
export function isPoBody(value: unknown): value is Pick<PoResponse, "items" | "summary"> {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  if (typeof v.summary !== "string") {
    return false;
  }
  if (!Array.isArray(v.items)) {
    return false;
  }
  return v.items.every((item) => isPoItem(item));
}

export function isPoResponse(value: unknown): value is PoResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return (
    typeof v.generated_at === "string" &&
    typeof v.summary === "string" &&
    Array.isArray(v.items) &&
    v.items.every((item) => isPoItem(item))
  );
}

export function isApprovePoSuccessBody(
  value: unknown,
): value is { purchase_order_id: string } {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return typeof v.purchase_order_id === "string" && v.purchase_order_id.length > 0;
}
