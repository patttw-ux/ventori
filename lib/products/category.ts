/**
 * Product classification — keeps raw materials and non-sellable items out of
 * reorder recommendations / top mover ranks.
 *
 * Mirrors the `products.category` CHECK constraint in migration 004.
 */

export type ProductCategory =
  | "finished_good"
  | "raw_material"
  | "part"
  | "third_party"
  | "other";

export const PRODUCT_CATEGORY_VALUES: readonly ProductCategory[] = [
  "finished_good",
  "raw_material",
  "part",
  "third_party",
  "other",
] as const;

export const DEFAULT_PRODUCT_CATEGORY: ProductCategory = "finished_good";

/** Categories included in reorder recommendations + top movers. */
export const REORDER_ELIGIBLE_CATEGORIES: readonly ProductCategory[] = [
  "finished_good",
  "part",
  "third_party",
] as const;

const REORDER_ELIGIBLE_SET = new Set<ProductCategory>(REORDER_ELIGIBLE_CATEGORIES);

export function isReorderEligibleCategory(category: ProductCategory): boolean {
  return REORDER_ELIGIBLE_SET.has(category);
}

export function isProductCategory(value: unknown): value is ProductCategory {
  return (
    typeof value === "string" &&
    (PRODUCT_CATEGORY_VALUES as readonly string[]).includes(value)
  );
}

export function parseProductCategory(
  value: unknown,
  fallback: ProductCategory = DEFAULT_PRODUCT_CATEGORY,
): ProductCategory {
  if (isProductCategory(value)) return value;
  return fallback;
}

/**
 * QuickBooks "Sales by Item Detail" / "Item Listing" reports group rows under
 * section headers like "Inventory", "Parts", "Service", "Other Charges". We
 * map those literal headers to our internal categories.
 */
export const QUICKBOOKS_CATEGORY_HEADERS: ReadonlyMap<string, ProductCategory> =
  new Map<string, ProductCategory>([
    ["inventory", "finished_good"],
    ["inventory items", "finished_good"],
    ["inventory part", "finished_good"],
    ["inventory parts", "finished_good"],
    ["non-inventory", "third_party"],
    ["non-inventory parts", "third_party"],
    ["non inventory", "third_party"],
    ["parts", "part"],
    ["service", "other"],
    ["services", "other"],
    ["other charges", "other"],
    ["other charge", "other"],
  ]);

function normalizeHeaderLine(value: string): string {
  return value.trim().toLowerCase().replace(/[:·•]+$/g, "").trim();
}

/**
 * Walk through the source text line-by-line, tracking the most recent
 * QuickBooks section header. Returns an array of {category, content} blocks,
 * where `content` is the joined lines that appeared under that header.
 *
 * Lines that appear before any recognizable header are tagged
 * `finished_good` so existing imports keep their default classification.
 */
export interface CategoryBlock {
  category: ProductCategory;
  content: string;
}

export function scanCategoryBlocks(text: string): CategoryBlock[] {
  if (text.length === 0) return [];
  const lines = text.split(/\r?\n/);
  const blocks: CategoryBlock[] = [];
  let currentCategory: ProductCategory = DEFAULT_PRODUCT_CATEGORY;
  let currentLines: string[] = [];

  for (const rawLine of lines) {
    const normalized = normalizeHeaderLine(rawLine);
    const headerCategory =
      normalized.length > 0
        ? QUICKBOOKS_CATEGORY_HEADERS.get(normalized) ?? null
        : null;
    if (headerCategory !== null) {
      if (currentLines.length > 0) {
        blocks.push({
          category: currentCategory,
          content: currentLines.join("\n"),
        });
      }
      currentCategory = headerCategory;
      currentLines = [];
      continue;
    }
    currentLines.push(rawLine);
  }

  if (currentLines.length > 0) {
    blocks.push({
      category: currentCategory,
      content: currentLines.join("\n"),
    });
  }

  return blocks;
}

/**
 * Given the parsed category blocks and a (sku, name) lookup, classify the
 * item. The first block whose content contains the SKU or name (case-
 * insensitive) wins. If nothing matches, we return the default
 * `finished_good`.
 */
export function classifyItemFromBlocks(
  blocks: readonly CategoryBlock[],
  sku: string,
  name: string,
): ProductCategory {
  const skuKey = sku.trim().toLowerCase();
  const nameKey = name.trim().toLowerCase();
  if (skuKey.length === 0 && nameKey.length === 0) {
    return DEFAULT_PRODUCT_CATEGORY;
  }

  for (const block of blocks) {
    if (block.content.length === 0) continue;
    const haystack = block.content.toLowerCase();
    if (skuKey.length > 1 && haystack.includes(skuKey)) {
      return block.category;
    }
    if (nameKey.length > 2 && haystack.includes(nameKey)) {
      return block.category;
    }
  }

  return DEFAULT_PRODUCT_CATEGORY;
}

export type CategoryBadgeTone = "none" | "amber" | "muted";

export interface CategoryBadgeMeta {
  label: string | null;
  tone: CategoryBadgeTone;
}

export function categoryBadgeMeta(category: ProductCategory): CategoryBadgeMeta {
  switch (category) {
    case "finished_good":
      return { label: null, tone: "none" };
    case "raw_material":
      return { label: "Raw material", tone: "amber" };
    case "part":
      return { label: "Part", tone: "muted" };
    case "third_party":
      return { label: "3rd party", tone: "muted" };
    case "other":
      return { label: "Other", tone: "muted" };
    default: {
      const _exhaustive: never = category;
      return _exhaustive;
    }
  }
}

export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  finished_good: "Finished good",
  raw_material: "Raw material",
  part: "Part",
  third_party: "3rd party",
  other: "Other",
};
