import { SignIn } from "@clerk/nextjs";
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

export default function SignInPage() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-10 px-6 py-12">
      <div className="w-full max-w-md space-y-3 text-center">
        <div className="text-sm font-medium text-[#888780]">Ventori</div>
        <h1 className="text-xl font-medium text-[#2C2C2A] md:text-2xl">
          Sign in to your store workspace
        </h1>
        <p className="text-[15px] font-normal leading-relaxed text-[#888780]">
          Review counts, uploads, and purchase orders—Ventori summarizes what matters
          so you spend less time in spreadsheets.
        </p>
        <p className="text-sm font-normal text-[#888780]">
          New here?{" "}
          <Link
            href="/sign-up"
            className="font-medium text-[#2D5A3D] underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
      <SignIn
        appearance={clerkAppearance}
        path="/sign-in"
        routing="path"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/"
      />
    </div>
  );
}
