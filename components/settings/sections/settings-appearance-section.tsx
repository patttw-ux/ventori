"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { LockedSettingsCard } from "@/components/settings/locked-settings-card";
import { SettingsSectionSaveToast } from "@/components/settings/settings-section-save-toast";
import {
  settingsCardClass,
  settingsInputClassWithState,
} from "@/components/settings/settings-field-styles";
import { ToggleSwitch } from "@/components/settings/toggle-switch";
import {
  getCompactTablesFromStorage,
  setCompactTablesInStorage,
} from "@/hooks/use-compact-tables";
import {
  DATE_FORMAT_OPTIONS,
  type DateFormatSlug,
} from "@/lib/settings/constants";
import { withStoreFieldDefaults } from "@/lib/settings/store-field-defaults";
import type { Store } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

const SIDEBAR_DEFAULT_KEY = "ventori_sidebar_collapsed_default";
const LEGACY_SIDEBAR_KEY = "ventori.sidebarCollapsed";
type ApiErrorBody = { error?: string };

function readSidebarDefaultCollapsed(): boolean {
  try {
    if (typeof window === "undefined") return false;
    const v = window.localStorage.getItem(SIDEBAR_DEFAULT_KEY);
    if (v === "true") return true;
    if (v === "false") return false;
    const legacy = window.localStorage.getItem(LEGACY_SIDEBAR_KEY);
    return legacy === "true";
  } catch {
    return false;
  }
}

function readCompact(): boolean {
  return getCompactTablesFromStorage();
}

