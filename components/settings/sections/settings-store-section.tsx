"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { SettingsSectionSaveToast } from "@/components/settings/settings-section-save-toast";
import {
  settingsCardClass,
  settingsInputClassWithState,
} from "@/components/settings/settings-field-styles";
import {
  INDUSTRY_OPTIONS,
  type IndustrySlug,
} from "@/lib/settings/constants";
import { withStoreFieldDefaults } from "@/lib/settings/store-field-defaults";
import type { Store } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

const DEFAULT_INDUSTRY: IndustrySlug = "lighting_retail";

function normalizeIndustry(value: string | null): IndustrySlug {
  if (value === null) return DEFAULT_INDUSTRY;
  const ok = INDUSTRY_OPTIONS.some((o) => o.value === value);
  return ok ? (value as IndustrySlug) : DEFAULT_INDUSTRY;
}

type ApiErrorBody = { error?: string };

export function SettingsStoreSection(props: { initialStore: Store }) {
  const router = useRouter();
  const base = withStoreFieldDefaults(props.initialStore);

  const [store, setStore] = useState<Store>(base);
  const [name, setName] = useState(base.name);
  const [industry, setIndustry] = useState<IndustrySlug>(normalizeIndustry(store.industry));
  const [address, setAddress] = useState(store.address ?? "");
  const [phone, setPhone] = useState(store.phone ?? "");
  const [taxId, setTaxId] = useState(store.tax_id ?? "");

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const mergeStore = useCallback((row: Store) => {
    const n = withStoreFieldDefaults(row);
    setStore(n);
    setName(n.name);
    setIndustry(normalizeIndustry(n.industry));
    setAddress(n.address ?? "");
    setPhone(n.phone ?? "");
    setTaxId(n.tax_id ?? "");
  }, []);

  const runSaveToast = useCallback((setter: (v: boolean) => void) => {
    setter(true);
    window.setTimeout(() => {
      setter(false);
    }, 2000);
  }, []);

  const save = async () => {
    setError(null);
    if (name.trim().length < 1) {
      setError("Store name is required.");
      return;
    }
    const body: Record<string, string | null> = {};
    if (name.trim() !== store.name) body.name = name.trim();
    if (industry !== normalizeIndustry(store.industry)) body.industry = industry;
    const addrNorm = address.trim().length === 0 ? null : address.trim();
    if (addrNorm !== (store.address ?? null)) body.address = addrNorm;
    const phoneNorm = phone.trim().length === 0 ? null : phone.trim();
    if (phoneNorm !== (store.phone ?? null)) body.phone = phoneNorm;
    const taxNorm = taxId.trim().length === 0 ? null : taxId.trim();
    if (taxNorm !== (store.tax_id ?? null)) body.tax_id = taxNorm;

    if (Object.keys(body).length === 0) {
      runSaveToast(setSaved);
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

  const nameInvalid = error !== null && name.trim().length < 1;

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-[20px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Store information
        </h1>
        <p className="mt-1 text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
          Your store details appear on purchase orders and reports.
        </p>
      </section>

      <section className={cn(settingsCardClass)} aria-labelledby="settings-store-fields">
        <h2 id="settings-store-fields" className="sr-only">
          Store details
        </h2>
        <div className="space-y-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="store-name" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Store name<span className="text-[#B7504A]">*</span>
            </label>
            <input
              id="store-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Store"
              autoComplete="organization"
              className={settingsInputClassWithState(nameInvalid)}
              disabled={saving}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="store-industry" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Industry
            </label>
            <select
              id="store-industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value as IndustrySlug)}
              className={cn(
                settingsInputClassWithState(false),
                "cursor-pointer pr-8",
              )}
              disabled={saving}
            >
              {INDUSTRY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="store-address" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Address
            </label>
            <textarea
              id="store-address"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="123 Main St, New York, NY 10001"
              className={cn(settingsInputClassWithState(false), "min-h-[72px] resize-y py-2")}
              disabled={saving}
            />
            <p className="text-[12px] text-[#9E9B92]">Used on purchase order documents</p>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="store-phone" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Phone number
            </label>
            <input
              id="store-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (555) 000-0000"
              className={settingsInputClassWithState(false)}
              disabled={saving}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="store-tax" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Tax ID / EIN
            </label>
            <input
              id="store-tax"
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              placeholder="XX-XXXXXXX"
              className={settingsInputClassWithState(false)}
              disabled={saving}
            />
            <p className="text-[12px] text-[#9E9B92]">
              Appears on formal purchase order documents sent to vendors
            </p>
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

      <p className="text-[12px] italic leading-relaxed text-[#9E9B92]">
        Your store information is used to personalize purchase orders and AI recommendations. It is
        never shared with third parties.
      </p>
    </div>
  );
}
