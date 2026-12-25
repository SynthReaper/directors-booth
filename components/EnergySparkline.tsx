'use client';

interface EnergySparklineProps {
  original: number[];
  take: number[] | undefined;
}

function toPoints(values: number[], width: number, height: number): Array<[number, number]> {
  if (!values.length) return [];
  const step = values.length > 1 ? width / (values.length - 1) : width;
  return values.map((v, i) => {
    const clamped = Math.max(0, Math.min(1, v));
    const x = i * step;
    const y = height - clamped * (height - 6) - 3;
    return [x, y];
  });
}

function polylineString(pts: Array<[number, number]>): string {
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

export function EnergySparkline({ original, take }: EnergySparklineProps) {
  const width = 320;
  const height = 40;
  const origPts = toPoints(original, width, height);
  const takePts = take?.length ? toPoints(take, width, height) : [];

  return (
    <div className="rounded-sm border border-[#222226] bg-[#0B0B0D] px-2.5 py-2">
      <div className="mb-1 flex items-center justify-between timecode text-[9px] uppercase tracking-wider text-zinc-500">
        <span>Volume Shape</span>
        <div className="flex items-center gap-2.5">
          <span className="text-zinc-400">— — English</span>
          <span className="text-amber-400">—— Active</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-10 w-full" aria-hidden="true">
        <line x1={0} y1={height / 2} x2={width} y2={height / 2} stroke="#1D1D22" strokeWidth={1} />
        {origPts.length > 0 && (
          <polyline
            fill="none"
            stroke="#71717A"
            strokeWidth={1.2}
            strokeDasharray="3 2"
            points={polylineString(origPts)}
          />
        )}
        {takePts.length > 0 && (
          <polyline
            fill="none"
            stroke="#F59E0B"
            strokeWidth={1.6}
            strokeLinejoin="round"
            points={polylineString(takePts)}
          />
        )}
      </svg>
    </div>
  );
}
