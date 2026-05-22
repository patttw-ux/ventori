import { auth } from "@clerk/nextjs/server";

import { SettingsLoadIssue } from "@/components/settings/settings-load-issue";
import { SettingsVendorsSection } from "@/components/settings/sections/settings-vendors-section";
import { loadStoreForUser } from "@/lib/settings/load-store-for-user";
import { createClerkClient } from "@/lib/supabase/server";
import type { Vendor } from "@/lib/supabase/types";

export default async function SettingsVendorsPage() {
  const result = await loadStoreForUser();
  if (!result.ok) {
    return <SettingsLoadIssue error={result.error} />;
  }

  const { getToken } = await auth();
  const token = (await getToken({ template: "supabase" })) ?? "";
  let vendors: Vendor[] = [];

  if (token.length > 0) {
    try {
      const fetchSupabaseJwt = async (): Promise<string | null> => token;
      const sb = await createClerkClient(fetchSupabaseJwt);
      const vr = await sb
        .from("vendors")
        .select("*")
        .eq("store_id", result.store.id)
        .order("name", { ascending: true });
      if (vr.error === null && vr.data !== null) {
        vendors = vr.data as Vendor[];
      }
    } catch {
      vendors = [];
    }
  }

  const vendorsKey =
    vendors.length === 0 ? "none" : vendors.map((v) => v.id).sort().join("-");

  return <SettingsVendorsSection key={vendorsKey} initialVendors={vendors} />;
}
