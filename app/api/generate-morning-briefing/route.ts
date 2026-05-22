import { auth } from "@clerk/nextjs/server";

import {
  DEFAULT_PRODUCT_CATEGORY,
  isReorderEligibleCategory,
  parseProductCategory,
} from "@/lib/products/category";
import { createClerkClient } from "@/lib/supabase/server";

const MODEL = "claude-sonnet-4-20250514";
const MAX_TOKENS = 200;
const TEMPERATURE = 0;

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";

const SYSTEM_PROMPT = `You are Ventori — an AI Chief Operating Officer for a small retail business. You are delivering a tight morning briefing to the store owner before they open: what happened in the numbers overnight, what needs a decision today, and where cash or supply risk sits.

Frame this as a COO morning note, not a generic analyst report: direct, calm, and grounded in the JSON you receive.

Rules without exception:
- Only use SKUs, product names, counts, unit totals, and dates that appear in the JSON. Never invent figures.
- Always name actual SKUs verbatim when you discuss movers or inventory actions.
- Cite exact numbers for draft orders, recommended unit totals, and purchase-order counts (e.g. "3 draft orders", "48 units recommended across 2 PO lines for SKU …").
- Avoid vague hype phrases unless you immediately pair them with counts (do not say "strong momentum" without units and order counts).
- If there are no top movers or nothing material changed, say so plainly with the counts you do have (e.g. "0 top movers in the payload").

Style: modest, factual, conversational; use causal language where natural ("are leading", "ready to approve", "based on …"). Keep 2–3 sentences unless one extra short sentence is needed for clarity.

Hard formatting rules: no exclamation points, no markdown, no headings, no bullets, no greeting, no signoff.`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function qtyOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

type TopMoverBrief = {
  sku: string;
  name: string;
  totalUnitsRecommended: number;
  orderCount: number;
};

function todayYmdUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function ymdFromIso(iso: string): string | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t).toISOString().slice(0, 10);
}

function extractTextFromAnthropic(parsed: unknown): string | null {
  if (!isRecord(parsed)) return null;
  const content = parsed.content;
  if (!Array.isArray(content)) return null;
  for (const block of content) {
    if (!isRecord(block)) continue;
    if (block.type !== "text") continue;
    const text = block.text;
    if (typeof text === "string" && text.length > 0) return text;
  }
  return null;
}

