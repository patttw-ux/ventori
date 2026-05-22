"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";

import { PoStatusBadge } from "@/components/orders/po-order-badges";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  PurchaseOrderListRow,
  PurchaseOrderTabCounts,
} from "@/lib/purchase-orders/server-data";

type PoStatusTab = "all" | "draft" | "approved" | "sent";

const YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseYmdToLocalStart(ymd: string): number | null {
  if (!YMD_PATTERN.test(ymd)) return null;
  const ms = Date.parse(`${ymd}T00:00:00.000`);
  return Number.isNaN(ms) ? null : ms;
}

function parseYmdToLocalEnd(ymd: string): number | null {
  if (!YMD_PATTERN.test(ymd)) return null;
  const ms = Date.parse(`${ymd}T23:59:59.999`);
  return Number.isNaN(ms) ? null : ms;
}

function orderMatchesDateFilter(iso: string, from: string, to: string): boolean {
  const orderMs = Date.parse(iso);
  if (Number.isNaN(orderMs)) return false;

  if (from === "" && to === "") return true;

  if (from !== "") {
    const start = parseYmdToLocalStart(from);
    if (start === null) return false;
    if (orderMs < start) return false;
  }
  if (to !== "") {
    const end = parseYmdToLocalEnd(to);
    if (end === null) return false;
    if (orderMs > end) return false;
  }
  return true;
}

const tabIndicatorTransition = {
  type: "spring" as const,
  duration: 0.2,
};

const tabListEnter = { opacity: 0, x: 8 };
const tabListAnimate = { opacity: 1, x: 0, transition: { duration: 0.15 } };
const tabListExit = { opacity: 0, x: -8, transition: { duration: 0.12 } };

function formatGeneratedAt(iso: string): string {
  const d = Date.parse(iso);
  if (Number.isNaN(d)) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(d));
}

const tabs: { value: PoStatusTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "approved", label: "Approved" },
  { value: "sent", label: "Sent" },
];

function emptyMessage(tab: PoStatusTab): { title: string; showUpload?: boolean } {
  switch (tab) {
    case "draft":
      return { title: "No draft orders", showUpload: true };
    case "approved":
      return { title: "No approved orders" };
    case "sent":
      return { title: "No sent orders" };
    default:
      return { title: "No purchase orders", showUpload: true };
  }
}

