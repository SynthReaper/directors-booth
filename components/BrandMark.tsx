/**
 * Bespoke geometric SVG brand logo & data-driven mini waveform for Director's Booth.
 * UI icons come exclusively from @phosphor-icons/react.
 */

export function BoothLogo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="1" y="1" width="38" height="38" rx="9" fill="#121216" stroke="#2D2D36" strokeWidth="1.2" />
      <path d="M8 13V9H12" stroke="#F59E0B" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M28 9H32V13" stroke="#F59E0B" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M8 27V31H12" stroke="#52525B" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M28 31H32V27" stroke="#52525B" strokeWidth="1.5" strokeLinecap="square" />
      <rect x="11.5" y="18" width="2.2" height="4" rx="1.1" fill="#71717A" />
      <rect x="15.7" y="14" width="2.2" height="12" rx="1.1" fill="#2DD4BF" />
      <rect x="19.9" y="11" width="2.2" height="18" rx="1.1" fill="#F59E0B" />
      <rect x="24.1" y="15" width="2.2" height="10" rx="1.1" fill="#FB7185" />
      <rect x="28.3" y="18.2" width="2.2" height="3.6" rx="1.1" fill="#71717A" />
    </svg>
  );
}

export function MiniWave({ bars, active }: { bars: number[]; active: boolean }) {
  const normalized =
    bars.length >= 12
      ? bars.slice(0, 12)
      : [0.25, 0.55, 0.85, 0.6, 0.3, 0.7, 0.9, 0.5, 0.35, 0.65, 0.45, 0.2];
  return (
    <svg viewBox="0 0 48 18" className="h-[18px] w-12 shrink-0" aria-hidden="true">
      {normalized.map((v, i) => {
        const h = Math.max(2.5, Math.min(16, v * 16));
        const y = (18 - h) / 2;
        return (
          <rect
            key={i}
            x={i * 4 + 0.5}
            y={y}
            width={2.2}
            height={h}
            rx={1.1}
            fill={active ? '#F59E0B' : '#52525B'}
            opacity={active ? 0.95 : 0.72}
          />
        );
      })}
    </svg>
  );
}

export function FilmGateReticles() {
  return (
    <div className="pointer-events-none absolute inset-3 z-10" aria-hidden="true">
      <span className="absolute left-0 top-0 h-3.5 w-3.5 border-l border-t border-white/25" />
      <span className="absolute right-0 top-0 h-3.5 w-3.5 border-r border-t border-white/25" />
      <span className="absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l border-white/25" />
      <span className="absolute bottom-0 right-0 h-3.5 w-3.5 border-b border-r border-white/25" />
    </div>
  );
}
