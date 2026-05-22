import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Onboarding must stay public so clerkMiddleware does not short-circuit with a
// protect rewrite (HTTP 404) before the App Router page runs. Auth and store
// access are enforced in app/onboarding/page.tsx via loadStoreAndProductCount.
const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/onboarding(.*)",
]);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files (match Clerk + Next 16 proxy docs)
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
