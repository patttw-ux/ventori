"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";

import type { RecentPurchaseOrderRow } from "@/lib/dashboard/server-data";
import type { PurchaseOrderStatus } from "@/lib/supabase/types";

import { cn } from "@/lib/utils";

const activityRowVariants = {
  rest: {},
  hover: {},
} as const;

const activityStripeVariants = {
  rest: { opacity: 0 },
  hover: { opacity: 1 },
} as const;

function badgeClasses(status: PurchaseOrderStatus): string {
  switch (status) {
    case "draft":
      return "bg-[#F1EFE8] text-[#6B6960] dark:bg-[#2A2A28] dark:text-[#9E9B92]";
    case "approved":
      return "bg-[#EBF2ED] text-[#2D5A3D] dark:bg-[#1A3028] dark:text-[#6EBF9A]";
    case "sent":
      return "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#0A1628] dark:text-[#60A5FA]";
  }
}

function formatPoDate(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(t));
}

export function DashboardRecentActivity(props: {
  rows: RecentPurchaseOrderRow[];
}) {
  const [visible, setVisible] = useState(false);
  const [delaysDone, setDelaysDone] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setVisible(true));
  }, []);

  useEffect(() => {
    const maxDelay = Math.max(0, (props.rows.length - 1) * 75);
    const id = window.setTimeout(() => setDelaysDone(true), maxDelay + 250);
    return () => window.clearTimeout(id);
  }, [props.rows.length]);

  if (props.rows.length === 0) {
    return (
      <section className="space-y-4">
        <h2 className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">
          Recent activity
        </h2>
        <div className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-8 py-10 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
          <p className="text-[14px] leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
            No orders yet —{" "}
            <Link href="/inventory" className="font-medium text-[#2D5A3D] underline-offset-2 hover:underline">
              upload a sales report
            </Link>{" "}
            to get started.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <h2 className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">
        Recent activity
      </h2>
      <ul className="divide-y divide-[#E5E3DC] overflow-hidden rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card dark:divide-[#333331] dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
        {props.rows.map((row, index) => {
          const delayMs = 140 + index * 75;
          return (
            <motion.li
              key={row.id}
              variants={activityRowVariants}
              initial="rest"
              whileHover="hover"
              style={{
                transitionDelay:
                  delaysDone || !visible ? "0ms" : `${delayMs}ms`,
              }}
              className={cn(
                "group relative flex flex-wrap items-center justify-between gap-3 px-8 py-4",
                "transition-[opacity,transform,background-color] duration-200 ease-out",
                "hover:bg-[#F7F6F3] dark:hover:bg-[#2A2A28]",
                visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
              )}
            >
              <motion.span
                aria-hidden
                variants={activityStripeVariants}
                transition={{ duration: 0.15 }}
                className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-[#2D5A3D]"
              />
              <div className="relative z-[1] min-w-0 space-y-0.5">
                <p className="text-[14px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]">
                  {formatPoDate(row.generatedAt)}
                </p>
                <p className="text-[13px] font-normal leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
                  {row.itemCount === 1 ? "1 item" : `${row.itemCount} items`}
                </p>
              </div>
              <span
                className={cn(
                  "relative z-[1] inline-flex shrink-0 rounded-[8px] px-3 py-1 text-[12px] font-medium capitalize leading-[1.5]",
                  badgeClasses(row.status),
                )}
              >
                {row.status}
              </span>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}
