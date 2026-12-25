'use client';

import type { Line } from '@/lib/types';

interface LineStripProps {
  lines: Line[];
  duration: number;
  selectedLineId: string;
  currentTime: number;
  rythmoOpen: boolean;
  onSelectLine: (line: Line) => void;
  onSeek: (time: number) => void;
}

const BILABIAL_RE = /[पफबभम]/;

/**
 * Bottom-docked flat DAW/ADR timeline:
 *   - Shared timecode ruler (click anywhere to seek)
 *   - Separate Sintel (teal) and Shaman (coral) lanes
 *   - Optional slim Hindi Rythmo Band synced to the same playhead
 */
export function LineStrip({
  lines,
  duration,
  selectedLineId,
  currentTime,
  rythmoOpen,
  onSelectLine,
  onSeek,
}: LineStripProps) {
  const playheadPct = Math.min(100, Math.max(0, (currentTime / duration) * 100));
  const ticks = [0, 5, 10, 15, 20, 25];
  const lanes: Array<{ id: 'sintel' | 'shaman'; label: string; color: string }> = [
    { id: 'sintel', label: 'Sintel', color: 'bg-teal-400' },
    { id: 'shaman', label: 'Shaman', color: 'bg-rose-400' },
  ];

  const pxPerSec = 108;
  const trackWidth = Math.max(duration * pxPerSec, 1200);
  const offsetX = currentTime * pxPerSec;

  const handleRulerSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeek(Number((ratio * duration).toFixed(2)));
  };

  return (
    <section
      className="shrink-0 border-t border-[#222226] bg-[#0F0F12]"
      aria-label="Multi-track ADR timeline"
    >
      {/* Shared Timecode Ruler */}
      <div className="flex h-6 border-b border-[#1D1D22] bg-[#131316]">
        <div className="flex w-20 shrink-0 items-center border-r border-[#222226] px-2.5 timecode text-[10px] text-zinc-500">
          TIME
        </div>
        <div
          onClick={handleRulerSeek}
          role="slider"
          tabIndex={0}
          aria-label="Timeline playhead"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Number(currentTime.toFixed(1))}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') onSeek(Math.min(duration, currentTime + 1));
            if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 1));
          }}
          className="relative flex-1 cursor-pointer select-none"
        >
          {ticks.map((t) => (
            <span
              key={t}
              style={{ left: `${(t / duration) * 100}%` }}
              className="timecode absolute top-1 border-l border-[#2B2B32] pl-1 text-[9px] leading-none text-zinc-500"
            >
              00:{String(t).padStart(2, '0')}
            </span>
          ))}
          <div
            className="pointer-events-none absolute bottom-0 top-0 w-px bg-amber-500"
            style={{ left: `${playheadPct}%` }}
          />
        </div>
      </div>

      {/* Track Lanes */}
      {lanes.map((lane) => (
        <div key={lane.id} className="flex h-9 border-b border-[#1A1A1F]">
          <div className="flex w-20 shrink-0 items-center gap-1.5 border-r border-[#222226] bg-[#111113] px-2.5 text-[11px] text-zinc-300">
            <span className={`h-1.5 w-1.5 rounded-full ${lane.color}`} />
            {lane.label}
          </div>
          <div className="relative flex-1 bg-[#0B0B0D]">
            {lines
              .filter((line) => line.speaker === lane.id)
              .map((line) => {
                const leftPct = (line.start / duration) * 100;
                const widthPct = Math.max(4.5, ((line.end - line.start) / duration) * 100);
                const selected = line.id === selectedLineId;
                const isSintel = lane.id === 'sintel';

                return (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => onSelectLine(line)}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={`absolute top-1 bottom-1 flex items-center justify-between overflow-hidden rounded-[2px] border px-2 text-left transition-colors ${
                      selected
                        ? 'z-10 border-amber-500 bg-amber-500/20 text-zinc-50'
                        : isSintel
                          ? 'border-teal-500/40 bg-teal-500/15 text-zinc-200 hover:bg-teal-500/25'
                          : 'border-rose-500/40 bg-rose-500/15 text-zinc-200 hover:bg-rose-500/25'
                    }`}
                  >
                    <span className="timecode text-[10px] font-medium">#{line.cueNumber}</span>
                    <span className="timecode hidden text-[9px] text-zinc-400 sm:inline">
                      {(line.end - line.start).toFixed(1)}s
                    </span>
                  </button>
                );
              })}

            <div
              className="pointer-events-none absolute top-0 bottom-0 z-20 w-px bg-amber-500"
              style={{ left: `${playheadPct}%` }}
            />
          </div>
        </div>
      ))}

      {/* Optional Integrated Slim Rythmo Strip */}
      {rythmoOpen && (
        <div className="flex h-8 bg-[#0B0B0D]">
          <div className="flex w-20 shrink-0 items-center border-r border-[#222226] bg-[#111113] px-2.5 timecode text-[10px] text-zinc-500">
            RYTHMO
          </div>
          <div className="relative flex-1 overflow-hidden">
            <div
              className="pointer-events-none absolute inset-y-0 left-[22%] z-20 w-px bg-amber-500"
              aria-hidden="true"
            />
            <div
              className="absolute inset-y-0 left-[22%] flex items-center will-change-transform"
              style={{
                width: `${trackWidth}px`,
                transform: `translate3d(-${offsetX.toFixed(1)}px, 0, 0)`,
              }}
            >
              {lines.map((line) => {
                const left = line.start * pxPerSec;
                const width = Math.max(120, (line.end - line.start) * pxPerSec);
                const isSintel = line.speaker === 'sintel';
                const words = line.target.split(/\s+/);
                return (
                  <div
                    key={line.id}
                    style={{ left: `${left}px`, width: `${width}px` }}
                    className={`absolute flex h-6 items-center gap-1.5 overflow-hidden border-l-2 px-2 text-[11px] whitespace-nowrap ${
                      isSintel
                        ? 'border-teal-400/80 bg-teal-500/10 text-zinc-200'
                        : 'border-rose-400/80 bg-rose-500/10 text-zinc-200'
                    }`}
                  >
                    <span className="font-devanagari flex items-center gap-1">
                      {words.map((word, idx) => (
                        <span
                          key={`${line.id}-${idx}`}
                          className={
                            BILABIAL_RE.test(word)
                              ? 'text-amber-300 underline decoration-amber-500/70 underline-offset-2'
                              : ''
                          }
                        >
                          {word}
                        </span>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
