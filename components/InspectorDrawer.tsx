'use client';

import { AnimatePresence, motion } from 'motion/react';
import { DownloadSimple, Flag, X } from '@phosphor-icons/react';
import { summarizeFeedback } from '@/lib/feedback';
import type { FeedbackEntry, Line, Take } from '@/lib/types';

interface InspectorDrawerProps {
  open: boolean;
  line: Line;
  take: Take | undefined;
  feedbackLog: FeedbackEntry[];
  onClose: () => void;
  onFlagMiss: (reason: string) => void;
  onDownloadReport: () => void;
}

function MeterBar({ label, value, min, max }: { label: string; value: number; min: number; max: number }) {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  return (
    <div className="space-y-1">
      <div className="timecode flex justify-between text-[10px]">
        <span className="uppercase tracking-wider text-zinc-500">{label}</span>
        <span className="text-zinc-200">{value.toFixed(2)}</span>
      </div>
      <div className="h-1 w-full overflow-hidden bg-[#1D1D22]">
        <div className="h-full bg-amber-500 transition-[width] duration-150" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function InspectorDrawer({
  open,
  line,
  take,
  feedbackLog,
  onClose,
  onFlagMiss,
  onDownloadReport,
}: InspectorDrawerProps) {
  const summary = summarizeFeedback(feedbackLog);
  const topReasons = Object.entries(summary.byReason).sort((a, b) => b[1] - a[1]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
          className="fixed inset-y-0 right-0 z-40 flex w-full max-w-xs flex-col border-l border-[#26262C] bg-[#111113] shadow-2xl"
          aria-label="QA and beta log drawer"
        >
          <div className="flex h-11 items-center justify-between border-b border-[#222226] px-3.5">
            <h2 className="timecode text-[10px] font-semibold uppercase tracking-wider text-zinc-200">
              Settings &amp; Feedback
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-zinc-400 hover:bg-[#1E1E24] hover:text-zinc-100"
              aria-label="Close QA drawer"
            >
              <X className="h-3.5 w-3.5" weight="bold" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            <div className="rounded-sm border border-[#222226] bg-[#0B0B0D] p-2.5">
              <div className="timecode text-[9px] uppercase tracking-wider text-zinc-500">
                Cue #{line.cueNumber} Tagged Script
              </div>
              <p className="font-devanagari mt-1 text-[13px] leading-relaxed text-zinc-100">
                {take?.text ?? line.target}
              </p>
            </div>

            {take && (
              <div className="space-y-2.5 rounded-sm border border-[#222226] bg-[#0B0B0D] p-2.5">
                <div className="flex items-center justify-between timecode text-[10px]">
                  <span className="uppercase tracking-wider text-zinc-500">Parameters</span>
                  <span className="text-amber-400">{take.emotion}</span>
                </div>
                <MeterBar label="Pace" value={take.pace} min={0.5} max={2.0} />
                <MeterBar label="Pitch" value={take.pitch} min={-0.5} max={0.5} />
                <MeterBar label="Loudness" value={take.loudness} min={0.1} max={2.5} />
                <div className="grid grid-cols-2 gap-2 border-t border-[#1E1E24] pt-2 timecode text-[10px]">
                  <div>
                    <span className="block text-zinc-500">Fit ratio</span>
                    <span className="text-zinc-200">{take.checks.fitRatio.toFixed(3)}</span>
                  </div>
                  <div>
                    <span className="block text-zinc-500">Words</span>
                    <span className={take.checks.wordsOk ? 'text-teal-400' : 'text-rose-400'}>
                      {take.checks.wordsOk ? 'PASS' : 'FLAG'}
                    </span>
                  </div>
                </div>
                <div className="border-t border-[#1E1E24] pt-2 timecode text-[10px] text-zinc-500">
                  ID: <span className="text-zinc-300">{take.requestId}</span>
                </div>
                {take.checks.warnings.length > 0 && (
                  <ul className="space-y-0.5 border-t border-[#1E1E24] pt-2 text-[10px] text-amber-400">
                    {take.checks.warnings.map((w, i) => (
                      <li key={`${w}-${i}`}>• {w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="space-y-1.5 rounded-sm border border-[#222226] bg-[#0B0B0D] p-2.5">
              <div className="timecode text-[9px] uppercase tracking-wider text-zinc-500">
                Pipeline Stack
              </div>
              <dl className="space-y-1 text-[10px]">
                <div className="flex justify-between">
                  <dt className="text-zinc-400">STT / Round-trip QA</dt>
                  <dd className="timecode text-zinc-200">Saaras</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-400">Voice-note dictation</dt>
                  <dd className="timecode text-zinc-200">Dictate</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-400">Colloquial adaptation</dt>
                  <dd className="timecode text-zinc-200">Mayura</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-400">Direction &amp; rewrite</dt>
                  <dd className="timecode text-zinc-200">Sarvam 105B</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-400">Meaning &amp; emotion QA</dt>
                  <dd className="timecode text-zinc-200">Sarvam Prism</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-400">Voice performance</dt>
                  <dd className="timecode text-amber-400">Latest TTS</dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2 rounded-sm border border-[#222226] bg-[#0B0B0D] p-2.5">
              <div className="timecode text-[9px] uppercase tracking-wider text-zinc-500">
                Log Issue
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Tag read aloud', 'Emotion faded', 'Pronunciation miss', 'Timing off'].map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => onFlagMiss(reason)}
                    className="studio-btn inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[10px]"
                  >
                    <Flag className="h-3 w-3" weight="bold" />
                    {reason}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 text-[10px] text-zinc-500">
              <p className="timecode">
                Logged flags: <span className="text-zinc-200">{summary.totalFlags}</span>
              </p>
              {topReasons.length > 0 && (
                <ul className="space-y-0.5 rounded-sm border border-[#222226] bg-[#0B0B0D] p-2">
                  {topReasons.map(([reason, count]) => (
                    <li key={reason} className="flex justify-between">
                      <span className="text-zinc-400">{reason}</span>
                      <span className="timecode text-amber-400">{count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="border-t border-[#222226] p-3">
            <button
              type="button"
              onClick={onDownloadReport}
              className="studio-btn inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-sm text-[11px] font-medium"
            >
              <DownloadSimple className="h-3.5 w-3.5" weight="bold" />
              Export Beta Report JSON
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
