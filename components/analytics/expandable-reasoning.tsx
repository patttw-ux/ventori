"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { truncateWordAware } from "@/lib/utils/text-truncate";
import { cn } from "@/lib/utils";

const PREVIEW_MAX = 60;

const EXPAND_EASE = [0.04, 0.62, 0.23, 0.98] as const;

const reasoningMotionTransition = {
  duration: 0.22,
  ease: EXPAND_EASE,
};

function pillButtonClasses(extra?: string) {
  return cn(
    "inline-flex min-w-[32px] shrink-0 items-center justify-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] text-[#6B6960]",
    "bg-[#F1EFE8] transition-colors hover:bg-[#E5E3DC] dark:bg-[#2A2A28] dark:text-[#9E9B92] dark:hover:bg-[#333331]",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40",
    extra,
  );
}

export function ExpandableReasoning(props: { text: string | null }) {
  const [open, setOpen] = useState(false);
  const raw = props.text?.trim() ?? "";
  if (raw.length === 0) {
    return <span className="text-[13px] text-[#9E9B92]">—</span>;
  }

  const collapsedPreview = truncateWordAware(raw, PREVIEW_MAX);
  const needsTruncate = collapsedPreview.endsWith("...");

  return (
    <div className="w-[300px] max-w-[300px] text-[13px] leading-[1.45] text-[#6B6960] dark:text-[#9E9B92]">
      <AnimatePresence initial={false} mode="wait">
        {!open ? (
          <motion.div
            key="collapsed"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={reasoningMotionTransition}
            className="overflow-hidden"
          >
            <div className="flex w-full min-w-0 items-center gap-2">
              <span
                className="min-w-0 flex-1 truncate"
                title={needsTruncate ? raw : undefined}
              >
                {needsTruncate ? collapsedPreview : raw}
              </span>
              {needsTruncate ? (
                <button
                  type="button"
                  className={pillButtonClasses("ml-auto shrink-0")}
                  aria-expanded={false}
                  aria-label="Expand reasoning"
                  onClick={() => setOpen(true)}
                >
                  <ChevronDown className="size-3 shrink-0" aria-hidden />
                </button>
              ) : null}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="expanded"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={reasoningMotionTransition}
            className="overflow-hidden"
          >
            <div className="flex w-full min-w-0 items-start gap-2">
              <p className="min-w-0 flex-1 break-words text-[13px] leading-[1.45] text-[#6B6960] dark:text-[#9E9B92]">
                {raw}
              </p>
              <button
                type="button"
                className={pillButtonClasses("ml-auto shrink-0 self-start")}
                aria-expanded
                aria-label="Collapse reasoning"
                onClick={() => setOpen(false)}
              >
                <ChevronDown
                  className="size-3 shrink-0 rotate-180 transition-transform duration-200 ease-out"
                  aria-hidden
                />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
