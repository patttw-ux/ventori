import { auth } from "@clerk/nextjs/server";

import { computePoAnalytics } from "@/lib/analytics/po-analytics-core";
import { createClerkClient } from "@/lib/supabase/server";

const MODEL = "claude-sonnet-4-20250514";
const MAX_TOKENS = 800;

const SYSTEM_PROMPT = `You are Ventori, an AI inventory analyst for a specialty lighting retail store. Write exactly 5 insight lines. Each line MUST follow this format:
[SYMBOL] [LABEL]: [specific SKU or category] — [exact number] [metric] [causal explanation]. [one recommended action].

Rules:
- Always name the actual SKU (e.g., SP-8003-CR/C)
- Always cite the exact number (e.g., 34 units, 6 orders, $2,340 revenue)
- Never use vague phrases: no 'strong performance', no 'high velocity', no 'notable trend'
- One action per insight, specific and time-bound
- No exclamation points, no markdown, no headers
- If data is thin (< 3 orders), say so explicitly
- Reference sell-through context when available: 'sold X of Y units ordered = Z% sell-through'

Output ONLY these 5 lines. No intro, no conclusion.`;

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractTextDeltaFromEvent(parsed: unknown): string | null {
  if (!isRecord(parsed)) return null;
  if (parsed.type !== "content_block_delta") return null;
  const delta = parsed.delta;
  if (!isRecord(delta)) return null;
  if (delta.type !== "text_delta") return null;
  const text = delta.text;
  return typeof text === "string" ? text : null;
}

function extractErrorMessage(parsed: unknown): string | null {
  if (!isRecord(parsed)) return null;
  if (parsed.type === "error" && isRecord(parsed.error)) {
    const msg = parsed.error.message;
    return typeof msg === "string" ? msg : null;
  }
  return null;
}

function sseChunk(text: string): string {
  return `data: ${JSON.stringify(text)}\n\n`;
}

function sseDone(): string {
  return `data: [DONE]\n\n`;
}

function sseErrorMessage(message: string): string {
  return `data: ${JSON.stringify({ error: message })}\n\n`;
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

  const fetchSupabaseJwt = async (): Promise<string | null> =>
    (await getToken({ template: "supabase" })) ?? null;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Supabase client error.";
    return Response.json({ error: msg }, { status: 500 });
  }

  const storeRes = await supabase
    .from("stores")
    .select("id")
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

  const storeId = storeRow.id;

  const [itemsRes, salesRes] = await Promise.all([
    supabase.from("purchase_order_items").select(`
      recommended_quantity,
      reasoning,
      product_id,
      purchase_order_id,
      products ( sku, name, category ),
      purchase_orders!inner ( id, generated_at, status )
    `),
    supabase
      .from("sales_records")
      .select("product_id, quantity_sold")
      .eq("store_id", storeId),
  ]);

  if (itemsRes.error !== null) {
    return Response.json({ error: itemsRes.error.message }, { status: 502 });
  }
  if (salesRes.error !== null) {
    return Response.json({ error: salesRes.error.message }, { status: 502 });
  }

  const rawLines = itemsRes.data ?? [];
  if (rawLines.length === 0) {
    return Response.json(
      {
        error:
          "No purchase order line items yet. Generate a purchase order first.",
      },
      { status: 422 },
    );
  }

  const unitsSoldByProduct = new Map<string, number>();
  for (const rowUnknown of salesRes.data ?? []) {
    if (!isRecord(rowUnknown)) continue;
    const pid = rowUnknown.product_id;
    const q = rowUnknown.quantity_sold;
    if (typeof pid !== "string") continue;
    const qty = typeof q === "number" && Number.isFinite(q) ? q : 0;
    unitsSoldByProduct.set(pid, (unitsSoldByProduct.get(pid) ?? 0) + qty);
  }

  const hasSalesRecords = (salesRes.data?.length ?? 0) > 0;
  const nowMs = Date.now();
  const computed = computePoAnalytics(rawLines, unitsSoldByProduct, nowMs, {
    hasSalesRecords,
  });

  const payload = {
    distinct_purchase_order_count: computed.distinctPurchaseOrderCount,
    topMoversWithSellThrough: computed.topMoversWithSellThrough,
    line_item_count: rawLines.length,
  };

  const userContent = `Analytics context (JSON):\n${JSON.stringify(payload, null, 2)}`;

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
        temperature: 0,
        stream: true,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userContent }],
      }),
    });
  } catch (e: unknown) {
    const msg =
      e instanceof Error ? e.message : "Failed to reach Anthropic API.";
    return Response.json({ error: msg }, { status: 502 });
  }

  if (!anthropicRes.ok || anthropicRes.body === null) {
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

  const upstream = anthropicRes.body;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.getReader();
      const decoder = new TextDecoder();
      let carry = "";

      const flushLine = (line: string): void => {
        const trimmed = line.trimEnd();
        if (!trimmed.startsWith("data: ")) return;
        const payloadLine = trimmed.slice("data: ".length).trim();
        if (payloadLine.length === 0) return;

        let parsed: unknown;
        try {
          parsed = JSON.parse(payloadLine) as unknown;
        } catch {
          return;
        }

        const streamErr = extractErrorMessage(parsed);
        if (streamErr !== null) {
          controller.enqueue(encoder.encode(sseErrorMessage(streamErr)));
          controller.enqueue(encoder.encode(sseDone()));
          controller.close();
          return;
        }

        const delta = extractTextDeltaFromEvent(parsed);
        if (delta !== null && delta.length > 0) {
          controller.enqueue(encoder.encode(sseChunk(delta)));
        }
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          carry += decoder.decode(value, { stream: true });
          const parts = carry.split("\n");
          carry = parts.pop() ?? "";
          for (const line of parts) {
            flushLine(line);
          }
        }
        if (carry.length > 0) {
          flushLine(carry);
        }
        controller.enqueue(encoder.encode(sseDone()));
        controller.close();
      } catch (e: unknown) {
        const msg =
          e instanceof Error ? e.message : "Stream interrupted.";
        try {
          controller.enqueue(encoder.encode(sseErrorMessage(msg)));
          controller.enqueue(encoder.encode(sseDone()));
          controller.close();
        } catch {
          controller.error(e instanceof Error ? e : new Error(String(e)));
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
