import { auth } from "@clerk/nextjs/server";

import { createClerkClient } from "@/lib/supabase/server";

export async function DELETE(): Promise<Response> {
  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const fetchSupabaseJwt = async (): Promise<string | null> =>
    (await getToken({ template: "supabase" })) ?? null;

  let supabase: Awaited<ReturnType<typeof createClerkClient>>;
  try {
    supabase = await createClerkClient(fetchSupabaseJwt);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    return Response.json({ error: message }, { status: 500 });
  }

  const { data: storeRow, error: storeErr } = await supabase
    .from("stores")
    .select("id")
    .eq("clerk_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (storeErr !== null) {
    return Response.json({ error: storeErr.message }, { status: 500 });
  }
  if (storeRow === null || typeof storeRow.id !== "string") {
    return Response.json({ error: "No store found for this account." }, { status: 404 });
  }

  const { data: deletedRows, error: delErr } = await supabase
    .from("purchase_orders")
    .delete()
    .eq("store_id", storeRow.id)
    .select("id");

  if (delErr !== null) {
    return Response.json({ error: delErr.message }, { status: 500 });
  }

  const count = Array.isArray(deletedRows) ? deletedRows.length : 0;
  return Response.json({ cleared: true as const, count });
}
