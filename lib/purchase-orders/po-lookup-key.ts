import type { PoItem } from "@/lib/types/po";

export function lookupKeyFromPoItem(item: Pick<PoItem, "sku" | "name">): string {
  const skuTrim = item.sku.trim();
  if (skuTrim.length > 0) {
    return `sku:${skuTrim}`;
  }
  return `name:${item.name.trim()}`;
}

export function lookupKeyFromProductRow(row: {
  sku: string | null;
  name: string;
}): string {
  const skuTrim = row.sku?.trim() ?? "";
  if (skuTrim.length > 0) {
    return `sku:${skuTrim}`;
  }
  return `name:${row.name.trim()}`;
}
