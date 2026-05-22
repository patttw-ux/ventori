"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import type { DashboardBriefingAlert } from "@/lib/dashboard/server-data";
import { cn } from "@/lib/utils";

const ANALYTICS_STORAGE_PREFIX = "ventori_analytics_summary_";

const ANALYTICS_SUMMARY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function storageKey(storeId: string): string {
  return `${ANALYTICS_STORAGE_PREFIX}${storeId}`;
}

function parseAnalyticsCached(raw: string | null): { generated_at: string } | null {
  if (raw === null || raw.length === 0) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    if (typeof v !== "object" || v === null) return null;
    const o = v as Record<string, unknown>;
    const generated_at = o.generated_at;
    const summary = o.summary;
    if (typeof generated_at !== "string" || typeof summary !== "string") {
      return null;
    }
    return { generated_at };
  } catch {
    return null;
  }
}

function hasRecentAnalyticsSummary(storeId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const parsed = parseAnalyticsCached(window.localStorage.getItem(storageKey(storeId)));
    if (parsed === null) return false;
    const t = Date.parse(parsed.generated_at);
    if (Number.isNaN(t)) return false;
    return Date.now() - t < ANALYTICS_SUMMARY_MAX_AGE_MS;
  } catch {
    return false;
  }
}

function sortBriefingAlerts(a: DashboardBriefingAlert, b: DashboardBriefingAlert): number {
  if (a.severity !== b.severity) {
    if (a.severity === "red") return -1;
    if (b.severity === "red") return 1;
  }
  return a.priority - b.priority;
}

const analyticsNudgeAlert: DashboardBriefingAlert = {
  id: "analytics-nudge",
  severity: "amber",
  priority: 3,
  title: "Analytics ready to generate",
  context: "Summarize purchase patterns from your PO line items",
  actionHref: "/analytics",
  actionLabel: "View Analytics",
};

function panelClasses(severity: "red" | "amber"): string {
  if (severity === "red") {
    return "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950";
  }
  return "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950";
}

function leftBorderClass(severity: "red" | "amber"): string {
  return severity === "red"
    ? "border-l-4 border-l-red-500"
    : "border-l-4 border-l-amber-500";
}

export function DashboardBriefingAttention(props: {
  storeId: string;
  briefingAlerts: DashboardBriefingAlert[];
  analyticsNudgeEligible: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [delaysDone, setDelaysDone] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      setMounted(true);
      setVisible(true);
    });
  }, []);

  const mergedAlerts = useMemo(() => {
    const base = [...props.briefingAlerts];
    if (!mounted || !props.analyticsNudgeEligible) {
      return base.sort(sortBriefingAlerts).slice(0, 5);
    }
    if (hasRecentAnalyticsSummary(props.storeId)) {
      return base.sort(sortBriefingAlerts).slice(0, 5);
    }
    return [...base, analyticsNudgeAlert].sort(sortBriefingAlerts).slice(0, 5);
  }, [mounted, props.analyticsNudgeEligible, props.briefingAlerts, props.storeId]);

  const awaitingAnalyticsCheck =
    !mounted &&
    props.analyticsNudgeEligible &&
    props.briefingAlerts.length === 0;

  useEffect(() => {
    const maxDelay = Math.max(0, (mergedAlerts.length - 1) * 75);
    const id = window.setTimeout(() => setDelaysDone(true), maxDelay + 250);
    return () => window.clearTimeout(id);
  }, [mergedAlerts.length]);

  const showAllClear =
    mergedAlerts.length === 0 && !awaitingAnalyticsCheck;

  return (
    <section className="space-y-4">
      <h2 className="border-b border-[#E5E3DC] pb-2 text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92] dark:border-[#333331]">
        Today — needs attention
      </h2>

      {awaitingAnalyticsCheck ? (
        <div
          className="h-[104px] rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card animate-pulse dark:border-[#333331] dark:bg-[#262624] dark:shadow-none"
          aria-busy
          aria-label="Loading alerts"
        />
      ) : null}

      {showAllClear ? (
        <motion.div
          initial={false}
          animate={visible ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="rounded-[12px] border border-l-4 border-green-200 border-l-green-600 bg-green-50 px-5 py-4 shadow-card dark:border-green-900 dark:border-l-green-600 dark:bg-green-950 dark:shadow-none"
        >
          <p className="text-[16px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]">
            Nothing needs attention today
          </p>
          <p className="mt-1 text-[13px] font-normal leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
            All clear.
          </p>
        </motion.div>
      ) : null}

      {!awaitingAnalyticsCheck && mergedAlerts.length > 0 ? (
        <ul className="space-y-4">
          {mergedAlerts.map((alert, index) => {
            const delayMs = 120 + index * 75;
            return (
              <motion.li
                key={alert.id}
                style={{
                  transitionDelay: delaysDone || !visible ? "0ms" : `${delayMs}ms`,
                }}
                className={cn(
                  "rounded-[12px] border px-5 py-4 shadow-card dark:shadow-none",
                  panelClasses(alert.severity),
                  leftBorderClass(alert.severity),
                  "ease-out transition-[opacity,transform] duration-200",
                  visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
                )}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[16px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]">
                      {alert.title}
                    </p>
                    <p className="text-[13px] font-normal leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
                      {alert.context}
                    </p>
                  </div>
                  <Link
                    href={alert.actionHref}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "shrink-0 self-start sm:self-center",
                    )}
                  >
                    {alert.actionLabel}
                  </Link>
                </div>
              </motion.li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
