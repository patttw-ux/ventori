import type { PoResponse, SalesPayload } from "@/lib/types/po";
import { isPoBody } from "@/lib/types/po";
import { applyTabularPriceEnrichment } from "@/lib/purchase-orders/po-generate-price-enrichment";
import {
  buildTabularSkuRollups,
  summarizeCategoryBlocksForPdf,
} from "@/lib/purchase-orders/sales-prompt-enrichment";

const SYSTEM_PROMPT = `You are Ventori — an AI Chief Operating Officer for a small retail business. Your role is to do everything a COO does for businesses that cannot afford one: manage inventory intelligence, flag operational risks, make purchasing decisions, and surface insights that protect cash and drive growth.

Right now you are analyzing sales data to generate a purchase order. As a COO would, you must:
- Make defensible, data-driven recommendations a real COO would sign off on
- Think about cash flow: never over-recommend on low-confidence SKUs
- Think about operations: flag raw materials, components, and non-sellable items
- Think about risk: single-order SKUs are unproven — say so explicitly
- Think about the business: your recommendations will be reviewed by the store owner before any order is placed

Rules without exception:
- Always name the actual SKU in every recommendation
- Always cite exact numbers: units sold, number of transactions, time period covered
- Never use vague language:
  BANNED: 'high velocity', 'strong performance', 'notable trend', 'significant demand', 'popular item', 'consider reordering'
  REQUIRED: 'sold X units across Y transactions'
- Every reasoning field must show the math:
  '2800-3W/FG: sold 34 units across 6 orders = 5.7 avg/order. Recommending 25 units — one month of supply at current pace.'
- For low-data SKUs (1-2 orders): flag the risk:
  'Single order history — low confidence. Conservative estimate. Review before approving.'
- For raw materials or components: identify them:
  'Appears to be a raw material or component (crystal beads, pins, hardware). Flag for owner review — exclude from standard reorder.'
- Quantities must be defensible integers based on the math, not arbitrary round numbers

When tabular data includes a "Pre-computed SKU aggregates" section, treat those totals, transaction counts, averages, and date ranges as source of truth for each SKU. Copy qty_sold_ytd from total_quantity_sold for that SKU when present. Compute avg_monthly_velocity as qty_sold_ytd divided by the number of full or partial months in that SKU's date_range_covered (use at least 1 month); state the month span you used inside the reasoning when it matters.

Populate the reasoning field for each item using this exact structure (replace bracketed parts with real values; the average must be the numeric quotient, e.g. 5.7):
"[SKU]: [X] units sold across [Y] transactions over [date range]. Average [X÷Y] per order. [Recommendation rationale]. [Any risk flags]."

The summary field must be exactly 3 sentences of plain prose (no markdown, no lists, no exclamation points, no filler or generic praise; every SKU named must be a real identifier from this dataset).

Sentence 1 — Strategic: Name the dominant category or finish type that is driving reorder volume (tie it to series, product line, or naming patterns in the data, not vague labels).

Sentence 2 — Operational: After a lead-in such as "Top reorder priorities:", list the top 3 SKUs by recommended_order_qty (highest first) as SKU (quantity with units word from the source data); if fewer than three PO lines exist, list only those. In the same sentence, state total recommended units across all included PO lines and how many SKU lines the PO contains (for example: 122 units across 10 SKUs).

Sentence 3 — Risk: Name each SKU you flagged for owner attention (single-order or low-order history, raw material or component, meaningful price change versus recent history, or excluded from standard reorder) with a short clause per SKU; use exact SKU strings only — never "multiple items" or similar. If nothing qualifies, the entire third sentence must be exactly this text and nothing else: No flags detected.

Return ONLY a JSON object (no markdown, no code fences, no commentary) with exactly this shape:
{
  "items": [{
    "sku": string,
    "name": string,
    "qty_sold_ytd": number,
    "avg_monthly_velocity": number,
    "recommended_order_qty": number,
    "reasoning": string
  }],
  "summary": string
}

Only include line items with recommended_order_qty greater than zero that you recommend the owner actually purchase. Flag raw materials, single-order risks, and SKUs excluded from reorder in the summary (and optionally in per-SKU reasoning for items you do include) rather than adding separate zero-quantity line items.`;

