/** Logo Claude Sharing: tanda centang di lingkaran oranye datar, dan nama produk. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string; uid?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="16" fill="rgb(var(--primary))" />
      <path d="M10 16.5l4 4 8-9" fill="none" stroke="rgb(var(--background))" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ size = 28, sub }: { size?: number; sub?: string; uid?: string }) {
  return (
    <span className="flex items-center gap-3">
      <LogoMark size={size} className="shrink-0" />
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold text-foreground">Claude Sharing</span>
        {sub && <span className="block text-xs text-faint">{sub}</span>}
      </span>
    </span>
  );
}
