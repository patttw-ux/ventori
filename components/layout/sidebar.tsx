"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton, useUser } from "@clerk/nextjs";
import { Popover } from "@base-ui/react/popover";
import {
  BarChart2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Package,
  Settings,
} from "lucide-react";
import { useLayoutEffect, useState } from "react";

import { LogoFull, LogoMark } from "@/components/layout/logo-mark";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/analytics", label: "Analytics", Icon: BarChart2 },
  { href: "/inventory", label: "Inventory", Icon: Package },
  { href: "/orders", label: "Purchase Orders", Icon: ClipboardList },
  { href: "/settings/store", label: "Settings", Icon: Settings },
] as const;

const SIDEBAR_DEFAULT_KEY = "ventori_sidebar_collapsed_default";
const LEGACY_SIDEBAR_KEY = "ventori.sidebarCollapsed";

function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/" || pathname === "";
  }
  if (href === "/settings/store") {
    return pathname === "/settings" || pathname.startsWith("/settings/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

type ClerkUser = NonNullable<ReturnType<typeof useUser>["user"]>;

function getInitials(user: ClerkUser | null | undefined): string {
  if (!user) return "?";
  const first = user.firstName?.trim();
  const last = user.lastName?.trim();
  if (first && last) return `${first[0]}${last[0]}`.toUpperCase();
  if (first) return first.slice(0, 2).toUpperCase();
  const un = user.username?.trim();
  if (un && un.length >= 2) return un.slice(0, 2).toUpperCase();
  if (un) return un.slice(0, 1).toUpperCase();
  const primary = user.primaryEmailAddress?.emailAddress;
  if (primary && primary.length >= 2) return primary.slice(0, 2).toUpperCase();
  if (primary) return primary.slice(0, 1).toUpperCase();
  return "?";
}

function displayName(user: ClerkUser | null | undefined): string {
  if (!user) return "Account";
  const first = user.firstName?.trim();
  const last = user.lastName?.trim();
  if (first && last) return `${first} ${last}`;
  if (first) return first;
  if (user.username?.trim()) return user.username.trim();
  if (user.primaryEmailAddress?.emailAddress)
    return user.primaryEmailAddress.emailAddress;
  const email = user.emailAddresses[0]?.emailAddress;
  if (email) return email;
  return "Account";
}

export function Sidebar() {
  const pathname = usePathname();
  const { user, isLoaded } = useUser();
  const [collapsed, setCollapsed] = useState(false);

  useLayoutEffect(() => {
    try {
      const modern = window.localStorage.getItem(SIDEBAR_DEFAULT_KEY);
      const legacy =
        modern === null || modern === ""
          ? window.localStorage.getItem(LEGACY_SIDEBAR_KEY)
          : null;
      const collapsedValue = modern === "true" || legacy === "true";
      queueMicrotask(() => {
        if (collapsedValue) setCollapsed(true);
      });
    } catch {
      /* ignore */
    }
  }, []);

  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses[0]?.emailAddress ??
    "";

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      try {
        window.localStorage.setItem(SIDEBAR_DEFAULT_KEY, String(next));
        window.localStorage.setItem(LEGACY_SIDEBAR_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const imageUrl = user?.imageUrl;

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col justify-between border-r border-[#E5E3DC] bg-[#F1EFE8] transition-all duration-200 ease-in-out dark:border-[#333331] dark:bg-[#1A1A18]",
        collapsed ? "w-[52px]" : "w-[220px]",
      )}
      aria-label="Main navigation"
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div
          className={cn(
            "flex shrink-0 items-center pt-8",
            collapsed
              ? "flex-col justify-center gap-3 px-2 pb-4"
              : "mb-10 justify-between gap-2 px-4 pb-0",
          )}
        >
          {collapsed ? (
            <Link
              href="/"
              className="flex shrink-0 rounded-md outline-none ring-[#2D5A3D]/40 focus-visible:ring-2 focus-visible:ring-offset-0"
              aria-label="Ventori dashboard"
            >
              <LogoMark />
            </Link>
          ) : (
            <Link
              href="/"
              className="flex min-w-0 flex-1 items-center rounded-md px-3 outline-none ring-[#2D5A3D]/40 focus-visible:ring-2 focus-visible:ring-offset-0"
              aria-label="Ventori dashboard"
            >
              <LogoFull />
            </Link>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-md text-[#6B6960] outline-none ring-[#2D5A3D]/40 transition-colors hover:bg-[#E8E6DF] focus-visible:ring-2 focus-visible:ring-offset-0 dark:text-[#9E9B92] dark:hover:bg-[#2A2A28]",
              collapsed && "mx-auto",
            )}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="size-4" aria-hidden />
            ) : (
              <ChevronLeft className="size-4" aria-hidden />
            )}
          </button>
        </div>

        <nav className="flex flex-col gap-0.5 px-2 pb-8" aria-label="Primary">
          {nav.map(({ href, label, Icon }) => {
            const active = isActiveRoute(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-label={label}
                className={cn(
                  "relative flex h-9 items-center gap-3 cursor-pointer border-l-2 text-[12px] leading-[1.5] outline-none ring-[#2D5A3D]/40 transition-colors duration-200 ease-in-out focus-visible:ring-2 focus-visible:ring-offset-0",
                  collapsed ? "mx-1 justify-center" : "py-0 pl-[10px] pr-3",
                  active
                    ? "border-[#2D5A3D] bg-white font-medium text-[#1A1915] dark:border-[#2D5A3D] dark:bg-[#262624] dark:text-[#F1EFE8]"
                    : cn(
                        "border-transparent bg-transparent font-normal text-[#6B6960] dark:text-[#9E9B92]",
                        "hover:bg-[#E8E6DF] hover:text-[#2C2C2A] hover:border-[#C8DDD0] dark:hover:bg-[#2A2A28] dark:hover:text-[#F1EFE8]",
                      ),
                )}
              >
                <Icon
                  className="pointer-events-none relative z-[1] size-[18px] shrink-0 opacity-90"
                  aria-hidden
                />
                {!collapsed && (
                  <span className="pointer-events-none relative z-[1] truncate">
                    {label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div
        className={cn(
          "border-t border-[#E5E3DC] p-4 dark:border-[#333331]",
          collapsed ? "flex justify-center" : "flex justify-start",
        )}
      >
        <Popover.Root>
          <Popover.Trigger
            className={cn(
              "relative size-8 shrink-0 overflow-hidden rounded-full border border-[#E5E3DC] bg-[#FFFFFF] text-[10px] font-medium text-[#2D5A3D] outline-none ring-[#2D5A3D]/40 transition-shadow focus-visible:ring-2 focus-visible:ring-offset-0 dark:border-[#333331] dark:bg-[#262624] dark:text-[#6EBF9A]",
              !isLoaded && "bg-[#E8E6DF] dark:bg-[#333331]",
            )}
            aria-haspopup="dialog"
          >
            {isLoaded && imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Clerk-hosted avatar URL; small fixed size
              <img
                src={imageUrl}
                alt={displayName(user)}
                width={32}
                height={32}
                className="size-full object-cover"
              />
            ) : isLoaded ? (
              <span className="flex size-full items-center justify-center bg-[#EBF2ED] dark:bg-[#1A3028] dark:text-[#6EBF9A]">
                {getInitials(user)}
              </span>
            ) : (
              <span className="block size-full bg-[#E8E6DF] dark:bg-[#333331]" aria-hidden />
            )}
          </Popover.Trigger>

          <Popover.Portal>
            <Popover.Positioner side="top" align="start" sideOffset={8}>
              <Popover.Popup className="z-50 min-w-[200px] rounded-[10px] border border-[#E5E3DC] bg-[#FFFFFF] p-3 shadow-lg outline-none dark:border-[#333331] dark:bg-[#262624]">
                <Popover.Title className="sr-only">Account menu</Popover.Title>
                <p className="text-[11px] leading-[1.4] text-[#9E9B92]">
                  {isLoaded ? (
                    email.length > 0 ? (
                      email
                    ) : (
                      "Signed in"
                    )
                  ) : (
                    "…"
                  )}
                </p>
                <div className="mt-3">
                  <SignOutButton signOutOptions={{ redirectUrl: "/sign-in" }}>
                    <button
                      type="button"
                      className="w-full rounded-md border border-[#E5E3DC] bg-[#FFFFFF] px-3 py-2 text-left text-[12px] font-medium text-[#1A1915] transition-colors hover:bg-[#F7F6F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40 focus-visible:ring-offset-0 dark:border-[#333331] dark:bg-[#262624] dark:text-[#F1EFE8] dark:hover:bg-[#2A2A28]"
                    >
                      Sign out
                    </button>
                  </SignOutButton>
                </div>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </aside>
  );
}
