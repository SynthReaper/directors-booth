'use client';

import { useRef, useState } from 'react';
import { Check, CircleNotch, Microphone, Play, Stop } from '@phosphor-icons/react';
import { EnergySparkline } from './EnergySparkline';
import { MiniWave } from './BrandMark';
import { MAX_NOTE_CHARS } from '@/lib/guards';
import { getLanguageOption } from '@/lib/languages';
import type { Line, Take } from '@/lib/types';

interface BoothProps {
  line: Line;
  languageCode: string;
  pickedTakeId: string;
  loadingTakeId: string | null;
  retakeStatus: string | null;
  retakeBusy: boolean;
  onSelectTake: (take: Take) => void;
  onPickTake: (takeId: string) => void;
  onRetake: (note: string) => Promise<void>;
}

function deliveryTypography(emotion: string): string {
  switch (emotion) {
    case 'whisper':
      return 'font-light tracking-[0.03em] text-zinc-200';
    case 'shout':
    case 'angry':
      return 'font-semibold text-zinc-50';
    default:
      return 'font-medium text-zinc-100';
  }
}

/**
 * Fixed-width right-hand Inspector / Direction Dock.
 * Displays the active cue, compact take rows (0–3), RMS contour,
 * and Director's Note retake input simultaneously with zero page scroll.
 */
