'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowsClockwise,
  Check,
  Copy,
  Eye,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from '@phosphor-icons/react';
import type { BlindVote, Line, TrackMode } from '@/lib/types';

interface StageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoUrl: string;
  mediaReady: boolean;
  audioReady: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  mode: TrackMode;
  activeLine: Line | undefined;
  blindActive: boolean;
  blindOrder: ['straight' | 'directed', 'straight' | 'directed'];
  blindRevealed: boolean;
  blindChoice: 'A' | 'B' | null;
  blindVotes: BlindVote[];
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onPrevCue: () => void;
  onNextCue: () => void;
  onBlindVote: (side: 'A' | 'B') => void;
  onNextBlind: () => void;
}

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ds = Math.floor((sec % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ds}`;
}

export function Stage({
  videoRef,
  videoUrl,
  mediaReady,
  audioReady,
  isPlaying,
  currentTime,
  duration,
  mode,
  activeLine,
  blindActive,
  blindOrder,
  blindRevealed,
  blindChoice,
  blindVotes,
  onTogglePlay,
  onSeek,
  onPrevCue,
  onNextCue,
  onBlindVote,
  onNextBlind,
}: StageProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const directedWins = blindVotes.filter((v) => v.picked === 'directed').length;

  const handleCopyVotes = async () => {
    const code = `DB1:${directedWins}/${blindVotes.length}:${blindVotes
      .map((v) => `${v.lineId.replace('cue-', '')}${v.picked[0]}`)
      .join(',')}`;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#08080A]">
      {/* Edge-to-edge Monitor Viewport */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#060608]">
        {mediaReady ? (
          <video
            ref={videoRef}
            src={videoUrl}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="relative h-full w-full">
            <img
              src="/booth-backdrop.jpg"
              alt="Cinema ADR recording booth"
              className="h-full w-full object-cover opacity-80"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />
            <div className="timecode absolute bottom-3 left-3 flex items-center gap-2 rounded bg-black/65 px-2.5 py-1 text-[10px] tracking-wider text-zinc-300 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
              <span>STANDBY · AWAITING MEDIA</span>
            </div>
          </div>
        )}

        {/* Active subtitle overlay */}
        {activeLine && (
          <div className="pointer-events-none absolute inset-x-4 bottom-3 flex flex-col items-center gap-1 text-center">
            <div className="max-w-xl rounded bg-black/80 px-3 py-1.5 backdrop-blur-sm">
              <p className="font-devanagari text-sm text-zinc-100">{activeLine.target}</p>
              <p className="text-[11px] text-zinc-400">{activeLine.source}</p>
            </div>
          </div>
        )}

        {/* Blind A/B Compact Overlay Bar */}
        <AnimatePresence>
          {blindActive && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2 rounded border border-[#32323A] bg-[#111113]/95 px-3 py-2 backdrop-blur-sm"
            >
              <div className="flex items-center gap-2.5 text-[11px]">
                <span className="font-semibold text-amber-400">Blind A/B</span>
                <span className="timecode text-zinc-400">
                  {blindVotes.length > 0
                    ? `${directedWins}/${blindVotes.length} Directed`
                    : 'Pick without labels'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {(['A', 'B'] as const).map((side, idx) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => onBlindVote(side)}
                    className={`inline-flex h-7 items-center gap-1.5 rounded border px-2.5 text-[11px] font-medium transition ${
                      blindChoice === side
                        ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                        : 'border-[#2E2E36] bg-[#1A1A1F] text-zinc-200 hover:bg-[#23232A]'
                    }`}
                  >
                    <span>Prefer {side}</span>
                    {blindRevealed && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-400">
                        <Eye className="h-3 w-3" weight="bold" />
                        {blindOrder[idx] === 'directed' ? 'Dir' : 'Str'}
                      </span>
                    )}
                  </button>
                ))}
                {blindVotes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyVotes}
                    className="studio-btn inline-flex h-7 items-center gap-1 rounded px-2 text-[11px]"
                  >
                    {copiedCode ? <Check className="h-3 w-3" weight="bold" /> : <Copy className="h-3 w-3" weight="bold" />}
                    {copiedCode ? 'Copied' : 'Code'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onNextBlind}
                  className="studio-btn inline-flex h-7 w-7 items-center justify-center rounded"
                  aria-label="Shuffle Blind A/B"
                >
                  <ArrowsClockwise className="h-3.5 w-3.5" weight="bold" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Slim 40px Broadcast Transport Bar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-t border-[#222226] bg-[#111113] px-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevCue}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-[#1E1E24] hover:text-zinc-100"
            aria-label="Previous cue"
          >
            <SkipBack className="h-3.5 w-3.5" weight="fill" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={mediaReady && !audioReady}
            className="inline-flex h-7 w-8 items-center justify-center rounded bg-amber-500 text-black transition hover:bg-amber-400 disabled:opacity-40"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" weight="fill" /> : <Play className="ml-0.5 h-3.5 w-3.5" weight="fill" />}
          </button>
          <button
            type="button"
            onClick={onNextCue}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-[#1E1E24] hover:text-zinc-100"
            aria-label="Next cue"
          >
            <SkipForward className="h-3.5 w-3.5" weight="fill" />
          </button>
        </div>

        <div className="timecode flex items-center gap-2 text-[12px]">
          <span className="text-zinc-100">{fmt(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-500">{fmt(duration)}</span>
        </div>

        <div className="timecode hidden items-center gap-2 text-[10px] uppercase tracking-wider text-zinc-500 sm:flex">
          <span className={`h-1.5 w-1.5 rounded-full ${isPlaying ? 'bg-amber-500' : 'bg-zinc-600'}`} />
          <span>{blindActive ? 'BLIND A/B' : mode}</span>
          <span className="text-zinc-700">·</span>
          <span>-16 LUFS</span>
        </div>
      </div>

      {/* Silent seek shortcut hook (keeps scrubber inside timeline dock) */}
      <span className="hidden" data-seek={onSeek.length} />
    </div>
  );
}
