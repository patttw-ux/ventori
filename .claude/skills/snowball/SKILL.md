---
name: snowball
description: Contained research doc from parallel web search only (no MCP, no corpus, no subagent). Writes markdown to ./snowballs/ at workspace root, creates folder if missing. Use /snowball or "snowball …" for multi-part briefs; scales search count to prompt breadth.
---

# snowball — local web-research note

One assistant: **parallel WebSearch** in a single turn, then **one Write**. No `Agent` / subagent spawn. **No MCP tools** and **no local corpus** — web results only unless the operator explicitly overrides.

Output path (workspace root = directory the session was opened in):

`snowballs/<slug>.md`

If `snowballs/` does not exist, create it first (e.g. `mkdir snowballs` from project root on Unix; `mkdir snowballs` or `New-Item -ItemType Directory snowballs` on Windows).

When finished, tell the operator exactly:

**Written:** `snowballs/<slug>.md`

(use the real filename).

## When to invoke

- Operator: `/snowball` or natural language like "snowball …" / "create a snowball on …".
- They paste a **narrow** question or a **wide** multi-part brief (founding, funding rounds, metrics, named outlets, podcasts, etc.) — same pipeline; only the **number of parallel searches** changes.

## Step 1 — Direction

Take the full operator prompt as the research brief. If it is already detailed, treat it as the spec; do not reduce it to a vague paraphrase. Optionally restate in one short paragraph what must be covered.

## Step 2 — Sub-queries (scale to breadth)

Derive **non-overlapping** search strings that cover the brief.

- **Default:** about **6–10** parallel queries (axes: who / when / what product / funding / investors / metrics / customers / recent news / requested outlets).
- **Exhaustive or multi-clause prompts** (many distinct facts, multiple funding rounds, named publications): use **12–20** parallel queries in one turn. Add targeted queries per requested source type (e.g. site:techcrunch.com, site:forbes.com, site:crunchbase.com, company blog, podcast + founder name).

Do **not** serialize web search across turns for the initial retrieval batch — issue **all** planned searches in **one** assistant message (multiple tool calls).

## Step 3 — Directory

Ensure `snowballs/` exists at workspace root before Write.

## Step 4 — Synthesize and Write

Read all search results. Prefer **primary** sources (company blog, press release, regulatory filings) and **named** outlets when the brief asks for them. Note dates when citing time-sensitive claims; avoid undated sources for "as of" numbers.

Write `snowballs/<slug>.md` with **kebab-case** slug (3–6 words typical).

### File format

YAML frontmatter between `---`:

- `title` — descriptive
- `domain` — one of: `ai-infrastructure`, `databases`, `frontend`, `backend`, `devtools`, `research`, `finance`, `general`
- `tags` — YAML array of short strings
- `source: snowball-skill`
- `generated_at` — ISO-8601 date

Body:

- **5–8** sections using **`##`** headings only (no `#` top-level; no `###` for section structure).
- Each section roughly **150–350** words unless the brief is explicitly exhaustive — then use the upper end throughout.
- **Bold** key entities on first mention per section.
- Inline citations as markdown links to source URLs.
- Use `[VERIFY]` or `[SINGLE SOURCE]` where the web is thin or conflicting.
- **Funding-heavy briefs:** within a single `## Funding` (or similar) section, a **markdown table** is allowed for rounds (date, amount, lead, participants) if it improves clarity.
- Final section: `## Useful Links` — bullet list of cited URLs with short titles.

If the brief cannot be satisfied without speculation, say so in prose and cite what was found.

## Step 5 — Validate (quick)

- File exists at `snowballs/<slug>.md`.
- Frontmatter includes `source: snowball-skill` and parses.
- At least **5** `##` headings; the **last** is `## Useful Links`.
- At least **3** distinct source URLs in the body or links section.

If validation fails, fix with a follow-up Write or short repair pass; do not claim success silently.

## Not in scope

- No writes to `die/snowballs/`, `snowball-mcp-server/data/snowballs/`, or any MCP index.
- No `snowball:*` or other MCP tools for this skill unless the operator explicitly asks to merge corpus results.
- No subagent / `Agent` spawn for retrieval or drafting — this skill is intentionally **single-context**.
