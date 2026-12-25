'use client';

import type { Line } from '@/lib/types';

interface RythmoBandProps {
  lines: Line[];
  currentTime: number;
  duration: number;
}

const BILABIAL_RE = /[पफबभम]/;

/**
 * Toggleable Hindi Rythmo Band (ADR scrolling script rail).
 * Scrolls each cue past the fixed amber sync mark using cue start/end times,
 * highlighting words with bilabial closed-lip consonants (प, फ, ब, भ, म).
 */
export function RythmoBand({ lines, currentTime, duration }: RythmoBandProps) {
  const pxPerSec = 110;
  const trackWidth = Math.max(duration * pxPerSec, 1200);
  const offsetX = currentTime * pxPerSec;

  return (
    <section
      className="console-deck overflow-hidden rounded-xl px-3 py-2.5 sm:px-4"
      aria-label="Hindi rythmo band scrolling script"
    >
      <div className="mb-1.5 flex items-center justify-between text-[10px]">
        <span className="timecode uppercase tracking-[0.16em] text-studio-muted">
          Hindi Rythmo Band · ADR Sync Rail
        </span>
        <span className="inline-flex items-center gap-1.5 text-zinc-400">
          <span className="h-1.5 w-1.5 rounded-full bg-studio-amber" />
          Lip-closure consonants (प फ ब भ म) highlighted
        </span>
      </div>

      <div className="console-well relative h-12 w-full overflow-hidden rounded-lg">
        {/* Fixed center-left sync marker */}
        <div
          className="tally-amber pointer-events-none absolute inset-y-0 left-[22%] z-20 w-0.5 bg-studio-amber"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute left-[22%] top-0 z-20 -translate-x-1/2 border-x-[4px] border-t-[5px] border-x-transparent border-t-studio-amber"
          aria-hidden="true"
        />

        {/* Scrolling script strip */}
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
                className={`absolute flex h-8 items-center gap-1.5 overflow-hidden rounded border px-2 text-xs whitespace-nowrap ${
                  isSintel
                    ? 'border-studio-sintel/40 bg-studio-sintel/10 text-zinc-100'
                    : 'border-studio-shaman/40 bg-studio-shaman/10 text-zinc-100'
                }`}
              >
                <span className="timecode mr-0.5 text-[9px] font-semibold uppercase text-zinc-400">
                  {line.speaker[0]}#{line.cueNumber}
                </span>
                <span className="font-devanagari flex items-center gap-1.5 text-[13px]">
                  {words.map((word, idx) => {
                    const hasBilabial = BILABIAL_RE.test(word);
                    return (
                      <span
                        key={`${line.id}-${idx}`}
                        className={
                          hasBilabial
                            ? 'rounded bg-studio-amber/20 px-0.5 text-amber-200 underline decoration-studio-amber/70 underline-offset-2'
                            : 'text-zinc-200'
                        }
                      >
                        {word}
                      </span>
                    );
                  })}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
