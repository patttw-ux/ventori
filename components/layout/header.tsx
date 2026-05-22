function formatHeaderDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function Header({ title }: { title: string }) {
  const formatted = formatHeaderDate(new Date());

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-[#E5E3DC] bg-[#FFFFFF] px-10 dark:border-[#333331] dark:bg-[#1C1C1A]">
      <h1 className="text-[16px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]">
        {title}
      </h1>
      <time
        className="text-[13px] font-normal leading-[1.5] text-[#9E9B92] dark:text-[#9E9B92]"
        dateTime={new Date().toISOString().slice(0, 10)}
        suppressHydrationWarning
      >
        {formatted}
      </time>
    </header>
  );
}
