export default function OnboardingLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-full flex-col bg-[#F7F6F3] dark:bg-[#1C1C1A]">
      {children}
    </div>
  );
}
