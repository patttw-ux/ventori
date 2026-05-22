"use client";

import { useEffect, useState } from "react";

function periodLabel(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/** Local time-of-day + store label; SSR shows neutral line to avoid hydration skew. */
export function DashboardGreeting({ storeLabel }: { storeLabel: string }) {
  const [phrase, setPhrase] = useState<string | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      const h = new Date().getHours();
      setPhrase(`${periodLabel(h)} — ${storeLabel}`);
    });
  }, [storeLabel]);

  return (
    <p className="text-[14px] font-normal leading-[1.5] text-[#6B6960]" suppressHydrationWarning>
      {phrase ?? `Good day — ${storeLabel}`}
    </p>
  );
}