export function SettingsAppearanceSection(props: { initialStore: Store }) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const base = withStoreFieldDefaults(props.initialStore);

  const [mounted, setMounted] = useState(false);
  const [dateFormat, setDateFormat] = useState<DateFormatSlug>(
    base.date_format as DateFormatSlug,
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [compactTables, setCompactTables] = useState(false);

  const [savingDate, setSavingDate] = useState(false);
  const [dateFormatSaved, setDateFormatSaved] = useState(false);
  const [sidebarDefaultSaved, setSidebarDefaultSaved] = useState(false);
  const [compactTablesSaved, setCompactTablesSaved] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const id = window.requestAnimationFrame(() => {
      if (!alive) return;
      setMounted(true);
      setSidebarCollapsed(readSidebarDefaultCollapsed());
      setCompactTables(readCompact());
    });
    return () => {
      alive = false;
      window.cancelAnimationFrame(id);
    };
  }, []);

  const runDateFormatSaveToast = () => {
    setDateFormatSaved(true);
    window.setTimeout(() => setDateFormatSaved(false), 2000);
  };

  const runSidebarDefaultSaveToast = () => {
    setSidebarDefaultSaved(true);
    window.setTimeout(() => setSidebarDefaultSaved(false), 2000);
  };

  const runCompactTablesSaveToast = () => {
    setCompactTablesSaved(true);
    window.setTimeout(() => setCompactTablesSaved(false), 2000);
  };

  const saveDateFormat = async () => {
    if (dateFormat === base.date_format) {
      runDateFormatSaveToast();
      return;
    }
    setDateError(null);
    setSavingDate(true);
    try {
      const res = await fetch("/api/settings/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date_format: dateFormat }),
      });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const e =
          typeof raw === "object" && raw !== null && "error" in raw
            ? (raw as ApiErrorBody).error
            : undefined;
        setDateError(typeof e === "string" ? e : "Could not save.");
        return;
      }
      runDateFormatSaveToast();
      router.refresh();
    } finally {
      setSavingDate(false);
    }
  };

  const activeTheme = mounted ? (theme === "system" ? "system" : theme) : "system";

  const themeOption = (opts: {
    value: "light" | "dark" | "system";
    label: string;
    Icon: typeof Sun;
  }) => {
    const active = activeTheme === opts.value;
    return (
      <button
        type="button"
        onClick={() => setTheme(opts.value)}
        className={cn(
          "flex flex-1 flex-col items-center rounded-[10px] border px-3 py-4 transition-colors",
          active
            ? "border-2 border-[#2D5A3D] bg-[#EBF2ED] dark:border-[#2D5A3D] dark:bg-[#1A3028]"
            : "border border-[#E5E3DC] hover:border-[#C8C5BC] hover:bg-[#F7F6F3] dark:border-[#333331] dark:hover:bg-[#2A2A28]",
        )}
      >
        <span className="relative block w-full">
          {active ? (
            <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-[#2D5A3D] text-white">
              <Check className="size-3" strokeWidth={3} aria-hidden />
            </span>
          ) : null}
          <opts.Icon className="mx-auto size-5 text-[#6B6960] dark:text-[#9E9B92]" aria-hidden />
        </span>
        <span className="mt-2 text-center text-[13px] text-[#1A1915] dark:text-[#F1EFE8]">
          {opts.label}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-8 pb-10">
      <section>
        <h1 className="text-[20px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">Appearance</h1>
        <p className="mt-1 text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
          Customize how Ventori looks and feels on this device.
        </p>
      </section>

      <section className={cn(settingsCardClass, "space-y-4")}>
        <h2 className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">Theme</h2>
        <div className="flex gap-3">
          {themeOption({ value: "light", label: "Light", Icon: Sun })}
          {themeOption({ value: "dark", label: "Dark", Icon: Moon })}
          {themeOption({ value: "system", label: "System", Icon: Monitor })}
        </div>
        {!mounted ? (
          <p className="text-[12px] text-[#9E9B92]">Loading theme…</p>
        ) : null}
      </section>

      <section className={cn(settingsCardClass, "space-y-4")}>
        <h2 className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Date format
        </h2>
        <div className="flex flex-col gap-1">
          <label htmlFor="date-format" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
            How dates appear throughout Ventori
          </label>
          <select
            id="date-format"
            value={dateFormat}
            onChange={(e) => setDateFormat(e.target.value as DateFormatSlug)}
            className={cn(settingsInputClassWithState(false), "cursor-pointer pr-8")}
            disabled={savingDate}
          >
            {DATE_FORMAT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        {dateError !== null ? (
          <p className="text-[13px] text-[#B7504A]" role="alert">
            {dateError}
          </p>
        ) : null}
        <div className="flex justify-end gap-3">
          <SettingsSectionSaveToast show={dateFormatSaved} />
          <button
            type="button"
            onClick={() => void saveDateFormat()}
            disabled={savingDate}
            className="h-9 rounded-[8px] bg-[#2D5A3D] px-4 text-[13px] font-medium text-white hover:bg-[#244832]"
          >
            {savingDate ? "Saving…" : "Save date format"}
          </button>
        </div>
      </section>

      <section className={cn(settingsCardClass, "space-y-5")}>
        <h2 className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Layout preferences
        </h2>
        <div className="flex items-start gap-4">
          <ToggleSwitch
            checked={sidebarCollapsed}
            onCheckedChange={(next) => {
              setSidebarCollapsed(next);
              try {
                window.localStorage.setItem(SIDEBAR_DEFAULT_KEY, next ? "true" : "false");
                window.localStorage.setItem(LEGACY_SIDEBAR_KEY, next ? "true" : "false");
              } catch {
                /* ignore */
              }
              runSidebarDefaultSaveToast();
            }}
            id="sidebar-default"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="sidebar-default"
              className="text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]"
            >
              Start with sidebar collapsed
            </label>
            <p className="mt-1 text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              On your next visit, Ventori remembers this preference via your browser.
            </p>
          </div>
          <div className="shrink-0 self-center pt-1">
            <SettingsSectionSaveToast show={sidebarDefaultSaved} />
          </div>
        </div>

        <div className="flex items-start gap-4">
          <ToggleSwitch
            checked={compactTables}
            onCheckedChange={(next) => {
              setCompactTables(next);
              setCompactTablesInStorage(next);
              runCompactTablesSaveToast();
            }}
            id="compact-toggle"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="compact-toggle"
              className="text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]"
            >
              Compact table rows
            </label>
            <p className="mt-1 text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              Reduces vertical padding on purchase orders and rankings tables on this browser.
            </p>
          </div>
          <div className="shrink-0 self-center pt-1">
            <SettingsSectionSaveToast show={compactTablesSaved} />
          </div>
        </div>
      </section>

      <LockedSettingsCard
        title="Custom branding"
        description="Add your store logo to purchase order exports and reports."
        badgeLabel="Coming soon"
      >
        <div className="h-24 rounded-[10px] border border-dashed border-[#E5E3DC] bg-[#F7F6F3] dark:border-[#333331]" />
      </LockedSettingsCard>
    </div>
  );
}
