"use client";

import { cn } from "@/lib/utils";

export function ToggleSwitch(props: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
  id?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      id={props.id}
      aria-checked={props.checked}
      aria-labelledby={props["aria-labelledby"]}
      disabled={props.disabled}
      onClick={() => props.onCheckedChange(!props.checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ease-out",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40 focus-visible:ring-offset-0",
        props.checked
          ? "bg-[#2D5A3D]"
          : "bg-[#E5E3DC] dark:bg-[#444441]",
      )}
    >
      <span
        className={cn(
          "pointer-events-none absolute top-1/2 block size-5 rounded-full bg-white shadow-sm transition-[transform] duration-200 ease-out dark:bg-[#F1EFE8]",
          props.checked ? "translate-x-[20px] -translate-y-1/2" : "translate-x-[2px] -translate-y-1/2",
        )}
        aria-hidden
      />
    </button>
  );
}
