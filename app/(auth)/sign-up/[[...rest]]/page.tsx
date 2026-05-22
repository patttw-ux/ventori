import { SignUp } from "@clerk/nextjs";
import Link from "next/link";

const clerkAppearance = {
  variables: {
    colorPrimary: "#2D5A3D",
    colorText: "#2C2C2A",
    colorTextSecondary: "#888780",
    colorBackground: "#FAFAF8",
    borderRadius: "8px",
  },
};

export default function SignUpPage() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-10 px-6 py-12">
      <div className="w-full max-w-md space-y-3 text-center">
        <div className="text-sm font-medium text-[#888780]">Ventori</div>
        <h1 className="text-xl font-medium text-[#2C2C2A] md:text-2xl">
          Begin with your team and storefront
        </h1>
        <p className="text-[15px] font-normal leading-relaxed text-[#888780]">
          Connect your Clerk account—you will link Supabase and catalog data once
          you are inside Ventori’s dashboard review flow.
        </p>
        <p className="text-sm font-normal text-[#888780]">
          Already onboard?{" "}
          <Link
            href="/sign-in"
            className="font-medium text-[#2D5A3D] underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
      <SignUp
        appearance={clerkAppearance}
        path="/sign-up"
        routing="path"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/"
      />
    </div>
  );
}
