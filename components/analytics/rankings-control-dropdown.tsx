"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import { cn } from "@/lib/utils";

const PANEL_TRANSITION = {
  duration: 0.12,
  ease: "easeOut" as const,
};

type RankingsControlDropdownProps<T extends string> = {
  labelText: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
};

export function RankingsControlDropdown<T extends string>(
  props: RankingsControlDropdownProps<T>,
) {
  const { labelText, value, options, onChange, isOpen, onOpenChange } = props;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;

  const selectedLabel = options.find((o) => o.value === value)?.label ?? value;

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) {
        return;
      }
      onOpenChange(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen, onOpenChange]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onOpenChange]);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-[12px] text-[#9E9B92]">{labelText}</span>
      <div className="relative w-fit">
        <button
          ref={triggerRef}
          type="button"
          id={`${baseId}-trigger`}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          onClick={() => onOpenChange(!isOpen)}
          className={cn(
            "inline-flex min-h-[36px] w-fit min-w-[240px] items-center justify-between gap-2 rounded-[8px] border border-[#E5E3DC] bg-white px-3 py-2 text-left text-[12px] text-[#1A1915] transition-colors duration-200 hover:border-[#2D5A3D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2D5A3D] focus-visible:outline-offset-0 dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]",
          )}
        >
          <span className="min-w-0 flex-1 truncate">{selectedLabel}</span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 transition-transform duration-150 ease-out",
              isOpen ? "rotate-180" : "rotate-0",
            )}
            aria-hidden
          />
        </button>
        <AnimatePresence>
          {isOpen ? (
            <motion.div
              ref={panelRef}
              id={listboxId}
              role="listbox"
              aria-labelledby={`${baseId}-trigger`}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={PANEL_TRANSITION}
              className="absolute left-0 top-[calc(100%+4px)] z-50 min-w-[240px] overflow-hidden rounded-[8px] border border-[#E5E3DC] bg-white py-1 shadow-lg dark:border-[#333331] dark:bg-[#262624]"
            >
              {options.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={opt.value === value}
                  className={cn(
                    "flex w-full px-3 py-2 text-left text-[12px] text-[#1A1915] dark:text-[#F1EFE8]",
                    opt.value === value
                      ? "bg-[#F1EFE8] dark:bg-[#2A2A28]"
                      : "hover:bg-[#FAFAF8] dark:hover:bg-[#2A2A28]",
                  )}
                  onClick={() => {
                    onChange(opt.value);
                    onOpenChange(false);
                    triggerRef.current?.focus();
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
