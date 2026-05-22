import type { DashboardErrorReason } from "@/lib/dashboard/server-data";

export function DashboardHomeError(props: {
  reason: DashboardErrorReason;
  message?: string;
}) {
  let title = "Something went wrong";
  let body =
    "We couldn’t load your dashboard. Try reloading the page, or check your Clerk Supabase JWT template and environment keys.";

  if (props.reason === "missing_clerk_jwt_template") {
    title = "Supabase JWT not configured";
    body =
      "Add a Clerk JWT template named \"supabase\" so your session can reach the database securely. Clerk → JWT Templates → Supabase.";
  }

  if (props.reason === "unauthenticated") {
    title = "Sign in required";
    body = "You need to be signed in to view this dashboard.";
  }

  if (props.reason === "supabase_config") {
    title = "Supabase configuration";
    body =
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local, then restart the dev server.";
  }

  return (
    <div className="flex-1 px-10 py-10">
      <div className="max-w-lg rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] p-8 shadow-card">
        <h2 className="text-[20px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915]">
          {title}
        </h2>
        <p className="mt-3 text-[14px] font-normal leading-[1.5] text-[#6B6960]">{body}</p>
        {props.message !== undefined && props.message.length > 0 && props.reason !== "missing_clerk_jwt_template" ? (
          <pre className="mt-4 max-h-32 overflow-auto rounded-[8px] border border-[#E5E3DC] bg-[#F7F6F3] p-3 text-[12px] leading-[1.5] text-[#6B6960]">
            {props.message}
          </pre>
        ) : null}
      </div>
    </div>
  );
}
