export function LogoMark() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static asset from /public
    <img
      src="/ventoriBlockLogo.png"
      alt="Ventori"
      className="h-9 w-9 object-contain"
    />
  );
}

export function LogoFull() {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <LogoMark />
      <span
        className="leading-none"
        style={{
          fontSize: "19px",
          fontWeight: 500,
          letterSpacing: "-0.04em",
          WebkitFontSmoothing: "antialiased",
          color: "var(--foreground)",
        }}
      >
        Ventori
      </span>
    </div>
  );
}