export function OrdersListClient(props: {
  orders: PurchaseOrderListRow[];
  counts: PurchaseOrderTabCounts;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [actionErrorId, setActionErrorId] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const tabFromUrl = searchParams.get("status");
  const activeTab: PoStatusTab =
    tabFromUrl === "draft" || tabFromUrl === "approved" || tabFromUrl === "sent"
      ? tabFromUrl
      : "all";

  const setTab = useCallback(
    (next: PoStatusTab) => {
      const qs = new URLSearchParams(searchParams.toString());
      if (next === "all") {
        qs.delete("status");
      } else {
        qs.set("status", next);
      }
      const q = qs.toString();
      startTransition(() => {
        router.replace(q.length > 0 ? `/orders?${q}` : "/orders");
      });
    },
    [router, searchParams],
  );

  const byStatus = useMemo(() => {
    if (activeTab === "all") return props.orders;
    return props.orders.filter((o) => o.status === activeTab);
  }, [props.orders, activeTab]);

  const filtered = useMemo(
    () =>
      byStatus.filter((o) => orderMatchesDateFilter(o.generatedAt, dateFrom, dateTo)),
    [byStatus, dateFrom, dateTo],
  );

  const dateFilterActive = dateFrom !== "" || dateTo !== "";

  const markAsSent = useCallback(
    async (purchaseOrderId: string) => {
      setActionErrorId(null);
      try {
        const res = await fetch("/api/update-po-status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            purchase_order_id: purchaseOrderId,
            status: "sent",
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
          setActionErrorId(purchaseOrderId);
          console.error(message);
          return;
        }
        startTransition(() => {
          router.refresh();
        });
      } catch {
        setActionErrorId(purchaseOrderId);
      }
    },
    [router],
  );

  const empty = emptyMessage(activeTab);
  const { counts } = props;

  return (
    <div className="flex-1 space-y-8 px-10 py-10">
      <p className="text-[13px] font-normal text-[#9E9B92]">
        <span className="text-[#2C2C2A] dark:text-[#F1EFE8]">{counts.all}</span> orders total
      </p>

      <div className="flex flex-wrap gap-6 border-b border-[#E5E3DC] pb-3 dark:border-[#333331]">
        {tabs.map((t) => {
          const count =
            t.value === "all"
              ? counts.all
              : t.value === "draft"
                ? counts.draft
                : t.value === "approved"
                  ? counts.approved
                  : counts.sent;
          const active = activeTab === t.value;
          return (
            <button
              key={t.value}
              type="button"
              onClick={() => setTab(t.value)}
              className={cn(
                "relative pb-2 text-[14px] font-normal transition-colors duration-150 ease-in-out",
                active
                  ? "cursor-default text-[#1A1915] dark:text-[#F1EFE8]"
                  : "text-[#9E9B92] hover:text-[#1A1915] dark:hover:text-[#F1EFE8]",
              )}
            >
              <span>
                {t.label} ({count})
              </span>
              {active ? (
                <motion.span
                  layoutId="tab-indicator"
                  transition={tabIndicatorTransition}
                  className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#2D5A3D]"
                  aria-hidden
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="space-y-2">
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.15 } }}
          className="flex flex-row flex-wrap items-end gap-4"
        >
          <div className="flex flex-col gap-1">
            <label
              htmlFor="orders-date-from"
              className="text-[12px] font-normal text-[#9E9B92]"
            >
              From
            </label>
            <input
              id="orders-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className={cn(
                "rounded-[8px] border border-[#E5E3DC] bg-white px-3 py-2 text-[12px] font-normal text-[#1A1915] outline-none transition-colors hover:border-[#2D5A3D] focus-visible:ring-2 focus-visible:ring-[#2D5A3D] focus-visible:ring-offset-0 dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]",
              )}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="orders-date-to"
              className="text-[12px] font-normal text-[#9E9B92]"
            >
              To
            </label>
            <input
              id="orders-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className={cn(
                "rounded-[8px] border border-[#E5E3DC] bg-white px-3 py-2 text-[12px] font-normal text-[#1A1915] outline-none transition-colors hover:border-[#2D5A3D] focus-visible:ring-2 focus-visible:ring-[#2D5A3D] focus-visible:ring-offset-0 dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]",
              )}
            />
          </div>
          {dateFilterActive ? (
            <button
              type="button"
              onClick={() => {
                setDateFrom("");
                setDateTo("");
              }}
              className={cn(
                "rounded-[6px] border border-solid border-[#E5E3DC] bg-[#F1EFE8]",
                "px-[10px] py-1 text-[12px] font-normal text-[#6B6960]",
                "outline-none transition-[background-color,border-color] duration-150 ease-in-out",
                "hover:border-[#C8C5BC] hover:bg-[#E5E3DC] dark:border-[#333331] dark:bg-[#2A2A28] dark:text-[#9E9B92] dark:hover:border-[#333331] dark:hover:bg-[#333331]",
                "focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40 focus-visible:ring-offset-2",
              )}
            >
              Clear
            </button>
          ) : null}
        </motion.div>
        {dateFilterActive ? (
          <p className="text-[12px] font-normal text-[#9E9B92]">
            Showing {filtered.length} of {byStatus.length} orders
          </p>
        ) : null}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {filtered.length === 0 ? (
          <motion.div
            key={
              byStatus.length === 0
                ? `empty-${activeTab}-status`
                : `empty-${activeTab}-daterange`
            }
            className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-8 py-12 text-center shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none"
            initial={tabListEnter}
            animate={tabListAnimate}
            exit={tabListExit}
          >
            <p className="text-[15px] font-normal text-[#6B6960] dark:text-[#9E9B92]">
              {byStatus.length === 0 ? empty.title : "No orders in this date range."}
            </p>
            {byStatus.length === 0 && empty.showUpload ? (
              <Link
                href="/inventory"
                className="mt-4 inline-block font-medium text-[#2D5A3D] underline-offset-2 hover:underline"
              >
                Go to Inventory
              </Link>
            ) : null}
          </motion.div>
        ) : (
          <motion.ul
            key={`list-${activeTab}`}
            className="space-y-3"
            initial={tabListEnter}
            animate={tabListAnimate}
            exit={tabListExit}
          >
            {filtered.map((row) => (
              <li key={row.id}>
                <div
                  className={cn(
                    "group flex items-center justify-between gap-0 rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none",
                    "transition-[border-color] duration-150 ease-in-out",
                    "hover:border-[#C8C5BC] dark:hover:border-[#333331]",
                    isPending && "pointer-events-none opacity-70",
                  )}
                >
                  <Link
                    href={`/orders/${row.id}`}
                    className="min-w-0 flex-1 p-5 outline-none ring-[#2D5A3D]/40 focus-visible:z-[1] focus-visible:ring-2"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-3">
                        <span className="text-[15px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                          {formatGeneratedAt(row.generatedAt)}
                        </span>
                        <PoStatusBadge status={row.status} />
                      </div>
                      <p className="text-[13px] font-normal text-[#6B6960] dark:text-[#9E9B92]">
                        {row.itemCount} {row.itemCount === 1 ? "item" : "items"} ·{" "}
                        {Math.round(row.totalRecommendedUnits).toLocaleString()} units
                        recommended
                      </p>
                      {actionErrorId === row.id ? (
                        <p className="text-[12px] text-[#B7504A]" role="alert">
                          Could not update status. Try again.
                        </p>
                      ) : null}
                    </div>
                  </Link>
                  <div className="flex w-[100px] shrink-0 flex-col items-center justify-center self-stretch border-l border-[#E5E3DC] px-2 py-4 dark:border-[#333331]">
                    {row.status === "draft" ? (
                      <Link
                        href={`/orders/${row.id}`}
                        className="flex w-full justify-center rounded-[8px] border border-[#E5E3DC] bg-[#FAFAF8] px-2 py-2 text-center text-[13px] font-medium text-[#2D5A3D] transition-colors hover:border-[#2D5A3D]/40 dark:border-[#333331] dark:bg-[#1C1C1A] dark:hover:border-[#2D5A3D]/40"
                      >
                        Review
                      </Link>
                    ) : row.status === "approved" ? (
                      <Button
                        type="button"
                        className="h-auto min-h-8 w-full justify-center whitespace-normal bg-[#2D5A3D] px-2 py-2 text-center text-[12px] leading-snug text-white hover:bg-[#244832]"
                        onClick={() => void markAsSent(row.id)}
                      >
                        Mark as sent
                      </Button>
                    ) : (
                      <Link
                        href={`/orders/${row.id}`}
                        className="flex w-full justify-center rounded-[8px] border border-[#E5E3DC] bg-[#FAFAF8] px-2 py-2 text-center text-[13px] font-medium text-[#2D5A3D] transition-colors hover:border-[#2D5A3D]/40 dark:border-[#333331] dark:bg-[#1C1C1A] dark:hover:border-[#2D5A3D]/40"
                      >
                        View
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
