import {
  PREFERRED_UNIT_SLUGS,
  type CurrencyCode,
  type DateFormatSlug,
  type PreferredUnitSlug,
} from "@/lib/settings/constants";
import type { Store } from "@/lib/supabase/types";

/** Safe defaults when migrating existing rows before new columns exist. */
export function withStoreFieldDefaults(store: Store): Store {
  const rows = store as unknown as Record<string, unknown>;

  const low_stock_threshold_days =
    typeof rows.low_stock_threshold_days === "number"
      ? rows.low_stock_threshold_days
      : 30;

  const preferred_unit_raw = rows.preferred_unit;
  const preferredCandidate =
    typeof preferred_unit_raw === "string" ? preferred_unit_raw.trim().toLowerCase() : "";
  const preferred_unit = (PREFERRED_UNIT_SLUGS as readonly string[]).includes(preferredCandidate)
    ? (preferredCandidate as PreferredUnitSlug)
    : ("each" as PreferredUnitSlug);

  const digest = rows.notification_digest;
  const notification_digest = digest === "off" ? "off" : "weekly";

  const notification_low_stock =
    typeof rows.notification_low_stock === "boolean"
      ? rows.notification_low_stock
      : true;

  const notification_po_reminders =
    typeof rows.notification_po_reminders === "boolean"
      ? rows.notification_po_reminders
      : true;

  const date_format_raw = rows.date_format;
  const date_format: DateFormatSlug =
    date_format_raw === "DD/MM/YYYY" ||
    date_format_raw === "YYYY-MM-DD" ||
    date_format_raw === "MM/DD/YYYY"
      ? date_format_raw
      : "MM/DD/YYYY";

  const currency_raw = rows.currency;
  const currency: CurrencyCode =
    currency_raw === "CAD" || currency_raw === "EUR" || currency_raw === "GBP"
      ? currency_raw
      : currency_raw === "USD"
        ? "USD"
        : "USD";

  return {
    ...store,
    address: typeof rows.address === "string" ? rows.address : null,
    phone: typeof rows.phone === "string" ? rows.phone : null,
    tax_id: typeof rows.tax_id === "string" ? rows.tax_id : null,
    low_stock_threshold_days,
    preferred_unit,
    notification_digest,
    notification_low_stock,
    notification_po_reminders,
    date_format,
    currency,
  };
}
