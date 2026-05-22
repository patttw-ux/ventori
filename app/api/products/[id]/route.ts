import { auth } from "@clerk/nextjs/server";

import {
  isProductCategory,
  type ProductCategory,
} from "@/lib/products/category";
import { createClerkClient } from "@/lib/supabase/server";
import type { ProductUpdate } from "@/lib/supabase/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  if (typeof id !== "string" || id.length === 0) {
    return Response.json({ error: "Invalid product id." }, { status: 400 });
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

  const patch: ProductUpdate = {};

  if ("category" in rawBody) {
    const v = rawBody.category;
    if (!isProductCategory(v)) {
      return Response.json(
        { error: "category must be one of finished_good, raw_material, part, third_party, other." },
        { status: 400 },
      );
    }
    const next: ProductCategory = v;
    patch.category = next;
  }

  const fieldCount = Object.keys(patch).filter(
    (k) => patch[k as keyof ProductUpdate] !== undefined,
  ).length;
  if (fieldCount === 0) {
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

  const { data: productRow, error: productLookupErr } = await supabase
    .from("products")
    .select("id, store_id")
    .eq("id", id)
    .maybeSingle();

  if (productLookupErr !== null) {
    return Response.json({ error: productLookupErr.message }, { status: 500 });
  }
  if (productRow === null || productRow.store_id !== storeRow.id) {
    return Response.json({ error: "Product not found." }, { status: 404 });
  }

  const { data: updated, error: updateErr } = await supabase
    .from("products")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (updateErr !== null) {
    return Response.json({ error: updateErr.message }, { status: 500 });
  }

  return Response.json({ product: updated });
}