function stripWrappingFences(text: string): string {
  let s = text.trim();
  const fence = /^```(?:[a-z]+)?\s*\n?([\s\S]*?)\n?```$/i;
  const m = fence.exec(s);
  if (m?.[1]) s = m[1].trim();
  if (
    (s.startsWith("\"") && s.endsWith("\"")) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export async function POST(): Promise<Response> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (typeof apiKey !== "string" || apiKey.length === 0) {
    return Response.json(
      { error: "Server is missing ANTHROPIC_API_KEY." },
      { status: 500 },
    );
  }

  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const token = (await getToken({ template: "supabase" })) ?? "";
  if (token.length === 0) {
    return Response.json(
      { error: "Missing Clerk Supabase JWT template." },
      { status: 500 },
    );
  }

  const fetchSupabaseJwt = async (): Promise<string | null> => token;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Supabase client error.";
    return Response.json({ error: msg }, { status: 500 });
  }

  const storeRes = await supabase
    .from("stores")
    .select("id, name")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeRes.error !== null) {
    return Response.json({ error: storeRes.error.message }, { status: 502 });
  }

  const storeRow = storeRes.data;
  if (
    storeRow === null ||
    typeof storeRow.id !== "string" ||
    storeRow.id.length === 0
  ) {
    return Response.json(
      { error: "No store found for this account." },
      { status: 404 },
    );
  }

  const storeName =
    typeof storeRow.name === "string" && storeRow.name.length > 0
      ? storeRow.name
      : "your store";

  const [itemsRes, draftCountRes, latestPoRes] = await Promise.all([
    supabase.from("purchase_order_items").select(`
        product_id,
        purchase_order_id,
        recommended_quantity,
        products ( sku, name, category )
      `),
    supabase
      .from("purchase_orders")
      .select("*", { count: "exact", head: true })
      .eq("status", "draft"),
    supabase
      .from("purchase_orders")
      .select("generated_at")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const firstErr = itemsRes.error ?? draftCountRes.error ?? latestPoRes.error;
  if (firstErr !== null) {
    return Response.json({ error: firstErr.message }, { status: 502 });
  }

  type Agg = {
    sku: string;
    name: string;
    total: number;
    poIds: Set<string>;
  };

  const aggByProduct = new Map<string, Agg>();
  for (const rowUnknown of itemsRes.data ?? []) {
    if (!isRecord(rowUnknown)) continue;
    const productId = rowUnknown.product_id;
    const purchaseOrderId = rowUnknown.purchase_order_id;
    if (typeof productId !== "string" || productId.length === 0) continue;
    if (typeof purchaseOrderId !== "string" || purchaseOrderId.length === 0) {
      continue;
    }
    const recQty = qtyOrZero(rowUnknown.recommended_quantity);

    const prodRaw = rowUnknown.products;
    const prodRecord = Array.isArray(prodRaw) ? prodRaw[0] : prodRaw;
    let skuDisplay = "—";
    let nameDisplay = "—";
    let category = DEFAULT_PRODUCT_CATEGORY;
    if (isRecord(prodRecord)) {
      const sku = prodRecord.sku;
      const name = prodRecord.name;
      if (typeof sku === "string" && sku.trim().length > 0) {
        skuDisplay = sku.trim();
      }
      if (typeof name === "string" && name.length > 0) {
        nameDisplay = name;
      }
      category = parseProductCategory(prodRecord.category, DEFAULT_PRODUCT_CATEGORY);
    }
    if (!isReorderEligibleCategory(category)) continue;

    let agg = aggByProduct.get(productId);
    if (agg === undefined) {
      agg = {
        sku: skuDisplay,
        name: nameDisplay,
        total: 0,
        poIds: new Set<string>(),
      };
      aggByProduct.set(productId, agg);
    }
    agg.total += recQty;
    agg.poIds.add(purchaseOrderId);
  }

  const topMovers: TopMoverBrief[] = [...aggByProduct.values()]
    .filter((row) => row.total > 0)
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.sku.toLowerCase().localeCompare(b.sku.toLowerCase());
    })
    .slice(0, 3)
    .map((row) => ({
      sku: row.sku,
      name: row.name,
      totalUnitsRecommended: row.total,
      orderCount: row.poIds.size,
    }));

  const draftCount = draftCountRes.count ?? 0;

  let latestPoDate: string | null = null;
  const latestRow = latestPoRes.data;
  if (
    latestRow !== null &&
    isRecord(latestRow) &&
    typeof latestRow.generated_at === "string"
  ) {
    latestPoDate = ymdFromIso(latestRow.generated_at);
  }

  const dataPayload = {
    storeName,
    today: todayYmdUtc(),
    topMovers,
    draftCount,
    latestPoGeneratedDate: latestPoDate,
  };

  const userContent = `Here is today's inventory snapshot for this store (JSON). Write 2-3 sentences per the system rules.

${JSON.stringify(dataPayload, null, 2)}`;

  let anthropicRes: Response;
  try {
    anthropicRes = await fetch(ANTHROPIC_MESSAGES_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        temperature: TEMPERATURE,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userContent }],
      }),
    });
  } catch (e: unknown) {
    const msg =
      e instanceof Error ? e.message : "Failed to reach Anthropic API.";
    return Response.json({ error: msg }, { status: 502 });
  }

  if (!anthropicRes.ok) {
    let errMsg = `Anthropic API error (${anthropicRes.status}).`;
    try {
      const errJson: unknown = await anthropicRes.json();
      if (isRecord(errJson) && isRecord(errJson.error)) {
        const m = errJson.error.message;
        if (typeof m === "string") errMsg = m;
      }
    } catch {
      /* ignore */
    }
    return Response.json({ error: errMsg }, { status: 502 });
  }

  let parsedBody: unknown;
  try {
    parsedBody = await anthropicRes.json();
  } catch (e: unknown) {
    const msg =
      e instanceof Error ? e.message : "Invalid Anthropic response body.";
    return Response.json({ error: msg }, { status: 502 });
  }

  const text = extractTextFromAnthropic(parsedBody);
  if (text === null) {
    return Response.json(
      { error: "Anthropic response did not include text content." },
      { status: 502 },
    );
  }

  const briefing = stripWrappingFences(text);
  if (briefing.length === 0) {
    return Response.json(
      { error: "Anthropic returned an empty briefing." },
      { status: 502 },
    );
  }

  return Response.json({ briefing });
}
