'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowsLeftRight, FilmStrip, Info, SlidersHorizontal, X } from '@phosphor-icons/react';
import { BoothLogo } from './BrandMark';
import { SUPPORTED_LANGUAGES } from '@/lib/languages';
import type { TrackMode } from '@/lib/types';

interface TopBarProps {
  mode: TrackMode;
  languageCode: string;
  blindActive: boolean;
  rythmoOpen: boolean;
  inspectorOpen: boolean;
  creditLine: string;
  licenseUrl: string;
  onChangeMode: (mode: TrackMode) => void;
  onChangeLanguage: (code: string) => void;
  onToggleBlind: () => void;
  onToggleRythmo: () => void;
  onToggleInspector: () => void;
}

export function TopBar({
  mode,
  languageCode,
  blindActive,
  rythmoOpen,
  inspectorOpen,
  creditLine,
  licenseUrl,
  onChangeMode,
  onChangeLanguage,
  onToggleBlind,
  onToggleRythmo,
  onToggleInspector,
}: TopBarProps) {
  const [helpOpen, setHelpOpen] = useState(false);

  const modes: Array<{ id: TrackMode; label: string; tip: string }> = [
    { id: 'original', label: 'Original', tip: 'Original English scene audio' },
    { id: 'straight', label: 'Straight', tip: 'Same Hindi voice with no acting direction' },
    { id: 'directed', label: 'Directed', tip: 'Same Hindi voice with acting direction' },
  ];

  return (
    <>
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-[#222226] bg-[#111113] px-3">
        {/* Left: Brand & Session */}
        <div className="flex min-w-0 items-center gap-2.5">
          <BoothLogo className="h-6 w-6 shrink-0" />
          <span className="truncate text-[13px] font-semibold tracking-tight text-zinc-100">
            Director&apos;s Booth
          </span>
          <span className="hidden h-3.5 w-px bg-[#2A2A30] sm:inline-block" />
          <span className="timecode hidden truncate text-[11px] text-zinc-500 md:inline-block">
            Sintel · 02:07–02:36 · HI-IN · -16 LUFS
          </span>
        </div>

        {/* Center: Flat Segmented Monitor Selector */}
        <div
          className="inline-flex rounded border border-[#26262C] bg-[#0B0B0D] p-0.5"
          role="tablist"
          aria-label="Audio track mode"
        >
          {modes.map((item) => {
            const active = !blindActive && mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                title={item.tip}
                aria-selected={active}
                onClick={() => onChangeMode(item.id)}
                className={`relative rounded-sm px-3 py-1 text-[11px] font-medium transition-colors ${
                  active ? 'text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="track-mode-pill"
                    transition={{ type: 'spring', stiffness: 560, damping: 42 }}
                    className="absolute inset-0 rounded-sm bg-zinc-200"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Language selector & flat utility toggles */}
        <div className="flex items-center gap-1.5">
          <select
            value={languageCode}
            onChange={(e) => onChangeLanguage(e.target.value)}
            aria-label="Target Indian language"
            className="h-7 rounded border border-[#2B2B31] bg-[#0B0B0D] px-2 text-[11px] text-zinc-200 focus:border-amber-500 focus:outline-none"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} ({lang.code.split('-')[0].toUpperCase()})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleBlind}
            aria-pressed={blindActive}
            className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium transition ${
              blindActive
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-400'
                : 'border-transparent text-zinc-400 hover:border-[#2B2B31] hover:bg-[#1C1C20] hover:text-zinc-200'
            }`}
          >
            <ArrowsLeftRight className="h-3.5 w-3.5" weight="bold" />
            <span className="hidden sm:inline">Blind A/B</span>
          </button>

          <button
            type="button"
            onClick={onToggleRythmo}
            aria-pressed={rythmoOpen}
            className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium transition ${
              rythmoOpen
                ? 'border-[#33333B] bg-[#1D1D22] text-zinc-100'
                : 'border-transparent text-zinc-400 hover:border-[#2B2B31] hover:bg-[#1C1C20] hover:text-zinc-200'
            }`}
          >
            <FilmStrip className="h-3.5 w-3.5" weight="bold" />
            <span className="hidden sm:inline">Rythmo</span>
          </button>

          <button
            type="button"
            onClick={onToggleInspector}
            aria-pressed={inspectorOpen}
            className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium transition ${
              inspectorOpen
                ? 'border-[#33333B] bg-[#1D1D22] text-zinc-100'
                : 'border-transparent text-zinc-400 hover:border-[#2B2B31] hover:bg-[#1C1C20] hover:text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" weight="bold" />
            <span className="hidden lg:inline">Details</span>
          </button>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-[#1C1C20] hover:text-zinc-200"
            aria-label="Session guide"
          >
            <Info className="h-3.5 w-3.5" weight="bold" />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {helpOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-it-works-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              className="w-full max-w-md rounded-md border border-[#2B2B31] bg-[#131316] p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#222226] pb-2.5">
                <h2 id="how-it-works-title" className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                  Studio Guide &amp; Credits
                </h2>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="rounded p-1 text-zinc-400 hover:bg-[#222226] hover:text-zinc-100"
                  aria-label="Close guide"
                >
                  <X className="h-3.5 w-3.5" weight="bold" />
                </button>
              </div>
              <div className="mt-3 space-y-2.5 text-[12px] leading-relaxed text-zinc-400">
                <p>
                  <strong className="text-zinc-200">AI-generated voices:</strong> Hindi takes use
                  catalog voices from Sarvam&apos;s latest TTS model. No voice cloning.
                </p>
                <p>
                  <strong className="text-zinc-200">Fair A/B:</strong> <em>Straight</em> (
                  <code className="timecode text-zinc-300">take-0</code>) and <em>Directed</em> share
                  the exact same voice and words, normalized to{' '}
                  <span className="timecode text-zinc-300">-16 LUFS</span> with{' '}
                  <span className="timecode text-zinc-300">-9 dB</span> bed ducking.
                </p>
                <div className="grid grid-cols-3 gap-2 rounded border border-[#222226] bg-[#0B0B0D] p-2.5 text-center timecode text-[11px]">
                  <div>
                    <span className="text-zinc-200">Space</span>
                    <div className="text-[10px] text-zinc-500">Play / Pause</div>
                  </div>
                  <div>
                    <span className="text-zinc-200">← / →</span>
                    <div className="text-[10px] text-zinc-500">Switch cue</div>
                  </div>
                  <div>
                    <span className="text-zinc-200">0 – 3</span>
                    <div className="text-[10px] text-zinc-500">Audition</div>
                  </div>
                </div>
                <p className="border-t border-[#222226] pt-2 text-[11px] text-zinc-500">
                  <a href={licenseUrl} target="_blank" rel="noreferrer" className="underline hover:text-zinc-300">
                    {creditLine}
                  </a>
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
