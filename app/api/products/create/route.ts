import { auth } from "@clerk/nextjs/server";

import {
  DEFAULT_PRODUCT_CATEGORY,
  parseProductCategory,
  type ProductCategory,
} from "@/lib/products/category";
import { PREFERRED_UNIT_SLUGS } from "@/lib/settings/constants";
import { createClerkClient } from "@/lib/supabase/server";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function preferredUnitFallback(raw: unknown): string {
  if (typeof raw !== "string" || raw.trim().length === 0) return "each";
  const lower = raw.trim().toLowerCase();
  return (PREFERRED_UNIT_SLUGS as readonly string[]).includes(lower) ? lower : "each";
}

interface ParsedCreateBody {
  sku: string;
  name: string;
  unit: string | null;
  category: ProductCategory;
}

function parseCreateBody(raw: unknown): ParsedCreateBody | null {
  if (!isRecord(raw)) return null;
  const sku = raw.sku;
  const name = raw.name;
  const unitRaw = raw.unit;
  const categoryRaw = raw.category;
  if (typeof sku !== "string" || typeof name !== "string") return null;
  return {
    sku: sku.trim(),
    name: name.trim(),
    unit:
      unitRaw === undefined || unitRaw === null
        ? null
        : typeof unitRaw === "string"
          ? unitRaw.trim() || null
          : null,
    category: parseProductCategory(categoryRaw, DEFAULT_PRODUCT_CATEGORY),
  };
}

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = parseCreateBody(rawBody);
  if (parsed === null) {
    return Response.json(
      { error: "Body must include string sku and string name." },
      { status: 400 },
    );
  }

  if (parsed.sku.length === 0) {
    return Response.json({ error: "SKU is required." }, { status: 400 });
  }

  if (parsed.name.length === 0) {
    return Response.json({ error: "Name is required." }, { status: 400 });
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

  const { data: existingStore, error: storeLookupError } = await supabase
    .from("stores")
    .select("id, preferred_unit")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeLookupError !== null) {
    return Response.json({ error: storeLookupError.message }, { status: 500 });
  }

  let storeId: string;
  if (existingStore !== null && typeof existingStore.id === "string") {
    storeId = existingStore.id;
  } else {
    const { data: insertedStore, error: storeInsertError } = await supabase
      .from("stores")
      .insert({
        clerk_user_id: userId,
        name: "My Store",
      })
      .select("id")
      .single();

    if (storeInsertError !== null || insertedStore === null) {
      return Response.json(
        { error: storeInsertError?.message ?? "Could not create store." },
        { status: 500 },
      );
    }
    storeId = insertedStore.id;
  }

  const { data: storePrefRow } = await supabase
    .from("stores")
    .select("preferred_unit")
    .eq("id", storeId)
    .maybeSingle();

  const { data: skuHit, error: skuErr } = await supabase
    .from("products")
    .select("id")
    .eq("store_id", storeId)
    .eq("sku", parsed.sku)
    .limit(1)
    .maybeSingle();

  if (skuErr !== null) {
    return Response.json({ error: skuErr.message }, { status: 500 });
  }

  if (skuHit !== null) {
    return Response.json({ error: "A product with this SKU already exists." }, { status: 409 });
  }

  const prefUnknown =
    storePrefRow !== null && typeof storePrefRow === "object"
      ? (storePrefRow as Record<string, unknown>).preferred_unit
      : null;
  const unitValue: string | null =
    parsed.unit ?? preferredUnitFallback(prefUnknown);

  const { data: inserted, error: insertErr } = await supabase
    .from("products")
    .insert({
      store_id: storeId,
      sku: parsed.sku,
      name: parsed.name,
      unit: unitValue,
      category: parsed.category,
    })
    .select()
    .single();

  if (insertErr !== null || inserted === null) {
    return Response.json(
      { error: insertErr?.message ?? "Could not create product." },
      { status: 500 },
    );
  }

  return Response.json(inserted);
}
