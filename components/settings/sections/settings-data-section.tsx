"use client";

import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { LockedSettingsCard } from "@/components/settings/locked-settings-card";
import {
  settingsCardClass,
  settingsInputClassWithState,
} from "@/components/settings/settings-field-styles";
import { cn } from "@/lib/utils";

type ApiOk = { cleared?: boolean; count?: number };
type ApiErrorBody = { error?: string };

async function downloadUrl(path: string, filenameHint: string) {
  const res = await fetch(path);
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const j: unknown = await res.json();
      if (typeof j === "object" && j !== null && "error" in j) {
        const e = (j as ApiErrorBody).error;
        if (typeof e === "string") msg = e;
      }
    } catch {
      /* ignore */
    }
    alert(msg);
    return;
  }
  const blob = await res.blob();
  let name = filenameHint;
  const cd = res.headers.get("Content-Disposition");
  if (cd !== null) {
    const m = cd.match(/filename="([^"]+)"/);
    if (m?.[1] !== undefined) name = m[1];
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SettingsDataSection() {
  const router = useRouter();
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [ordersBusy, setOrdersBusy] = useState(false);

  const [clearOrdersOpen, setClearOrdersOpen] = useState(false);
  const [clearOrdersPhrase, setClearOrdersPhrase] = useState("");
  const [clearOrdersBusy, setClearOrdersBusy] = useState(false);
  const [clearOrdersDone, setClearOrdersDone] = useState<string | null>(null);

  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [clearAllPhrase, setClearAllPhrase] = useState("");
  const [clearAllBusy, setClearAllBusy] = useState(false);
  const [clearAllDone, setClearAllDone] = useState<string | null>(null);

  const onCatalogDownload = async () => {
    setCatalogBusy(true);
    try {
      await downloadUrl("/api/export/catalog", `ventori-catalog-${new Date().toISOString().slice(0, 10)}.csv`);
    } finally {
      setCatalogBusy(false);
    }
  };

  const onOrdersDownload = async () => {
    setOrdersBusy(true);
    try {
      await downloadUrl("/api/export/orders", `ventori-orders-${new Date().toISOString().slice(0, 10)}.csv`);
    } finally {
      setOrdersBusy(false);
    }
  };

  const runClearOrders = async () => {
    setClearOrdersBusy(true);
    setClearOrdersDone(null);
    try {
      const res = await fetch("/api/data/clear-orders", { method: "DELETE" });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const e =
          typeof raw === "object" && raw !== null && "error" in raw
            ? (raw as ApiErrorBody).error
            : undefined;
        alert(typeof e === "string" ? e : "Could not clear.");
        return;
      }
      const cnt = typeof raw === "object" && raw !== null && "count" in raw
        ? (raw as ApiOk).count
        : undefined;
      setClearOrdersDone(
        typeof cnt === "number" ? `Removed ${cnt} purchase order(s).` : "Cleared successfully.",
      );
      setClearOrdersOpen(false);
      setClearOrdersPhrase("");
      router.refresh();
    } finally {
      setClearOrdersBusy(false);
    }
  };

  const runClearAll = async () => {
    setClearAllBusy(true);
    setClearAllDone(null);
    try {
      const res = await fetch("/api/data/clear-all", { method: "DELETE" });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const e =
          typeof raw === "object" && raw !== null && "error" in raw
            ? (raw as ApiErrorBody).error
            : undefined;
        alert(typeof e === "string" ? e : "Could not clear.");
        return;
      }
      setClearAllDone("All catalog and order data removed. Store settings are preserved.");
      setClearAllOpen(false);
      setClearAllPhrase("");
      router.refresh();
    } finally {
      setClearAllBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <section>
        <h1 className="text-[20px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Data & Exports
        </h1>
        <p className="mt-1 text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
          Download your data or manage what Ventori stores.
        </p>
      </section>

      <section className={cn(settingsCardClass, "space-y-4")}>
        <h2 className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Export your data
        </h2>
        <p className="text-[12px] leading-relaxed text-[#9E9B92]">
          Your data always belongs to you. Export it anytime in standard CSV format.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void onCatalogDownload()}
            disabled={catalogBusy}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[8px] border border-[#E5E3DC] bg-white px-4 text-[13px] font-medium text-[#1A1915] hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:text-[#F1EFE8] dark:hover:bg-[#2A2A28]"
          >
            <Download className="size-4" aria-hidden />
            {catalogBusy ? "Preparing download…" : "Download product catalog"}
          </button>
          <button
            type="button"
            onClick={() => void onOrdersDownload()}
            disabled={ordersBusy}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[8px] border border-[#E5E3DC] bg-white px-4 text-[13px] font-medium text-[#1A1915] hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:text-[#F1EFE8] dark:hover:bg-[#2A2A28]"
          >
            <Download className="size-4" aria-hidden />
            {ordersBusy ? "Preparing download…" : "Download purchase orders"}
          </button>
        </div>
        {catalogBusy || ordersBusy ? (
          <p className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]" aria-live="polite">
            Preparing download…
          </p>
        ) : null}
      </section>

      <LockedSettingsCard
        title="QuickBooks sync"
        description="Connect directly to QuickBooks to sync data automatically without manual exports."
        badgeLabel="Coming soon"
      >
        <div className="h-24 rounded-[10px] border border-dashed border-[#E5E3DC]" />
      </LockedSettingsCard>

      <section
        className="rounded-[12px] border border-red-200 bg-red-50/20 p-6 dark:border-red-900/60 dark:bg-red-950/20"
        aria-labelledby="danger-heading"
      >
        <h2 id="danger-heading" className="text-[16px] font-medium text-red-700 dark:text-red-400">
          Danger zone
        </h2>
        <p className="mt-1 text-[13px] text-[#991B1B]/90 dark:text-red-300/90">
          These actions are permanent and cannot be undone.
        </p>

        <div className="mt-6 space-y-4">
          {clearOrdersDone !== null ? (
            <p className="text-[13px] text-[#2D5A3D]" role="status">
              {clearOrdersDone}
            </p>
          ) : null}

          {!clearOrdersOpen ? (
            <div className="space-y-2">
              <p className="text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
                Removes all purchase orders and line items. Your product catalog will be preserved.
              </p>
              <button
                type="button"
                className="h-9 rounded-[8px] border border-[#991B1B]/40 px-4 text-[13px] font-medium text-[#991B1B]"
                onClick={() => {
                  setClearOrdersOpen(true);
                  setClearOrdersPhrase("");
                }}
              >
                Clear all purchase orders
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-[8px] border border-red-100 bg-white/60 p-4 dark:border-red-950 dark:bg-neutral-950/40">
              <p className="text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                Type DELETE to confirm:
              </p>
              <input
                value={clearOrdersPhrase}
                onChange={(e) => setClearOrdersPhrase(e.target.value)}
                className={settingsInputClassWithState(false)}
                autoComplete="off"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={clearOrdersPhrase !== "DELETE" || clearOrdersBusy}
                  onClick={() => void runClearOrders()}
                  className={cn(
                    "h-9 rounded-[8px] px-4 text-[13px] font-medium",
                    clearOrdersPhrase === "DELETE"
                      ? "bg-[#991B1B] text-white"
                      : "cursor-not-allowed bg-red-100 text-red-300",
                  )}
                >
                  Confirm clear orders
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClearOrdersOpen(false);
                    setClearOrdersPhrase("");
                  }}
                  className="h-9 rounded-[8px] border border-[#E5E3DC] px-4 dark:border-[#333331]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 border-t border-red-200/60 pt-6 dark:border-red-900/50">
          {clearAllDone !== null ? (
            <p className="mb-4 text-[13px] text-[#2D5A3D]" role="status">
              {clearAllDone}
            </p>
          ) : null}

          {!clearAllOpen ? (
            <div className="space-y-2">
              <p className="text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
                Removes everything including products, orders, and catalog data. Store settings are
                preserved.
              </p>
              <button
                type="button"
                className="h-9 rounded-[8px] bg-[#991B1B] px-4 text-[13px] font-medium text-white hover:bg-[#7f1717]"
                onClick={() => {
                  setClearAllOpen(true);
                  setClearAllPhrase("");
                }}
              >
                Clear all data
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-[8px] border border-red-200 bg-white/70 p-4 dark:border-red-950 dark:bg-neutral-950/40">
              <p className="text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                Type CLEAR ALL to confirm:
              </p>
              <input
                value={clearAllPhrase}
                onChange={(e) => setClearAllPhrase(e.target.value)}
                className={settingsInputClassWithState(false)}
                autoComplete="off"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={clearAllPhrase !== "CLEAR ALL" || clearAllBusy}
                  onClick={() => void runClearAll()}
                  className={cn(
                    "h-9 rounded-[8px] px-4 text-[13px] font-medium text-white",
                    clearAllPhrase === "CLEAR ALL"
                      ? "bg-[#991B1B]"
                      : "cursor-not-allowed bg-red-200 text-red-100",
                  )}
                >
                  Erase data
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClearAllOpen(false);
                    setClearAllPhrase("");
                  }}
                  className="h-9 rounded-[8px] border border-[#E5E3DC] px-4 dark:border-[#333331]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
