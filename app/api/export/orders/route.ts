import { auth } from "@clerk/nextjs/server";

import { toCsvRows } from "@/lib/csv/escape-cell";
import { createClerkClient } from "@/lib/supabase/server";

function formatPoDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

type ItemRowUnknown = Record<string, unknown>;

function qtyStr(v: unknown): string {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v === "string" && v.trim().length > 0) return v.trim();
  return "";
}

function parseProduct(
  raw: unknown,
): { sku: string; name: string } {
  if (typeof raw !== "object" || raw === null) return { sku: "", name: "" };
  const rec = raw as ItemRowUnknown;
  const sku = typeof rec.sku === "string" ? rec.sku : "";
  const name = typeof rec.name === "string" ? rec.name : "";
  return { sku: sku.trim() || "—", name };
}

export async function GET(): Promise<Response> {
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

  const { data: pos, error: poErr } = await supabase
    .from("purchase_orders")
    .select(
      "id, generated_at, status, purchase_order_items ( recommended_quantity, approved_quantity, reasoning, products ( sku, name ) )",
    )
    .eq("store_id", storeRow.id)
    .order("generated_at", { ascending: false });

  if (poErr !== null) {
    return Response.json({ error: poErr.message }, { status: 500 });
  }

  const headers = [
    "PO Date",
    "Status",
    "SKU",
    "Product Name",
    "Recommended Qty",
    "Approved Qty",
    "Reasoning",
  ] as const;

  const rows: string[][] = [];

  const list = Array.isArray(pos) ? pos : [];
  for (const poUnknown of list) {
    if (typeof poUnknown !== "object" || poUnknown === null) continue;
    const po = poUnknown as ItemRowUnknown;
    const ga = po.generated_at;
    const status = po.status;
    const dateStr =
      typeof ga === "string" ? formatPoDate(ga) : "";
    const statusStr = typeof status === "string" ? status : "";

    const itemsRaw = po.purchase_order_items;
    const itemsList = Array.isArray(itemsRaw) ? itemsRaw : [];
    if (itemsList.length === 0) {
      rows.push([dateStr, statusStr, "", "", "", "", ""]);
      continue;
    }

    for (const lineUnknown of itemsList) {
      if (typeof lineUnknown !== "object" || lineUnknown === null) continue;
      const line = lineUnknown as ItemRowUnknown;
      const reasoning = typeof line.reasoning === "string" ? line.reasoning : "";
      const { sku, name } = parseProduct(line.products);

      rows.push([
        dateStr,
        statusStr,
        sku,
        name.length > 0 ? name : "—",
        qtyStr(line.recommended_quantity),
        qtyStr(line.approved_quantity),
        reasoning,
      ]);
    }
  }

  const csv = toCsvRows(headers, rows);
  const today = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ventori-orders-${today}.csv"`,
    },
  });
}