export function Booth({
  line,
  languageCode,
  pickedTakeId,
  loadingTakeId,
  retakeStatus,
  retakeBusy,
  onSelectTake,
  onPickTake,
  onRetake,
}: BoothProps) {
  const [note, setNote] = useState('');
  const [recording, setRecording] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [dictateMsg, setDictateMsg] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const activeTake = line.takes.find((t) => t.id === pickedTakeId) ?? line.takes[0];
  const lang = getLanguageOption(languageCode);

  const handleToggleDictate = async () => {
    setDictateMsg(null);
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setDictateMsg('Microphone unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) return;
        setDictating(true);
        try {
          const form = new FormData();
          form.append('file', blob, 'direction-note.webm');
          form.append('language_code', 'en-IN');
          const resp = await fetch('/api/dictate', { method: 'POST', body: form });
          const data = (await resp.json()) as { transcript?: string; error?: string };
          if (!resp.ok || !data.transcript) {
            setDictateMsg(data.error ?? 'Voice note off while live mode is disabled.');
            return;
          }
          setNote(data.transcript.slice(0, MAX_NOTE_CHARS));
        } catch {
          setDictateMsg('Network error during dictation.');
        } finally {
          setDictating(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setDictateMsg('Microphone permission denied.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = note.trim();
    if (!trimmed || retakeBusy) return;
    await onRetake(trimmed);
  };

  return (
    <aside
      className="flex min-h-0 w-full shrink-0 flex-col border-l border-[#222226] bg-[#111113] lg:w-[372px]"
      aria-label="Direction inspector"
    >
      {/* Active Cue Header */}
      <div className="shrink-0 border-b border-[#222226] px-3.5 py-2.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="timecode text-zinc-400">
            CUE #{line.cueNumber} · {line.start.toFixed(1)}s–{line.end.toFixed(1)}s
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider ${
              line.speaker === 'sintel' ? 'text-teal-400' : 'text-rose-400'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                line.speaker === 'sintel' ? 'bg-teal-400' : 'bg-rose-400'
              }`}
            />
            {line.speaker}
          </span>
        </div>
        <p
          className={`font-devanagari mt-1.5 text-[15px] leading-snug ${deliveryTypography(
            activeTake?.emotion ?? 'none'
          )}`}
        >
          {line.target}
        </p>
        <p className="mt-1 line-clamp-1 text-[11px] text-zinc-500">{line.source}</p>
        <p className="mt-1 text-[11px] text-zinc-300">
          <span className="timecode mr-1.5 text-[9px] uppercase tracking-wider text-amber-400">
            Acting
          </span>
          {line.direction}
        </p>
      </div>

      {/* Compact Take List (0–3) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 py-2.5">
        <div className="mb-1.5 flex items-center justify-between timecode text-[9px] uppercase tracking-wider text-zinc-500">
          <span>Versions ({line.takes.length})</span>
          <span>Press 0–3 to hear</span>
        </div>

        <div className="divide-y divide-[#1D1D22] overflow-hidden rounded-sm border border-[#222226] bg-[#0B0B0D]">
          {line.takes.map((take, idx) => {
            const picked = take.id === pickedTakeId;
            const loading = loadingTakeId === take.id;
            return (
              <div
                key={take.id}
                className={`flex items-center gap-2 px-2.5 py-2 transition-colors ${
                  picked ? 'bg-amber-500/10' : 'hover:bg-[#141418]'
                }`}
              >
                <span
                  className={`timecode w-4 text-[10px] ${
                    picked ? 'text-amber-400' : 'text-zinc-600'
                  }`}
                >
                  {idx}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-medium text-zinc-200">
                    {take.label}
                  </div>
                  <div className="timecode truncate text-[9px] text-zinc-500">
                    {take.emotion} · {take.pace}x · {take.duration.toFixed(2)}s · fit{' '}
                    {take.checks.fitRatio.toFixed(2)}
                  </div>
                </div>

                <div className="hidden sm:block">
                  <MiniWave bars={take.envelope ?? []} active={picked} />
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTake(take)}
                  disabled={loading}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-[#2B2B32] bg-[#18181D] text-zinc-200 hover:bg-[#23232A] disabled:opacity-40"
                  aria-label={`Audition take ${idx}`}
                >
                  {loading ? (
                    <CircleNotch className="h-3 w-3 animate-spin" weight="bold" />
                  ) : (
                    <Play className="h-2.5 w-2.5" weight="fill" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onPickTake(take.id)}
                  disabled={picked}
                  className={`inline-flex h-6 shrink-0 items-center justify-center rounded-sm px-2 text-[10px] font-medium transition ${
                    picked
                      ? 'bg-amber-500 text-black'
                      : 'border border-[#2B2B32] bg-[#18181D] text-zinc-400 hover:text-zinc-100'
                  }`}
                  aria-label={`Pick take ${idx}`}
                >
                  {picked ? <Check className="h-3 w-3" weight="bold" /> : 'Use'}
                </button>
              </div>
            );
          })}
        </div>

        {/* RMS Contour */}
        <div className="mt-2.5">
          <EnergySparkline original={line.origEnvelope} take={activeTake?.envelope} />
        </div>
      </div>

      {/* Bottom Docked Director's Note Form */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 space-y-2 border-t border-[#222226] bg-[#0F0F12] px-3.5 py-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="director-note"
            className="timecode text-[9px] uppercase tracking-wider text-zinc-400"
          >
            How should this line sound?
          </label>
          <div className="flex gap-1">
            {line.presets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setNote(preset.note)}
                className="rounded-sm border border-[#26262C] bg-[#18181D] px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-zinc-100"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={handleToggleDictate}
            disabled={dictating || retakeBusy}
            title={recording ? 'Stop voice note' : 'Dictate acting note (Sarvam Dictate)'}
            aria-label={recording ? 'Stop voice dictation' : 'Dictate acting note'}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border transition disabled:opacity-40 ${
              recording
                ? 'border-rose-500 bg-rose-500/20 text-rose-400'
                : 'border-[#2B2B31] bg-[#18181D] text-zinc-300 hover:bg-[#23232A]'
            }`}
          >
            {dictating ? (
              <CircleNotch className="h-3.5 w-3.5 animate-spin" weight="bold" />
            ) : recording ? (
              <Stop className="h-3.5 w-3.5" weight="fill" />
            ) : (
              <Microphone className="h-3.5 w-3.5" weight="bold" />
            )}
          </button>
          <input
            id="director-note"
            type="text"
            maxLength={MAX_NOTE_CHARS}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Softer, brief pause before last word"
            className="h-8 flex-1 rounded-sm border border-[#2B2B31] bg-[#0B0B0D] px-2.5 text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!note.trim() || retakeBusy}
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-sm bg-amber-500 px-3 text-[11px] font-semibold text-black transition hover:bg-amber-400 disabled:opacity-40"
          >
            {retakeBusy ? (
              <CircleNotch className="h-3.5 w-3.5 animate-spin" weight="bold" />
            ) : (
              'Retake'
            )}
          </button>
        </div>
        {retakeStatus || dictateMsg ? (
          <p className="truncate text-[10px] text-zinc-400">{retakeStatus ?? dictateMsg}</p>
        ) : (
          <p className="truncate text-[10px] text-zinc-500">
            {lang.label} ({lang.code}) · words stay exact ({note.length}/{MAX_NOTE_CHARS})
            {lang.note ? ` · ${lang.note}` : ''}.
          </p>
        )}
      </form>
    </aside>
  );
}
