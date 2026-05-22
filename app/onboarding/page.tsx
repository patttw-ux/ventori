import Link from "next/link";
import { redirect } from "next/navigation";

import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { loadStoreAndProductCount } from "@/lib/onboarding/load-store-and-product-count";
import type { LoadStoreAndProductCountFailure } from "@/lib/onboarding/load-store-and-product-count";

function onboardingErrorCopy(error: LoadStoreAndProductCountFailure): { title: string; body: string } {
  switch (error.kind) {
    case "unauthenticated":
      return {
        title: "Sign in required",
        body: "Sign in to continue onboarding.",
      };
    case "missing_jwt":
      return {
        title: "Supabase JWT not configured",
        body:
          "Add a Clerk JWT template named \"supabase\" so your session can reach the database. Clerk → JWT Templates → Supabase.",
      };
    case "supabase_init":
      return {
        title: "Could not connect",
        body: error.message,
      };
    case "query_failed":
      return {
        title: "Database error",
        body: error.message,
      };
    case "no_store":
      return {
        title: "No store found",
        body: "We could not find a store for this account. Try completing sign-up again or contact support.",
      };
  }
}

export default async function OnboardingPage() {
  const result = await loadStoreAndProductCount();

  if (!result.ok) {
    const { title, body } = onboardingErrorCopy(result.error);
    return (
      <div className="flex flex-1 flex-col px-6 py-12 md:px-10">
        <div className="mx-auto w-full max-w-lg rounded-[12px] border border-[#E5E3DC] bg-white p-8 shadow-card dark:border-[#333331] dark:bg-[#262624]">
          <h1 className="text-[20px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]">
            {title}
          </h1>
          <p className="mt-3 text-[14px] font-normal leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">{body}</p>
          <Link
            href="/"
            className="mt-6 inline-block text-[14px] font-medium text-[#2D5A3D] underline-offset-4 hover:underline"
          >
            Back to home
          </Link>
        </div>
      </div>
    );
  }

  if (result.productsCount > 0) {
    redirect("/");
  }

  return (
    <OnboardingWizard
      storeId={result.store.id}
      initialName={result.store.name}
      initialIndustry={result.store.industry}
    />
  );
}
