import { loadInventoryCatalogData } from "@/lib/inventory/server-data";
import { toCsvRows } from "@/lib/csv/escape-cell";

function formatCsvDate(iso: string | null): string {
  if (iso === null || iso.length === 0) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export async function GET(): Promise<Response> {
  const payload = await loadInventoryCatalogData();
  if (!payload.ok) {
    const msg =
      payload.reason === "unauthenticated"
        ? "Unauthorized."
        : payload.reason === "missing_clerk_jwt_template"
          ? "Missing Supabase JWT template."
          : payload.message ?? "Could not export catalog.";
    const status =
      payload.reason === "unauthenticated"
        ? 401
        : payload.reason === "missing_clerk_jwt_template"
          ? 403
          : 500;
    return Response.json({ error: msg }, { status });
  }

  const headers = [
    "SKU",
    "Name",
    "Unit",
    "Times Ordered",
    "Total Units Recommended",
    "Avg per PO",
    "Est Days on Hand",
    "Reorder Signal",
    "Last Ordered",
  ] as const;

  const rows: string[][] = payload.catalogRows.map((r) => [
    r.sku,
    r.name,
    r.unit ?? "",
    String(r.timesOrdered),
    String(r.totalUnitsRecommended),
    r.avgRecommendedPerPo !== null ? r.avgRecommendedPerPo.toFixed(2) : "",
    r.estDaysOnHand !== null ? String(r.estDaysOnHand) : "",
    r.reorderSignalLabel,
    formatCsvDate(r.lastOrderedDate),
  ]);

  const csv = toCsvRows(headers, rows);
  const today = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ventori-catalog-${today}.csv"`,
    },
  });
}
