"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";

export function SettingsSectionSaveToast(props: { show: boolean }) {
  if (!props.show) return null;
  return (
    <motion.span
      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#2D5A3D]"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: 2, times: [0, 0.08, 0.5, 1], ease: "easeInOut" }}
    >
      <Check className="size-4 shrink-0" strokeWidth={2.5} aria-hidden />
      Changes saved
    </motion.span>
  );
}
