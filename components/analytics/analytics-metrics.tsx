"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

type MetricTone = "neutral" | "forest" | "amber" | "danger";

type MetricCardDef = {
  label: string;
  subtext: string;
  value: string;
  index: number;
  visible: boolean;
  delaysDone: boolean;
  multilineValue?: boolean;
  tone: MetricTone;
};

function toneClasses(tone: MetricTone): string {
  switch (tone) {
    case "forest":
      return "text-[#2D5A3D] dark:text-[#6EBF9A]";
    case "amber":
      return "text-[#B45309] dark:text-[#FBB040]";
    case "danger":
      return "text-[#991B1B] dark:text-[#FCA5A5]";
    default:
      return "text-[#1A1915] dark:text-[#F1EFE8]";
  }
}

function MetricCard(props: MetricCardDef) {
  const {
    label,
    value,
    subtext,
    index,
    visible,
    delaysDone,
    multilineValue,
    tone,
  } = props;
  const delayMs = index * 75;
  return (
    <motion.div
      style={{
        transitionDelay: delaysDone || !visible ? "0ms" : `${delayMs}ms`,
      }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.2 }}
      className={cn(
        "relative overflow-hidden rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-8 py-6 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none",
        "ease-out transition-[opacity,transform,background-color,border-color,box-shadow] duration-200",
        "hover:border-[#C8C5BC] hover:bg-[#FAFAF8] dark:hover:border-[#333331] dark:hover:bg-[#1C1C1A]",
        visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
      )}
    >
      <div className="relative z-[1]">
        <p className="text-[12px] font-normal leading-[1.5] text-[#9E9B92]">
          {label}
        </p>
        <p
          className={cn(
            "mt-2 text-[24px] font-medium leading-[1.2] tracking-[-0.01em]",
            toneClasses(tone),
          )}
        >
          {multilineValue ? (
            <span className="block text-[18px] font-medium leading-snug">
              {value}
            </span>
          ) : (
            value
          )}
        </p>
        <p className="mt-1.5 text-[12px] font-normal leading-[1.45] text-[#6B6960] dark:text-[#9E9B92]">
          {subtext}
        </p>
      </div>
    </motion.div>
  );
}

function avgSellThroughTone(
  pct: number | null,
): MetricTone {
  if (pct === null) return "neutral";
  if (pct >= 70) return "forest";
  if (pct >= 40) return "amber";
  return "danger";
}

function deadStockTone(count: number): MetricTone {
  if (count === 0) return "forest";
  if (count <= 5) return "amber";
  return "danger";
}

function singleOrderTone(count: number): MetricTone {
  if (count > 3) return "amber";
  return "neutral";
}

export function AnalyticsMetrics(props: {
  totalUnitsOrderedApprovedPo: number;
  leadingCollectionDisplayName: string;
  leadingCollectionUnits: number;
  avgSellThroughPercent: number | null;
  hasSalesRecords: boolean;
  deadStockRiskCount: number;
  singleOrderSkuCount: number;
}) {
  const [visible, setVisible] = useState(false);
  const [delaysDone, setDelaysDone] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setVisible(true));
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => setDelaysDone(true), 700);
    return () => window.clearTimeout(id);
  }, []);

  const leadingValue =
    props.leadingCollectionUnits > 0
      ? props.leadingCollectionDisplayName
      : "—";

  const avgValue =
    props.avgSellThroughPercent !== null
      ? `${Math.round(props.avgSellThroughPercent)}%`
      : "—";

  const avgSub = props.hasSalesRecords
    ? "Units sold vs ordered"
    : "Upload sales data to unlock";

  const metrics: MetricCardDef[] = [
    {
      label: "Total units ordered",
      subtext: "Across all purchase orders",
      value: String(props.totalUnitsOrderedApprovedPo),
      index: 0,
      visible,
      delaysDone,
      tone: "neutral",
    },
    {
      label: "Leading category",
      subtext: "By units recommended",
      value: leadingValue,
      index: 1,
      visible,
      delaysDone,
      multilineValue: leadingValue.length > 18,
      tone: "neutral",
    },
    {
      label: "Avg sell-through",
      subtext: avgSub,
      value: avgValue,
      index: 2,
      visible,
      delaysDone,
      tone: avgSellThroughTone(props.avgSellThroughPercent),
    },
    {
      label: "Dead stock risk",
      subtext: "SKUs needing review",
      value: String(props.deadStockRiskCount),
      index: 3,
      visible,
      delaysDone,
      tone: deadStockTone(props.deadStockRiskCount),
    },
    {
      label: "Ordered once",
      subtext: "Low reorder confidence",
      value: String(props.singleOrderSkuCount),
      index: 4,
      visible,
      delaysDone,
      tone: singleOrderTone(props.singleOrderSkuCount),
    },
    {
      label: "Top vendor",
      subtext: "Link vendors to purchase orders to unlock",
      value: "—",
      index: 5,
      visible,
      delaysDone,
      tone: "neutral",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
      {metrics.map((m) => (
        <MetricCard
          key={m.label}
          label={m.label}
          subtext={m.subtext}
          value={m.value}
          index={m.index}
          visible={m.visible}
          delaysDone={m.delaysDone}
          multilineValue={m.multilineValue}
          tone={m.tone}
        />
      ))}
    </div>
  );
}
