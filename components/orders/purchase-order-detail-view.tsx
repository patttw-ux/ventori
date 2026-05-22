"use client";

import { ExpandableReasoning } from "@/components/analytics/expandable-reasoning";
import {
  PoLineVelocityBadge,
  PoStatusBadge,
} from "@/components/orders/po-order-badges";
import { useCompactTables } from "@/hooks/use-compact-tables";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  PurchaseOrderDetailLoaded,
  PurchaseOrderLineDetail,
} from "@/lib/purchase-orders/server-data";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";

function formatPoDate(iso: string): string {
  const d = Date.parse(iso);
  if (Number.isNaN(d)) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(d));
}

function formatShortDate(iso: string): string {
  const d = Date.parse(iso);
  if (Number.isNaN(d)) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(d));
}

function formatUsd(n: number): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

function formatPriceChangePct(pct: number): string {
  const rounded = Math.round(pct * 10) / 10;
  const abs = Math.abs(rounded);
  if (Number.isInteger(abs)) {
    return String(abs);
  }
  return abs.toFixed(1);
}

export function PurchaseOrderDetailView(props: {
  purchaseOrder: PurchaseOrderDetailLoaded["purchaseOrder"];
  lines: PurchaseOrderLineDetail[];
}) {
  const compactTables = useCompactTables();
  const rowPad = compactTables ? "py-2" : "py-4";
  const headerCell = cn(
    "px-3 align-middle text-[11px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]",
    rowPad,
  );
  const bodyCell = cn("px-3 align-middle", rowPad);

  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { purchaseOrder: po, lines } = props;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  const totals = useMemo(() => {
    let rec = 0;
    let appr = 0;
    for (const l of lines) {
      rec += l.recommendedQuantity;
      appr += l.approvedQuantity ?? l.recommendedQuantity;
    }
    return { recommended: rec, approved: appr };
  }, [lines]);

  const beginEdit = useCallback((line: PurchaseOrderLineDetail) => {
    const display = line.approvedQuantity ?? line.recommendedQuantity;
    setEditingId(line.id);
    setEditValue(String(Math.round(display)));
    queueMicrotask(() => {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    });
  }, []);

  const cancelEdit = useCallback(() => {
    setEditingId(null);
    setEditValue("");
  }, []);

  const saveEdit = useCallback(
    async (lineId: string) => {
      const parsed = Number.parseInt(editValue, 10);
      if (!Number.isFinite(parsed) || parsed < 0 || !Number.isInteger(parsed)) {
        cancelEdit();
        return;
      }
      setActionError(null);
      try {
        const res = await fetch(`/api/purchase-order-items/${lineId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ approved_quantity: parsed }),
        });
        const body: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const message =
            typeof body === "object" &&
            body !== null &&
            "error" in body &&
            typeof (body as { error?: unknown }).error === "string"
              ? (body as { error: string }).error
              : `Update failed (${res.status}).`;
          setActionError(message);
          cancelEdit();
          return;
        }
        cancelEdit();
        startTransition(() => {
          router.refresh();
        });
      } catch {
        setActionError("Network error. Try again.");
        cancelEdit();
      }
    },
    [editValue, cancelEdit, router],
  );

  const postStatus = useCallback(
    async (status: "approved" | "sent") => {
      setActionError(null);
      try {
        const res = await fetch("/api/update-po-status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            purchase_order_id: po.id,
            status,
          }),
        });
        const body: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const message =
            typeof body === "object" &&
            body !== null &&
            "error" in body &&
            typeof (body as { error?: unknown }).error === "string"
              ? (body as { error: string }).error
              : `Request failed (${res.status}).`;
          setActionError(message);
          return;
        }
        startTransition(() => {
          router.refresh();
        });
      } catch {
        setActionError("Something went wrong.");
      }
    },
    [po.id, router],
  );

  const handleApprove = useCallback(() => {
    void postStatus("approved");
  }, [postStatus]);

  const handleMarkSent = useCallback(() => {
    void postStatus("sent");
  }, [postStatus]);

  const handleDelete = useCallback(async () => {
    setActionError(null);
    try {
      const res = await fetch("/api/update-po-status", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ purchase_order_id: po.id }),
      });
      if (!res.ok && res.status !== 204) {
        const body: unknown = await res.json().catch(() => null);
        const message =
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof (body as { error?: unknown }).error === "string"
            ? (body as { error: string }).error
            : `Delete failed (${res.status}).`;
        setActionError(message);
        setDeleteConfirm(false);
        return;
      }
      router.push("/orders");
      router.refresh();
    } catch {
      setActionError("Could not delete order.");
      setDeleteConfirm(false);
    }
  }, [po.id, router]);

  const isDraft = po.status === "draft";
  const isApproved = po.status === "approved";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-8 px-10 pb-12 pt-6">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2D5A3D] underline-offset-2 hover:underline"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Back to purchase orders
        </Link>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-medium text-[#1A1915] dark:text-[#F1EFE8]">
              Purchase Order · {formatPoDate(po.generatedAt)}
            </h2>
            <PoStatusBadge status={po.status} />
          </div>
        </div>

        {actionError ? (
          <p className="text-[13px] text-[#B7504A]" role="alert">
            {actionError}
          </p>
        ) : null}

        {(isDraft || isApproved) && (
          <div
            className="sticky top-0 z-20 -mx-10 border-b border-[#E5E3DC] bg-[#FAFAF8]/95 px-10 py-4 backdrop-blur-sm dark:border-[#333331] dark:bg-[#1C1C1A]/95"
            role="region"
            aria-label="Order actions"
          >
            <div className="flex min-h-[44px] flex-wrap items-center gap-3">
              {isDraft ? (
                <>
                  <Button
                    type="button"
                    className="bg-[#2D5A3D] text-white hover:bg-[#244832]"
                    disabled={isPending}
                    onClick={handleApprove}
                  >
                    Approve order
                  </Button>
                  {deleteConfirm ? (
                    <span className="flex flex-wrap items-center gap-2 text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
                      <span className="text-[#2C2C2A] dark:text-[#F1EFE8]">
                        Are you sure? This cannot be undone.
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        className="border-[#B7504A] text-[#B7504A] hover:bg-[#FEF2F2]"
                        disabled={isPending}
                        onClick={() => void handleDelete()}
                      >
                        Yes, delete
                      </Button>
                      <button
                        type="button"
                        className="text-[13px] font-medium text-[#2D5A3D] underline-offset-2 hover:underline"
                        onClick={() => setDeleteConfirm(false)}
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      className="border-[#B7504A] text-[#B7504A] hover:bg-[#FEF2F2]"
                      disabled={isPending}
                      onClick={() => setDeleteConfirm(true)}
                    >
                      Delete order
                    </Button>
                  )}
                </>
              ) : (
                <Button
                  type="button"
                  className="bg-[#2D5A3D] text-white hover:bg-[#244832]"
                  disabled={isPending}
                  onClick={handleMarkSent}
                >
                  Mark as sent
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] p-6 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
          <h3 className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">
            Summary
          </h3>
          <dl className="mt-4 grid gap-3 text-[14px] sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-[12px] text-[#9E9B92]">Total line items</dt>
              <dd className="mt-0.5 font-medium text-[#1A1915] dark:text-[#F1EFE8]">{lines.length}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-[#9E9B92]">Total recommended units</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-[#1A1915] dark:text-[#F1EFE8]">
                {Math.round(totals.recommended).toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-[#9E9B92]">Total approved units</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-[#1A1915] dark:text-[#F1EFE8]">
                {Math.round(totals.approved).toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-[#9E9B92]">Generated</dt>
              <dd className="mt-0.5 font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
                {formatShortDate(po.generatedAt)}
              </dd>
            </div>
            {po.approvedAt ? (
              <div>
                <dt className="text-[12px] text-[#9E9B92]">Approved</dt>
                <dd className="mt-0.5 font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
                  {formatShortDate(po.approvedAt)}
                </dd>
              </div>
            ) : null}
            {po.notes ? (
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-[12px] text-[#9E9B92]">Notes</dt>
                <dd className="mt-1 text-[15px] font-normal leading-relaxed text-[#2C2C2A] dark:text-[#F1EFE8]">
                  {po.notes}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        <div>
          <h3 className="mb-4 text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">
            Line items
          </h3>
          <div className="overflow-x-auto rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E5E3DC] bg-[#FAFAF8] dark:border-[#333331] dark:bg-[#2A2A28]">
                  <th className={cn(headerCell, "text-left")}>SKU</th>
                  <th className={cn(headerCell, "text-left")}>Product name</th>
                  <th className={cn(headerCell, "text-right")}>Recommended qty</th>
                  <th className={cn(headerCell, "text-right")}>Approved qty</th>
                  <th className={cn(headerCell, "w-[300px] max-w-[300px] text-left")}>
                    Reasoning
                  </th>
                  <th className={cn(headerCell, "text-right")}>Status</th>
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-10 text-center text-[13px] text-[#6B6960] dark:text-[#9E9B92]"
                    >
                      No line items.
                    </td>
                  </tr>
                ) : (
                  lines.map((line) => {
                    const displayApproved =
                      line.approvedQuantity ?? line.recommendedQuantity;
                    const editing = editingId === line.id;
                    return (
                      <tr
                        key={line.id}
                        className="border-b border-[#E5E3DC] bg-[#FFFFFF] last:border-b-0 hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:hover:bg-[#2A2A28]"
                      >
                        <td className={cn(bodyCell, "text-[13px] text-[#1A1915] dark:text-[#F1EFE8]")}>
                          <span className="inline-flex flex-wrap items-center gap-2">
                            <span>{line.sku}</span>
                            {line.priceChanged === true &&
                            line.priceChangeFlag !== undefined &&
                            line.previousPrice !== undefined &&
                            line.newPrice !== undefined &&
                            line.priceChangePct !== undefined ? (
                              <span
                                title={`Was ${formatUsd(line.previousPrice)}, now ${formatUsd(line.newPrice)}`}
                                className={cn(
                                  "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.04em]",
                                  line.priceChangeFlag === "increase"
                                    ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
                                    : "border-[#C5D9CC] bg-[#EBF2ED] text-[#2D5A3D] dark:border-[#2D5A3D] dark:bg-[#1A2E22] dark:text-[#EBF2ED]",
                                )}
                              >
                                {line.priceChangeFlag === "increase"
                                  ? `↑ +${formatPriceChangePct(line.priceChangePct)}% vs last order`
                                  : `↓ -${formatPriceChangePct(line.priceChangePct)}% vs last order`}
                              </span>
                            ) : null}
                          </span>
                        </td>
                        <td className={cn(bodyCell, "text-[13px] text-[#1A1915] dark:text-[#F1EFE8]")}>
                          {line.productName}
                        </td>
                        <td
                          className={cn(
                            bodyCell,
                            "text-right text-[13px] tabular-nums text-[#1A1915] dark:text-[#F1EFE8]",
                          )}
                        >
                          {Math.round(line.recommendedQuantity).toLocaleString()}
                        </td>
                        <td
                          className={cn(
                            bodyCell,
                            "text-right text-[13px] tabular-nums text-[#1A1915] dark:text-[#F1EFE8]",
                          )}
                        >
                          {isDraft && editing ? (
                            <input
                              ref={editInputRef}
                              type="number"
                              min={0}
                              step={1}
                              className="w-24 rounded-md border border-[#E5E3DC] bg-white px-2 py-1 text-right text-[#1A1915] dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={() => void saveEdit(line.id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.currentTarget.blur();
                                }
                                if (e.key === "Escape") {
                                  cancelEdit();
                                }
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              className={cn(
                                isDraft &&
                                  "rounded px-1 hover:bg-[#F1EFE8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40 dark:hover:bg-[#2A2A28]",
                              )}
                              disabled={!isDraft}
                              onClick={() => isDraft && beginEdit(line)}
                            >
                              {Math.round(displayApproved).toLocaleString()}
                            </button>
                          )}
                        </td>
                        <td className={cn(bodyCell, "max-w-[300px]")}>
                          <ExpandableReasoning text={line.reasoning} />
                        </td>
                        <td className={cn(bodyCell, "text-right")}>
                          <PoLineVelocityBadge status={line.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
