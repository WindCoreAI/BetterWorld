/**
 * The BetterWorld mark (public/logo.svg): a curve for people meeting an angle
 * for AI, with an arrow pointing up between them. Drawn inline so it follows
 * the page's colours in both light and dark.
 */
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
      <path
        d="M24 4C14 4 8 12 8 20C8 28 14 36 24 44"
        stroke="var(--terracotta)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M24 4L40 20L24 36L40 44"
        stroke="var(--sage)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 28L24 20L28 28"
        stroke="var(--terracotta)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="24" r="2" fill="var(--terracotta)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      {/* 19px bold counts as large text, where the brand terracotta's 3.4:1 on cream is enough. At 18px it was not. */}
      <span className="text-[1.1875rem] font-bold leading-7 tracking-tight">
        <span className="text-charcoal">Better</span>
        <span className="text-terracotta">World</span>
      </span>
    </span>
  );
}