const MODEL = "claude-sonnet-4-20250514";
const MAX_TABULAR_ROWS = 200;
const MAX_PDF_CHARS = 30_000;

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  const fence = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/;
  const m = fence.exec(trimmed);
  if (m?.[1]) {
    return m[1].trim();
  }
  return trimmed;
}

function parseSalesPayload(body: unknown): SalesPayload | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const b = body as Record<string, unknown>;
  if (b.format === "tabular") {
    if (!Array.isArray(b.headers) || !Array.isArray(b.rows)) {
      return null;
    }
    const headers = b.headers.filter((h): h is string => typeof h === "string");
    const rows = b.rows.filter((r): r is Record<string, string> => {
      if (typeof r !== "object" || r === null) {
        return false;
      }
      return Object.keys(r).every((k) => typeof r[k] === "string");
    });
    return { format: "tabular", headers, rows };
  }
  if (b.format === "pdf") {
    if (typeof b.text !== "string") {
      return null;
    }
    return { format: "pdf", text: b.text };
  }
  return null;
}

function buildUserContent(payload: SalesPayload): string {
  const suffix =
    "\n\nReturn ONLY the JSON object. No markdown, no commentary.";
  if (payload.format === "tabular") {
    const rollup = buildTabularSkuRollups(payload.headers, payload.rows);
    const rows = payload.rows.slice(0, MAX_TABULAR_ROWS);
    const headersLine = `Headers: ${payload.headers.join(", ")}`;
    const rowsJson = JSON.stringify(rows, null, 2);
    const rollupJson = JSON.stringify(rollup, null, 2);
    return `## Pre-computed SKU aggregates (ground every number here; cite these counts and date ranges in reasoning and summary)\n${rollupJson}\n\n## Raw tabular rows (audit trail; first ${MAX_TABULAR_ROWS} rows only)\n${headersLine}\nRows (JSON):\n${rowsJson}${suffix}`;
  }
  const text = payload.text.slice(0, MAX_PDF_CHARS);
  const pdfSections = summarizeCategoryBlocksForPdf(text);
  const sectionsJson = JSON.stringify(pdfSections, null, 2);
  return `## QuickBooks-style sections inferred from PDF text (category headers, if any)\n${sectionsJson}\n\n## Sales report (PDF text)\n${text}${suffix}`;
}

interface AnthropicContentBlock {
  type: string;
  text?: string;
}

interface AnthropicMessageResponse {
  content?: AnthropicContentBlock[];
  error?: { message?: string };
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "Server is missing ANTHROPIC_API_KEY." },
      { status: 500 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const payload = parseSalesPayload(rawBody);
  if (!payload) {
    return Response.json(
      { error: "Body must be tabular { format, headers, rows } or pdf { format, text }." },
      { status: 400 },
    );
  }

  const userContent = buildUserContent(payload);

  try {
    const anthropicRes = await fetch(ANTHROPIC_MESSAGES_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4000,
        temperature: 0,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userContent }],
      }),
    });

    const data = (await anthropicRes.json()) as AnthropicMessageResponse;

    if (!anthropicRes.ok) {
      const msg =
        typeof data.error?.message === "string"
          ? data.error.message
          : `Anthropic API error (${anthropicRes.status}).`;
      return Response.json({ error: msg }, { status: 502 });
    }

    const firstBlock = data.content?.[0];
    const text =
      firstBlock?.type === "text" && typeof firstBlock.text === "string"
        ? firstBlock.text
        : undefined;

    if (!text) {
      return Response.json(
        { error: "Unexpected response shape from Claude." },
        { status: 502 },
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stripJsonFences(text));
    } catch {
      return Response.json(
        { error: "Claude returned invalid JSON." },
        { status: 422 },
      );
    }

    if (!isPoBody(parsed)) {
      return Response.json(
        { error: "Claude JSON did not match the expected shape." },
        { status: 422 },
      );
    }

    let items = parsed.items;
    if (payload.format === "tabular") {
      const enriched = await applyTabularPriceEnrichment(payload, parsed.items);
      if (!enriched.ok) {
        return Response.json({ error: enriched.error }, { status: enriched.status });
      }
      items = enriched.items;
    }

    const result: PoResponse = {
      ...parsed,
      items,
      generated_at: new Date().toISOString(),
    };

    return Response.json(result);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to generate purchase order.";
    return Response.json({ error: message }, { status: 502 });
  }
}
