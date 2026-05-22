import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { PageTransition } from "@/components/layout/page-transition";
import { Sidebar } from "@/components/layout/sidebar";
import { ONBOARDING_DONE_COOKIE_NAME } from "@/lib/onboarding/onboarding-done-cookie";
import { loadStoreAndProductCount } from "@/lib/onboarding/load-store-and-product-count";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const loaded = await loadStoreAndProductCount();
  const jar = await cookies();
  const onboardingDone = jar.get(ONBOARDING_DONE_COOKIE_NAME)?.value === "true";

  if (loaded.ok && loaded.productsCount === 0 && !onboardingDone) {
    redirect("/onboarding");
  }

  return (
    <div className="flex h-screen min-h-0 overflow-hidden">
      <Sidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-background dark:bg-[#1C1C1A]">
        <PageTransition>{children}</PageTransition>
      </div>
    </div>
  );
}
