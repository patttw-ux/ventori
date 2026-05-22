"use client";

import { useRouter } from "next/navigation";
import type { Dispatch, SetStateAction } from "react";
import { useCallback, useState } from "react";

import { LockedSettingsCard } from "@/components/settings/locked-settings-card";
import { SettingsSectionSaveToast } from "@/components/settings/settings-section-save-toast";
import { ToggleSwitch } from "@/components/settings/toggle-switch";
import { settingsCardClass } from "@/components/settings/settings-field-styles";
import { withStoreFieldDefaults } from "@/lib/settings/store-field-defaults";
import type { Store } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

type ApiErrorBody = { error?: string };

export function SettingsNotificationsSection(props: { initialStore: Store }) {
  const router = useRouter();
  const base = withStoreFieldDefaults(props.initialStore);

  const [digestWeekly, setDigestWeekly] = useState(base.notification_digest === "weekly");
  const [lowStock, setLowStock] = useState(base.notification_low_stock);
  const [poReminder, setPoReminder] = useState(base.notification_po_reminders);

  const [digestSaved, setDigestSaved] = useState(false);
  const [lowStockSaved, setLowStockSaved] = useState(false);
  const [poRemindersSaved, setPoRemindersSaved] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const runRowSaveToast = useCallback((setter: Dispatch<SetStateAction<boolean>>) => {
    setter(true);
    window.setTimeout(() => {
      setter(false);
    }, 2000);
  }, []);

  const autosaveField = async (
    key: string,
    body: Record<string, unknown>,
    toastSetter: Dispatch<SetStateAction<boolean>>,
  ) => {
    setBusyKey(key);
    try {
      const res = await fetch("/api/settings/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const e =
          typeof raw === "object" && raw !== null && "error" in raw
            ? (raw as ApiErrorBody).error
            : undefined;
        alert(typeof e === "string" ? e : "Could not save.");
        return;
      }
      runRowSaveToast(toastSetter);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const onDigest = (next: boolean) => {
    setDigestWeekly(next);
    void autosaveField(
      "digest",
      {
        notification_digest: next ? "weekly" : "off",
      },
      setDigestSaved,
    );
  };

  const onLowStock = (next: boolean) => {
    setLowStock(next);
    void autosaveField("low", { notification_low_stock: next }, setLowStockSaved);
  };

  const onPoRem = (next: boolean) => {
    setPoReminder(next);
    void autosaveField("po", { notification_po_reminders: next }, setPoRemindersSaved);
  };

  return (
    <div className="space-y-8 pb-10">
      <section>
        <h1 className="text-[20px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Notifications
        </h1>
        <p className="mt-1 text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
          Control how Ventori keeps you informed about your inventory.
        </p>
      </section>

      <section className={cn(settingsCardClass, "space-y-6")} aria-labelledby="in-app-heading">
        <h2 id="in-app-heading" className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          In-app notifications
        </h2>

        <div className="flex items-start gap-4">
          <ToggleSwitch
            checked={digestWeekly}
            onCheckedChange={onDigest}
            disabled={busyKey !== null}
            id="weekly-digest-toggle"
            aria-labelledby="weekly-digest-toggle-label"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="weekly-digest-toggle"
              id="weekly-digest-toggle-label"
              className="text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]"
            >
              Weekly inventory summary
            </label>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
              A weekly overview of your top performers, items needing attention, and purchase order
              status.
            </p>
          </div>
          <div className="shrink-0 self-center pt-1">
            <SettingsSectionSaveToast show={digestSaved} />
          </div>
        </div>

        <div className="flex items-start gap-4">
          <ToggleSwitch
            checked={lowStock}
            onCheckedChange={onLowStock}
            disabled={busyKey !== null}
            id="low-stock-toggle"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="low-stock-toggle"
              className="text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]"
            >
              Low stock alerts
            </label>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
              Get notified when items fall below your reorder threshold in the Needs Attention section.
            </p>
          </div>
          <div className="shrink-0 self-center pt-1">
            <SettingsSectionSaveToast show={lowStockSaved} />
          </div>
        </div>

        <div className="flex items-start gap-4">
          <ToggleSwitch
            checked={poReminder}
            onCheckedChange={onPoRem}
            disabled={busyKey !== null}
            id="po-reminders-toggle"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="po-reminders-toggle"
              className="text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]"
            >
              Purchase order reminders
            </label>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
              Reminders for draft purchase orders that haven&apos;t been reviewed.
            </p>
          </div>
          <div className="shrink-0 self-center pt-1">
            <SettingsSectionSaveToast show={poRemindersSaved} />
          </div>
        </div>
      </section>

      <LockedSettingsCard
        title="Email delivery"
        description="Receive notifications directly to your inbox. Connect an email provider to enable."
        badgeLabel="Coming soon"
      >
        <div className="h-24 rounded-[10px] border border-dashed border-[#E5E3DC] bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#2A2A28]" />
      </LockedSettingsCard>
    </div>
  );
}
