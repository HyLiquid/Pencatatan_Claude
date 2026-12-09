/** Logo Claude Sharing: lencana bulat oranye bergradasi dengan cincin luar dan tanda centang. */
/** `uid` harus unik per logo di satu halaman (gradien SVG di elemen tersembunyi tidak ikut tampil). */
export function LogoMark({ size = 32, className, uid = "a" }: { size?: number; className?: string; uid?: string }) {
  const g = `cs-logo-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <linearGradient id={g} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fb923c" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      {/* cincin luar terbuka di kanan atas */}
      <path d="M40.5 13.5A20 20 0 1 1 33 6.3" fill="none" stroke={`url(#${g})`} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="24" cy="24" r="14" fill={`url(#${g})`} />
      <path d="M17.5 24.5l4.5 4.5 9-10" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ size = 32, sub, uid = "full" }: { size?: number; sub?: string; uid?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark uid={uid} size={size} className="shrink-0 drop-shadow-[0_4px_12px_rgba(249,115,22,0.35)]" />
      <span className="leading-tight">
        <span className="block text-[15px] font-bold tracking-tight text-white">Claude Sharing</span>
        {sub && <span className="block text-[11px] font-medium text-white/50">{sub}</span>}
      </span>
    </span>
  );
}
