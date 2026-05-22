import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { ONBOARDING_DONE_COOKIE_NAME } from "@/lib/onboarding/onboarding-done-cookie";
import { createClerkClient } from "@/lib/supabase/server";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function POST(request: Request) {
  const { userId, getToken } = await auth();
  if (userId === null || userId.length === 0) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!isRecord(raw) || typeof raw.storeId !== "string" || raw.storeId.length === 0) {
    return NextResponse.json({ error: "storeId is required" }, { status: 400 });
  }

  const token = (await getToken({ template: "supabase" })) ?? "";
  if (token.length === 0) {
    return NextResponse.json({ error: "Missing Supabase JWT" }, { status: 401 });
  }

  const supabase = await createClerkClient(async () => token);
  const { data, error } = await supabase
    .from("stores")
    .select("id")
    .eq("id", raw.storeId)
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (error !== null) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (data === null) {
    return NextResponse.json({ error: "Store not found" }, { status: 403 });
  }

  const res = NextResponse.json({ ok: true as const });
  res.cookies.set(ONBOARDING_DONE_COOKIE_NAME, "true", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 400,
  });
  return res;
}
