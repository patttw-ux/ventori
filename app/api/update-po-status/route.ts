import { auth } from "@clerk/nextjs/server";

import { createClerkClient } from "@/lib/supabase/server";
import type { PurchaseOrderStatus } from "@/lib/supabase/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPurchaseOrderStatus(value: unknown): value is PurchaseOrderStatus {
  return value === "draft" || value === "approved" || value === "sent";
}

function parsePostBody(value: unknown): { purchase_order_id: string; status: PurchaseOrderStatus } | null {
  if (!isRecord(value)) return null;
  const id = value.purchase_order_id;
  const status = value.status;
  if (typeof id !== "string" || id.length === 0) return null;
  if (!isPurchaseOrderStatus(status)) return null;
  return { purchase_order_id: id, status };
}

function parseDeleteBody(value: unknown): { purchase_order_id: string } | null {
  if (!isRecord(value)) return null;
  const id = value.purchase_order_id;
  if (typeof id !== "string" || id.length === 0) return null;
  return { purchase_order_id: id };
}

async function resolveStoreId(
  supabase: Awaited<ReturnType<typeof createClerkClient>>,
  clerkUserId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("stores")
    .select("id")
    .eq("clerk_user_id", clerkUserId)
    .limit(1)
    .maybeSingle();
  if (error !== null || data === null || typeof data.id !== "string") {
    return null;
  }
  return data.id;
}

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = parsePostBody(rawBody);
  if (parsed === null) {
    return Response.json(
      { error: "Body must include purchase_order_id and a valid status." },
      { status: 400 },
    );
  }

  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const token = (await getToken({ template: "supabase" })) ?? "";
  if (token.length === 0) {
    return Response.json(
      { error: "Missing Supabase JWT. Sign in again." },
      { status: 401 },
    );
  }

  const fetchSupabaseJwt = async (): Promise<string | null> => token;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Server error.";
    return Response.json({ error: message }, { status: 500 });
  }

  const storeId = await resolveStoreId(supabase, userId);
  if (storeId === null) {
    return Response.json({ error: "Store not found." }, { status: 404 });
  }

  const { data: existing, error: fetchError } = await supabase
    .from("purchase_orders")
    .select("id, store_id, status, approved_at")
    .eq("id", parsed.purchase_order_id)
    .maybeSingle();

  if (fetchError !== null) {
    return Response.json({ error: fetchError.message }, { status: 500 });
  }

  if (existing === null) {
    return Response.json({ error: "Purchase order not found." }, { status: 404 });
  }

  if (existing.store_id !== storeId) {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }

  const current = existing.status as PurchaseOrderStatus;
  const next = parsed.status;

  const nowIso = new Date().toISOString();

  let updatePayload: {
    status: PurchaseOrderStatus;
    approved_at?: string;
  };

  if (current === "draft" && next === "approved") {
    updatePayload = { status: "approved", approved_at: nowIso };
  } else if (current === "approved" && next === "sent") {
    const approvedAtMissing =
      existing.approved_at === null || existing.approved_at === undefined;
    updatePayload = approvedAtMissing
      ? { status: "sent", approved_at: nowIso }
      : { status: "sent" };
  } else {
    return Response.json(
      {
        error: `Cannot transition from "${current}" to "${next}".`,
      },
      { status: 400 },
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("purchase_orders")
    .update(updatePayload)
    .eq("id", parsed.purchase_order_id)
    .eq("store_id", storeId)
    .select()
    .single();

  if (updateError !== null) {
    return Response.json({ error: updateError.message }, { status: 500 });
  }

  return Response.json({ purchase_order: updated });
}

export async function DELETE(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = parseDeleteBody(rawBody);
  if (parsed === null) {
    return Response.json(
      { error: "Body must include purchase_order_id." },
      { status: 400 },
    );
  }

  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const token = (await getToken({ template: "supabase" })) ?? "";
  if (token.length === 0) {
    return Response.json(
      { error: "Missing Supabase JWT. Sign in again." },
      { status: 401 },
    );
  }

  const fetchSupabaseJwt = async (): Promise<string | null> => token;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Server error.";
    return Response.json({ error: message }, { status: 500 });
  }

  const storeId = await resolveStoreId(supabase, userId);
  if (storeId === null) {
    return Response.json({ error: "Store not found." }, { status: 404 });
  }

  const { data: existing, error: fetchError } = await supabase
    .from("purchase_orders")
    .select("id, store_id, status")
    .eq("id", parsed.purchase_order_id)
    .maybeSingle();

  if (fetchError !== null) {
    return Response.json({ error: fetchError.message }, { status: 500 });
  }

  if (existing === null) {
    return Response.json({ error: "Purchase order not found." }, { status: 404 });
  }

  if (existing.store_id !== storeId) {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }

  if (existing.status !== "draft") {
    return Response.json(
      { error: "Only draft orders can be deleted." },
      { status: 400 },
    );
  }

  const { error: deleteError } = await supabase
    .from("purchase_orders")
    .delete()
    .eq("id", parsed.purchase_order_id)
    .eq("store_id", storeId);

  if (deleteError !== null) {
    return Response.json({ error: deleteError.message }, { status: 500 });
  }

  return new Response(null, { status: 204 });
}
