"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { SettingsSectionSaveToast } from "@/components/settings/settings-section-save-toast";
import {
  settingsCardClass,
  settingsInputClassWithState,
} from "@/components/settings/settings-field-styles";
import {
  CURRENCY_OPTIONS,
  type CurrencyCode,
  PREFERRED_UNIT_OPTIONS,
  type PreferredUnitSlug,
  REORDER_FREQUENCY_OPTIONS,
  type ReorderFrequencySlug,
} from "@/lib/settings/constants";
import { withStoreFieldDefaults } from "@/lib/settings/store-field-defaults";
import type { Store } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

type ApiErrorBody = { error?: string };

function normalizeReorderFrequency(value: string): ReorderFrequencySlug {
  const ok = REORDER_FREQUENCY_OPTIONS.some((o) => o.value === value);
  return ok ? (value as ReorderFrequencySlug) : "weekly";
}

export function SettingsInventorySection(props: {
  initialStore: Store;
  purchaseOrderCount: number;
}) {
  const router = useRouter();
  const base = withStoreFieldDefaults(props.initialStore);
  const [store, setStore] = useState<Store>(base);

  const [leadDays, setLeadDays] = useState(store.default_lead_time_days);
  const [safetyDays, setSafetyDays] = useState(store.safety_stock_days);
  const [reorderFrequency, setReorderFrequency] = useState<ReorderFrequencySlug>(
    normalizeReorderFrequency(store.reorder_frequency),
  );
  const [lowStockDays, setLowStockDays] = useState(store.low_stock_threshold_days);
  const [preferredUnit, setPreferredUnit] = useState<PreferredUnitSlug>(
    base.preferred_unit as PreferredUnitSlug,
  );
  const [currency, setCurrency] = useState<CurrencyCode>(base.currency as CurrencyCode);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const mergeStore = useCallback((row: Store) => {
    const n = withStoreFieldDefaults(row);
    setStore(n);
    setLeadDays(n.default_lead_time_days);
    setSafetyDays(n.safety_stock_days);
    setReorderFrequency(normalizeReorderFrequency(n.reorder_frequency));
    setLowStockDays(n.low_stock_threshold_days);
    setPreferredUnit(n.preferred_unit as PreferredUnitSlug);
    setCurrency(n.currency as CurrencyCode);
  }, []);

  const runSaveToast = useCallback((setter: (v: boolean) => void) => {
    setter(true);
    window.setTimeout(() => setter(false), 2000);
  }, []);

  const save = async () => {
    setError(null);
    const body: Record<string, number | string> = {};
    if (leadDays !== store.default_lead_time_days) body.default_lead_time_days = leadDays;
    if (safetyDays !== store.safety_stock_days) body.safety_stock_days = safetyDays;
    if (
      reorderFrequency !== normalizeReorderFrequency(store.reorder_frequency)
    ) {
      body.reorder_frequency = reorderFrequency;
    }
    if (lowStockDays !== store.low_stock_threshold_days) {
      body.low_stock_threshold_days = lowStockDays;
    }
    if (preferredUnit !== store.preferred_unit) body.preferred_unit = preferredUnit;
    if (currency !== store.currency) body.currency = currency;

    if (Object.keys(body).length === 0) {
      runSaveToast(setSaved);
      return;
    }
    if (leadDays < 1 || leadDays > 365) {
      setError("Lead time must be between 1 and 365 days.");
      return;
    }
    if (safetyDays < 0 || safetyDays > 90) {
      setError("Safety stock buffer must be between 0 and 90 days.");
      return;
    }
    if (lowStockDays < 7 || lowStockDays > 90) {
      setError("Low stock threshold must be between 7 and 90 days.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/settings/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const err =
          typeof raw === "object" && raw !== null && "error" in raw
            ? (raw as ApiErrorBody).error
            : undefined;
        setError(typeof err === "string" ? err : "Could not save settings.");
        return;
      }
      if (
        typeof raw === "object" &&
        raw !== null &&
        "store" in raw &&
        typeof (raw as { store?: unknown }).store === "object" &&
        (raw as { store: Store | null }).store !== null
      ) {
        mergeStore((raw as { store: Store }).store);
      }
      runSaveToast(setSaved);
      router.refresh();
    } catch {
      setError("Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const x = lowStockDays;

  return (
    <div className="space-y-8 pb-10">
      <section>
        <h1 className="text-[20px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Inventory settings
        </h1>
        <p className="mt-1 text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
          These settings directly affect reorder calculations and stock alerts.
        </p>
      </section>

      <section className={cn(settingsCardClass)} aria-labelledby="inv-settings-fields">
        <h2 id="inv-settings-fields" className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Reorder preferences
        </h2>
        <div className="mt-5 space-y-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-lead" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Default lead time (days)
            </label>
            <input
              id="inv-lead"
              type="number"
              min={1}
              max={365}
              value={leadDays}
              onChange={(e) => setLeadDays(Number.parseInt(e.target.value, 10) || 0)}
              className={settingsInputClassWithState(false)}
              disabled={saving}
            />
            <p className="text-[12px] text-[#9E9B92]">
              How many days does it typically take for orders to arrive from your vendors?
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-safety" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Safety stock buffer (days)
            </label>
            <input
              id="inv-safety"
              type="number"
              min={0}
              max={90}
              value={safetyDays}
              onChange={(e) => setSafetyDays(Number.parseInt(e.target.value, 10) || 0)}
              className={settingsInputClassWithState(false)}
              disabled={saving}
            />
            <p className="text-[12px] text-[#9E9B92]">
              Extra days of stock as a buffer against delays or demand spikes (added to reorder
              point).
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-freq" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Reorder frequency
            </label>
            <select
              id="inv-freq"
              value={reorderFrequency}
              onChange={(e) =>
                setReorderFrequency(e.target.value as ReorderFrequencySlug)}
              className={cn(settingsInputClassWithState(false), "cursor-pointer pr-8")}
              disabled={saving}
            >
              {REORDER_FREQUENCY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="inv-low-stock" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Low stock alert threshold (days)
            </label>
            <input
              id="inv-low-stock"
              type="number"
              min={7}
              max={90}
              value={lowStockDays}
              onChange={(e) => setLowStockDays(Number.parseInt(e.target.value, 10) || 7)}
              className={settingsInputClassWithState(false)}
              disabled={saving}
            />
            <p className="text-[12px] text-[#9E9B92] mt-1">
              Flag items as &apos;Order soon&apos; when estimated stock drops below this many days.
              Currently set to {x} days — items with less than {x} days of stock will appear in
              Needs Attention.
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="inv-unit" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Default unit of measure
            </label>
            <select
              id="inv-unit"
              value={preferredUnit}
              onChange={(e) => setPreferredUnit(e.target.value as PreferredUnitSlug)}
              className={cn(settingsInputClassWithState(false), "cursor-pointer pr-8")}
              disabled={saving}
            >
              {PREFERRED_UNIT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="text-[12px] text-[#9E9B92]">
              Applied to new products added to your catalog.
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="inv-curr" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Currency
            </label>
            <select
              id="inv-curr"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className={cn(settingsInputClassWithState(false), "cursor-pointer pr-8")}
              disabled={saving}
            >
              {CURRENCY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error !== null ? (
          <p className="mt-3 text-[13px] text-[#B7504A]" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex items-center justify-end gap-3">
          <SettingsSectionSaveToast show={saved} />
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="h-9 shrink-0 rounded-[8px] bg-[#2D5A3D] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#244832] disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </section>

      <section
        className="rounded-[8px] border border-[#E5E3DC] bg-[#F7F6F3] px-5 py-4 dark:border-[#333331] dark:bg-[#262624]"
        aria-labelledby="how-reorder-works-heading"
      >
        <h2
          id="how-reorder-works-heading"
          className="text-[14px] font-medium text-[#1A1915] dark:text-[#F1EFE8]"
        >
          How reorder calculations work
        </h2>
        <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
          <p>
            Ventori estimates when to reorder using: Reorder Point = (avg daily sales × lead time) +
            safety stock buffer
          </p>
          <p>
            These calculations improve as you record more purchase orders. Currently based on{" "}
            {props.purchaseOrderCount.toLocaleString()} purchase order
            {props.purchaseOrderCount === 1 ? "" : "s"}.
          </p>
        </div>
      </section>
    </div>
  );
}
