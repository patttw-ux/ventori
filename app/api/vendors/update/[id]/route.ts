import { auth } from "@clerk/nextjs/server";

import { createClerkClient } from "@/lib/supabase/server";
import type { VendorUpdate } from "@/lib/supabase/types";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  if (typeof id !== "string" || id.length === 0) {
    return Response.json({ error: "Invalid vendor id." }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isRecord(rawBody)) {
    return Response.json({ error: "Body must be a JSON object." }, { status: 400 });
  }

  const patch: VendorUpdate = {};

  if ("name" in rawBody) {
    const v = rawBody.name;
    if (typeof v !== "string" || v.trim().length < 1) {
      return Response.json({ error: "name must be a non-empty string." }, { status: 400 });
    }
    patch.name = v.trim();
  }

  if ("contact_name" in rawBody) {
    const v = rawBody.contact_name;
    if (v !== null && typeof v !== "string") {
      return Response.json({ error: "contact_name must be a string or null." }, { status: 400 });
    }
    patch.contact_name =
      typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
  }

  if ("contact_email" in rawBody) {
    const v = rawBody.contact_email;
    if (v !== null && typeof v !== "string") {
      return Response.json({ error: "contact_email must be a string or null." }, { status: 400 });
    }
    const t = typeof v === "string" ? v.trim() : "";
    if (t.length > 0 && !EMAIL_REGEX.test(t)) {
      return Response.json({ error: "contact_email is not a valid email." }, { status: 400 });
    }
    patch.contact_email = t.length === 0 ? null : t;
  }

  if ("contact_phone" in rawBody) {
    const v = rawBody.contact_phone;
    if (v !== null && typeof v !== "string") {
      return Response.json({ error: "contact_phone must be a string or null." }, { status: 400 });
    }
    patch.contact_phone =
      typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
  }

  if ("lead_time_days" in rawBody) {
    const v = rawBody.lead_time_days;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 365) {
      return Response.json(
        { error: "lead_time_days must be an integer between 1 and 365." },
        { status: 400 },
      );
    }
    patch.lead_time_days = v;
  }

  if ("minimum_order_value" in rawBody) {
    const v = rawBody.minimum_order_value;
    if (v !== null && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) {
      return Response.json(
        { error: "minimum_order_value must be a non-negative number or null." },
        { status: 400 },
      );
    }
    patch.minimum_order_value = v === null ? null : typeof v === "number" ? v : null;
  }

  if ("notes" in rawBody) {
    const v = rawBody.notes;
    if (v !== null && typeof v !== "string") {
      return Response.json({ error: "notes must be a string or null." }, { status: 400 });
    }
    const t = typeof v === "string" ? v.slice(0, 200) : "";
    patch.notes = t.trim().length === 0 ? null : t.trim();
  }

  const keys = Object.keys(patch).filter(
    (k) => patch[k as keyof VendorUpdate] !== undefined,
  );
  if (keys.length === 0) {
    return Response.json({ error: "Provide at least one field to update." }, { status: 400 });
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

  const { data: storeRow, error: storeErr } = await supabase
    .from("stores")
    .select("id")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeErr !== null) {
    return Response.json({ error: storeErr.message }, { status: 500 });
  }
  if (storeRow === null || typeof storeRow.id !== "string") {
    return Response.json({ error: "No store found for this account." }, { status: 404 });
  }

  const { data: vendorRow, error: vendorLookupErr } = await supabase
    .from("vendors")
    .select("id, store_id")
    .eq("id", id)
    .maybeSingle();

  if (vendorLookupErr !== null) {
    return Response.json({ error: vendorLookupErr.message }, { status: 500 });
  }
  if (vendorRow === null || vendorRow.store_id !== storeRow.id) {
    return Response.json({ error: "Vendor not found." }, { status: 404 });
  }

  const { data: updated, error: updateErr } = await supabase
    .from("vendors")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (updateErr !== null) {
    return Response.json({ error: updateErr.message }, { status: 500 });
  }

  return Response.json({ vendor: updated });
}
