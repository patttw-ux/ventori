import { auth } from "@clerk/nextjs/server";

import {
  CURRENCY_CODES,
  DATE_FORMAT_SLUGS,
  INDUSTRY_SLUGS,
  PREFERRED_UNIT_SLUGS,
  REORDER_FREQUENCY_SLUGS,
  type CurrencyCode,
  type DateFormatSlug,
  type IndustrySlug,
  type PreferredUnitSlug,
  type ReorderFrequencySlug,
} from "@/lib/settings/constants";
import { createClerkClient } from "@/lib/supabase/server";
import type { Store, StoreUpdate } from "@/lib/supabase/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isIndustrySlug(value: string): value is IndustrySlug {
  return (INDUSTRY_SLUGS as readonly string[]).includes(value);
}

function isReorderFrequencySlug(value: string): value is ReorderFrequencySlug {
  return (REORDER_FREQUENCY_SLUGS as readonly string[]).includes(value);
}

function isCurrencyCode(value: string): value is CurrencyCode {
  return (CURRENCY_CODES as readonly string[]).includes(value);
}

function isPreferredUnitSlug(value: string): value is PreferredUnitSlug {
  const lower = value.toLowerCase();
  return (PREFERRED_UNIT_SLUGS as readonly string[]).includes(lower);
}

function isDateFormatSlug(value: string): value is DateFormatSlug {
  return (DATE_FORMAT_SLUGS as readonly string[]).includes(value);
}

