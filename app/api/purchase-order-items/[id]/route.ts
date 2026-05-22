import { auth } from "@clerk/nextjs/server";

import { createClerkClient } from "@/lib/supabase/server";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parsePatchBody(value: unknown): { approved_quantity: number } | null {
  if (!isRecord(value)) return null;
  const q = value.approved_quantity;
  if (typeof q !== "number" || !Number.isFinite(q) || q < 0 || !Number.isInteger(q)) {
    return null;
  }
  return { approved_quantity: q };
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id: lineItemId } = await context.params;
  if (typeof lineItemId !== "string" || lineItemId.length === 0) {
    return Response.json({ error: "Invalid line item id." }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = parsePatchBody(rawBody);
  if (parsed === null) {
    return Response.json(
      { error: "Body must include approved_quantity (non-negative integer)." },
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

  const { data: lineRow, error: lineErr } = await supabase
    .from("purchase_order_items")
    .select("id, purchase_order_id")
    .eq("id", lineItemId)
    .maybeSingle();

  if (lineErr !== null) {
    return Response.json({ error: lineErr.message }, { status: 500 });
  }

  if (lineRow === null) {
    return Response.json({ error: "Line item not found." }, { status: 404 });
  }

  const { data: poRow, error: poErr } = await supabase
    .from("purchase_orders")
    .select("id, store_id, status")
    .eq("id", lineRow.purchase_order_id)
    .maybeSingle();

  if (poErr !== null) {
    return Response.json({ error: poErr.message }, { status: 500 });
  }

  if (poRow === null) {
    return Response.json({ error: "Purchase order not found." }, { status: 404 });
  }

  if (poRow.store_id !== storeId) {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }

  if (poRow.status !== "draft") {
    return Response.json(
      { error: "Quantities can only be edited while the order is a draft." },
      { status: 400 },
    );
  }

  const { data: updated, error: updateErr } = await supabase
    .from("purchase_order_items")
    .update({ approved_quantity: parsed.approved_quantity })
    .eq("id", lineItemId)
    .select()
    .single();

  if (updateErr !== null) {
    return Response.json({ error: updateErr.message }, { status: 500 });
  }

  return Response.json({ purchase_order_item: updated });
}
