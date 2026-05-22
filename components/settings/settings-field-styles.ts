import { cn } from "@/lib/utils";

export const settingsInputClass =
  "h-9 w-full min-w-0 rounded-[8px] border border-[#E5E3DC] bg-white px-3 text-[13px] text-[#1A1915] outline-none focus-visible:border-[#2D5A3D] focus-visible:ring-0 dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]";

export const settingsCardClass =
  "rounded-[12px] border border-[#E5E3DC] bg-white p-6 shadow-card dark:border-[#333331] dark:bg-[#262624]";

export function settingsInputClassWithState(error: boolean): string {
  return cn(
    settingsInputClass,
    error ? "border-[#B7504A] dark:border-red-500/60" : undefined,
  );
}
