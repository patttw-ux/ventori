import { auth } from "@clerk/nextjs/server";

import { createClerkClient } from "@/lib/supabase/server";
import type { Vendor } from "@/lib/supabase/types";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isRecord(rawBody)) {
    return Response.json({ error: "Body must be a JSON object." }, { status: 400 });
  }

  const nameRaw = rawBody.name;
  if (typeof nameRaw !== "string" || nameRaw.trim().length < 1) {
    return Response.json({ error: "Vendor name is required." }, { status: 400 });
  }
  const name = nameRaw.trim();

  const lt = rawBody.lead_time_days;
  if (typeof lt !== "number" || !Number.isInteger(lt) || lt < 1 || lt > 365) {
    return Response.json(
      { error: "lead_time_days must be an integer between 1 and 365." },
      { status: 400 },
    );
  }

  let contact_name: string | null = null;
  if ("contact_name" in rawBody) {
    const v = rawBody.contact_name;
    if (v !== null && typeof v !== "string") {
      return Response.json({ error: "contact_name must be a string or null." }, { status: 400 });
    }
    contact_name =
      typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
  }

  let contact_email: string | null = null;
  if ("contact_email" in rawBody) {
    const v = rawBody.contact_email;
    if (v !== null && typeof v !== "string") {
      return Response.json({ error: "contact_email must be a string or null." }, { status: 400 });
    }
    const t = typeof v === "string" ? v.trim() : "";
    if (t.length > 0 && !EMAIL_REGEX.test(t)) {
      return Response.json({ error: "contact_email is not a valid email." }, { status: 400 });
    }
    contact_email = t.length === 0 ? null : t;
  }

  let contact_phone: string | null = null;
  if ("contact_phone" in rawBody) {
    const v = rawBody.contact_phone;
    if (v !== null && typeof v !== "string") {
      return Response.json({ error: "contact_phone must be a string or null." }, { status: 400 });
    }
    contact_phone =
      typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
  }

  let minimum_order_value: number | null = null;
  if ("minimum_order_value" in rawBody) {
    const v = rawBody.minimum_order_value;
    if (v !== null && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) {
      return Response.json(
        { error: "minimum_order_value must be a non-negative number or null." },
        { status: 400 },
      );
    }
    minimum_order_value = v === null ? null : typeof v === "number" ? v : null;
  }

  let notes: string | null = null;
  if ("notes" in rawBody) {
    const v = rawBody.notes;
    if (v !== null && typeof v !== "string") {
      return Response.json({ error: "notes must be a string or null." }, { status: 400 });
    }
    const t = typeof v === "string" ? v.slice(0, 200) : "";
    notes = t.trim().length === 0 ? null : t.trim();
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

  const { data: row, error: insertErr } = await supabase
    .from("vendors")
    .insert({
      store_id: storeRow.id,
      name,
      contact_name,
      contact_email,
      contact_phone,
      lead_time_days: lt,
      minimum_order_value,
      notes,
    })
    .select()
    .single();

  if (insertErr !== null) {
    return Response.json({ error: insertErr.message }, { status: 500 });
  }

  return Response.json({ vendor: row as Vendor });
}
