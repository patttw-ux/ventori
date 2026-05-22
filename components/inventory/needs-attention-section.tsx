"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useState } from "react";

import type {
  AttentionFlagKind,
  AttentionItem,
} from "@/lib/inventory/server-data";
import { cn } from "@/lib/utils";

const sectionHeading =
  "text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]";

const SKU_DISPLAY_MAX = 16;

function attentionFlagBadgeClass(kind: AttentionFlagKind): string {
  switch (kind) {
    case "reorder_soon":
      return "bg-[#2D5A3D] text-white dark:bg-[#1A3028] dark:text-[#6EBF9A]";
    case "review":
      return "bg-[#B45309] text-white dark:bg-[#2D1F0A] dark:text-[#FBB040]";
    case "first_order_only":
      return "bg-[#9E9B92] text-white dark:bg-[#2A2A28] dark:text-[#9E9B92]";
    default: {
      const _e: never = kind;
      return _e;
    }
  }
}

function skuCellContent(sku: string): { display: string; fullTitle: string | undefined } {
  if (sku.length <= SKU_DISPLAY_MAX) {
    return { display: sku, fullTitle: undefined };
  }
  return {
    display: `${sku.slice(0, SKU_DISPLAY_MAX)}…`,
    fullTitle: sku,
  };
}

export function NeedsAttentionSection(props: { items: AttentionItem[] }) {
  const { items } = props;
  const [introComplete, setIntroComplete] = useState(false);
  const introGateComplete = introComplete || items.length === 0;

  return (
    <section className="space-y-4 px-10 pt-10">
      <div>
        <h2 className={sectionHeading}>Needs attention</h2>
        <p className="mt-1 text-[14px] font-normal text-[#6B6960] dark:text-[#9E9B92]">
          Items requiring action this week
        </p>
      </div>

      {items.length === 0 ? (
        <div className="flex items-center gap-3 rounded-[12px] border border-[#E5E3DC] bg-[#FAFAF8] px-5 py-4 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
          <Check className="size-5 shrink-0 text-[#2D5A3D]" strokeWidth={2} aria-hidden />
          <p className="text-[14px] font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">All products look healthy</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => {
            const isLastIntroRow =
              items.length > 0 && index === items.length - 1 && !introComplete;
            const transition = introGateComplete
              ? {
                  opacity: { duration: 0.15 },
                  y: { duration: 0.15 },
                }
              : {
                  opacity: {
                    delay: index * 0.06,
                    duration: 0.2,
                    ease: "easeOut" as const,
                  },
                  y: {
                    delay: index * 0.06,
                    duration: 0.2,
                    ease: "easeOut" as const,
                  },
                };
            const skuCell = skuCellContent(item.sku);
            return (
              <motion.li
                key={item.productId}
                layout={false}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={transition}
                onAnimationComplete={() => {
                  if (isLastIntroRow) {
                    setIntroComplete(true);
                  }
                }}
              >
                <a
                  href={`#catalog-product-${item.productId}`}
                  className="flex w-full min-w-0 flex-nowrap items-center justify-between gap-3 rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-4 py-3 shadow-card transition-colors hover:border-[#2D5A3D]/40 hover:bg-[#FAFAF8] dark:border-[#333331] dark:bg-[#262624] dark:shadow-none dark:hover:border-[#2D5A3D]/40 dark:hover:bg-[#2A2A28]"
                >
                  <span
                    className="w-[130px] shrink-0 truncate font-mono text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]"
                    title={skuCell.fullTitle}
                  >
                    {skuCell.display}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
                    {item.name}
                  </span>
                  <div className="flex w-[130px] shrink-0 items-center justify-center">
                    <span
                      className={cn(
                        "inline-flex h-7 min-h-[1.75rem] min-w-0 max-w-full items-center justify-center rounded-full px-2.5 text-center text-[11px] font-medium",
                        attentionFlagBadgeClass(item.flag),
                      )}
                    >
                      {item.flagLabel}
                    </span>
                  </div>
                  <div className="w-[120px] shrink-0 text-right text-[12px] text-[#6B6960] dark:text-[#9E9B92]">
                    Rec. qty:{" "}
                    <span className="font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">{item.recommendedQtyDisplay}</span>
                  </div>
                  <div className="w-[200px] shrink-0 text-right text-[12px] text-[#6B6960] dark:text-[#9E9B92]">
                    Last ordered:{" "}
                    <span className="font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">{item.lastOrderedLabel}</span>
                  </div>
                </a>
              </motion.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
