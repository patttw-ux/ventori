import { auth } from "@clerk/nextjs/server";

import { SettingsLoadIssue } from "@/components/settings/settings-load-issue";
import { SettingsInventorySection } from "@/components/settings/sections/settings-inventory-section";
import { loadStoreForUser } from "@/lib/settings/load-store-for-user";
import { createClerkClient } from "@/lib/supabase/server";

export default async function SettingsInventoryPage() {
  const result = await loadStoreForUser();
  if (!result.ok) {
    return <SettingsLoadIssue error={result.error} />;
  }

  const { getToken } = await auth();
  const token = (await getToken({ template: "supabase" })) ?? "";
  let purchaseOrderCount = 0;

  if (token.length > 0) {
    try {
      const fetchSupabaseJwt = async (): Promise<string | null> => token;
      const sb = await createClerkClient(fetchSupabaseJwt);
      const poRes = await sb
        .from("purchase_orders")
        .select("id", { count: "exact", head: true })
        .eq("store_id", result.store.id);
      if (typeof poRes.count === "number") purchaseOrderCount = poRes.count;
    } catch {
      purchaseOrderCount = 0;
    }
  }

  return (
    <SettingsInventorySection
      initialStore={result.store}
      purchaseOrderCount={purchaseOrderCount}
    />
  );
}