function parseUpdateBody(raw: unknown): {
  patch: StoreUpdate;
  errors: string[];
} {
  const errors: string[] = [];
  const patch: StoreUpdate = {};

  if (!isRecord(raw)) {
    errors.push("Body must be a JSON object.");
    return { patch, errors };
  }

  if ("name" in raw) {
    const v = raw.name;
    if (typeof v !== "string") {
      errors.push("name must be a string.");
    } else {
      const trimmed = v.trim();
      if (trimmed.length < 1) {
        errors.push("name must be at least 1 character.");
      } else {
        patch.name = trimmed;
      }
    }
  }

  if ("industry" in raw) {
    const v = raw.industry;
    if (typeof v !== "string") {
      errors.push("industry must be a string.");
    } else if (!isIndustrySlug(v)) {
      errors.push("industry is invalid.");
    } else {
      patch.industry = v;
    }
  }

  if ("default_lead_time_days" in raw) {
    const v = raw.default_lead_time_days;
    if (typeof v !== "number" || !Number.isInteger(v)) {
      errors.push("default_lead_time_days must be an integer.");
    } else if (v < 1 || v > 365) {
      errors.push("default_lead_time_days must be between 1 and 365.");
    } else {
      patch.default_lead_time_days = v;
    }
  }

  if ("safety_stock_days" in raw) {
    const v = raw.safety_stock_days;
    if (typeof v !== "number" || !Number.isInteger(v)) {
      errors.push("safety_stock_days must be an integer.");
    } else if (v < 0 || v > 90) {
      errors.push("safety_stock_days must be between 0 and 90.");
    } else {
      patch.safety_stock_days = v;
    }
  }

  if ("reorder_frequency" in raw) {
    const v = raw.reorder_frequency;
    if (typeof v !== "string") {
      errors.push("reorder_frequency must be a string.");
    } else if (!isReorderFrequencySlug(v)) {
      errors.push("reorder_frequency is invalid.");
    } else {
      patch.reorder_frequency = v;
    }
  }

  if ("currency" in raw) {
    const v = raw.currency;
    if (typeof v !== "string") {
      errors.push("currency must be a string.");
    } else if (!isCurrencyCode(v)) {
      errors.push("currency is invalid.");
    } else {
      patch.currency = v;
    }
  }

  if ("address" in raw) {
    const v = raw.address;
    if (v !== null && typeof v !== "string") {
      errors.push("address must be a string or null.");
    } else {
      const t = typeof v === "string" ? v.trim() : "";
      patch.address = t.length === 0 ? null : t;
    }
  }

  if ("phone" in raw) {
    const v = raw.phone;
    if (v !== null && typeof v !== "string") {
      errors.push("phone must be a string or null.");
    } else {
      const t = typeof v === "string" ? v.trim() : "";
      patch.phone = t.length === 0 ? null : t;
    }
  }

  if ("tax_id" in raw) {
    const v = raw.tax_id;
    if (v !== null && typeof v !== "string") {
      errors.push("tax_id must be a string or null.");
    } else {
      const t = typeof v === "string" ? v.trim() : "";
      patch.tax_id = t.length === 0 ? null : t;
    }
  }

  if ("low_stock_threshold_days" in raw) {
    const v = raw.low_stock_threshold_days;
    if (typeof v !== "number" || !Number.isInteger(v)) {
      errors.push("low_stock_threshold_days must be an integer.");
    } else if (v < 7 || v > 90) {
      errors.push("low_stock_threshold_days must be between 7 and 90.");
    } else {
      patch.low_stock_threshold_days = v;
    }
  }

  if ("preferred_unit" in raw) {
    const v = raw.preferred_unit;
    if (typeof v !== "string") {
      errors.push("preferred_unit must be a string.");
    } else if (!isPreferredUnitSlug(v)) {
      errors.push("preferred_unit is invalid.");
    } else {
      patch.preferred_unit = v.toLowerCase() as PreferredUnitSlug;
    }
  }

  if ("notification_digest" in raw) {
    const v = raw.notification_digest;
    if (typeof v !== "string") {
      errors.push("notification_digest must be a string.");
    } else if (v !== "weekly" && v !== "off") {
      errors.push("notification_digest is invalid.");
    } else {
      patch.notification_digest = v;
    }
  }

  if ("notification_low_stock" in raw) {
    const v = raw.notification_low_stock;
    if (typeof v !== "boolean") {
      errors.push("notification_low_stock must be a boolean.");
    } else {
      patch.notification_low_stock = v;
    }
  }

  if ("notification_po_reminders" in raw) {
    const v = raw.notification_po_reminders;
    if (typeof v !== "boolean") {
      errors.push("notification_po_reminders must be a boolean.");
    } else {
      patch.notification_po_reminders = v;
    }
  }

  if ("date_format" in raw) {
    const v = raw.date_format;
    if (typeof v !== "string") {
      errors.push("date_format must be a string.");
    } else if (!isDateFormatSlug(v)) {
      errors.push("date_format is invalid.");
    } else {
      patch.date_format = v;
    }
  }

  return { patch, errors };
}

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { patch, errors } = parseUpdateBody(rawBody);
  if (errors.length > 0) {
    return Response.json({ error: errors[0] }, { status: 400 });
  }

  const keys = Object.keys(patch).filter(
    (k) => patch[k as keyof StoreUpdate] !== undefined,
  );
  if (keys.length === 0) {
    return Response.json(
      { error: "Provide at least one field to update." },
      { status: 400 },
    );
  }

  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const fetchSupabaseJwt = async (): Promise<string | null> =>
    (await getToken({ template: "supabase" })) ?? null;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    return Response.json({ error: message }, { status: 500 });
  }

  const { data: storeRow, error: storeLookupError } = await supabase
    .from("stores")
    .select("id")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeLookupError !== null) {
    return Response.json({ error: storeLookupError.message }, { status: 500 });
  }

  if (
    storeRow === null ||
    typeof storeRow.id !== "string" ||
    storeRow.id.length === 0
  ) {
    return Response.json({ error: "No store found for this account." }, { status: 404 });
  }

  const { data: updated, error: updateError } = await supabase
    .from("stores")
    .update(patch)
    .eq("id", storeRow.id)
    .select()
    .single();

  if (updateError !== null) {
    return Response.json({ error: updateError.message }, { status: 500 });
  }

  return Response.json({ store: updated as Store });
}
