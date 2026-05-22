import type { ReactNode } from "react";

import { Lock } from "lucide-react";

export function LockedAnalyticsSection(props: {
  title: string;
  description: string;
  badgeLabel: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="text-[15px] font-medium leading-[1.3] text-[#1A1915] dark:text-[#F1EFE8]">
        {props.title}
      </h3>
      <p className="max-w-2xl text-[14px] leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
        {props.description}
      </p>
      <div className="overflow-hidden rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
        <div className="relative min-h-[148px]">
          <div className="relative px-6 py-5">
            <div className="pointer-events-none select-none opacity-[0.82]">
              {props.children}
            </div>
            <div
              className="pointer-events-none absolute inset-0 z-[1] bg-[rgba(253,252,249,0.42)] backdrop-blur-[4px] dark:bg-[rgba(28,28,26,0.55)]"
              aria-hidden
            />
            <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center">
              <Lock
                className="size-5 text-[#9E9B92]"
                strokeWidth={1.75}
                aria-hidden
              />
            </div>
            <span className="absolute top-3 right-3 z-[3] rounded-full bg-[#F1EFE8] px-2.5 py-0.5 text-[11px] leading-none font-medium text-[#6B6960] dark:bg-[#2A2A28] dark:text-[#9E9B92]">
              {props.badgeLabel}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
