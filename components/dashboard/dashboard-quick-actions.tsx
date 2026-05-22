"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const MotionLink = motion.create(Link);

const baseCardClass = cn(
  "group relative flex gap-5 overflow-hidden rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] p-6 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none",
  "transition-all duration-200 ease-out",
  "before:pointer-events-none before:absolute before:inset-0 before:z-0 before:content-['']",
  "before:translate-x-[-100%] before:transition-transform before:duration-[600ms] before:ease-in-out",
  "before:bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.55)_50%,transparent_65%)]",
  "hover:-translate-y-0.5 hover:border-[#2D5A3D]/40 hover:bg-[#F7FAF8] dark:hover:bg-[#2A2A28]",
  "hover:before:translate-x-[100%]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f6f3] dark:focus-visible:ring-offset-[#1c1c1a]",
);

const NAV_DELAY_MS = 150;

export function DashboardQuickActions() {
  const router = useRouter();
  const navigateTimeoutRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [delaysDone, setDelaysDone] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setVisible(true));
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => setDelaysDone(true), 700);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(
    () => () => {
      if (navigateTimeoutRef.current !== null) {
        window.clearTimeout(navigateTimeoutRef.current);
      }
    },
    [],
  );

  function handleNavigateClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ): void {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    e.preventDefault();
    if (navigateTimeoutRef.current !== null) {
      window.clearTimeout(navigateTimeoutRef.current);
    }
    navigateTimeoutRef.current = window.setTimeout(() => {
      navigateTimeoutRef.current = null;
      router.push(href);
    }, NAV_DELAY_MS);
  }

  const cards: { href: string; title: string; desc: string; Icon: typeof Upload }[] =
    [
      {
        href: "/inventory",
        title: "Upload sales report",
        desc: "Import your latest QuickBooks export",
        Icon: Upload,
      },
      {
        href: "/orders",
        title: "View purchase orders",
        desc: "Review and approve recommendations",
        Icon: ClipboardList,
      },
    ];

  return (
    <section className="space-y-4">
      <h2 className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">
        Quick actions
      </h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
        {cards.map(({ href, title, desc, Icon }, index) => {
          const delayMs = 120 + index * 75;
          return (
            <MotionLink
              key={href}
              href={href}
              onClick={(e) => handleNavigateClick(e, href)}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.15 }}
              style={{
                transitionDelay:
                  delaysDone || !visible ? "0ms" : `${delayMs}ms`,
              }}
              className={cn(
                baseCardClass,
                "transition-[opacity,transform,background-color,border-color,box-shadow] duration-200 ease-out",
                visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
              )}
            >
              <span className="relative z-[1] flex size-11 shrink-0 items-center justify-center rounded-[8px] bg-[#EBF2ED] text-[#2D5A3D] dark:bg-[#1A3028] dark:text-[#6EBF9A]">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="relative z-[1] min-w-0 space-y-1">
                <span className="block text-[16px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]">
                  {title}
                </span>
                <span className="block text-[13px] font-normal leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
                  {desc}
                </span>
              </span>
            </MotionLink>
          );
        })}
      </div>
    </section>
  );
}
