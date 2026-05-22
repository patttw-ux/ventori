"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Download,
  Package,
  Palette,
  Store,
  Truck,
  User,
} from "lucide-react";

import { cn } from "@/lib/utils";

const items = [
  { href: "/settings/store", label: "Store", Icon: Store },
  { href: "/settings/inventory", label: "Inventory", Icon: Package },
  { href: "/settings/vendors", label: "Vendors", Icon: Truck },
  { href: "/settings/notifications", label: "Notifications", Icon: Bell },
  { href: "/settings/appearance", label: "Appearance", Icon: Palette },
  { href: "/settings/data", label: "Data & Exports", Icon: Download },
  { href: "/settings/account", label: "Account", Icon: User },
] as const;

export function SettingsSubNav() {
  const pathname = usePathname();

  return (
    <nav
      className="flex w-[180px] shrink-0 flex-col border-r border-[#E5E3DC] bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#1A1A18]"
      aria-label="Settings sections"
    >
      <div className="sticky top-0 flex flex-col py-8">
        <p
          className="mb-2 px-3 text-[10px] uppercase tracking-[0.08em] text-[#9E9B92]"
        >
          SETTINGS
        </p>
        <div className="flex flex-col gap-0.5">
          {items.map(({ href, label, Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 text-[13px] transition-colors duration-150 ease-out",
                  active
                    ? "border-l-2 border-[#2D5A3D] bg-white font-medium text-[#1A1915] dark:bg-[#262624] dark:text-[#F1EFE8]"
                    : "border-l-2 border-transparent bg-transparent text-[#6B6960] hover:bg-[#F1EFE8] dark:text-[#9E9B92] dark:hover:bg-[#262624]",
                )}
              >
                <Icon className="size-4 shrink-0 opacity-90" aria-hidden />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
