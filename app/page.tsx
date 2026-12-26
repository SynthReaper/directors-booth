'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import rawManifest from '@/public/scene/lines.json';
import { TopBar } from '@/components/TopBar';
import { Stage } from '@/components/Stage';
import { LineStrip } from '@/components/LineStrip';
import { Booth } from '@/components/Booth';
import { InspectorDrawer } from '@/components/InspectorDrawer';
import { BoothAudioEngine } from '@/lib/audioEngine';
import { summarizeFeedback } from '@/lib/feedback';
import type {
  BlindVote,
  DirectResponse,
  FeedbackEntry,
  Line,
  SceneManifest,
  Take,
  TrackMode,
} from '@/lib/types';

function randomOrder(): ['straight' | 'directed', 'straight' | 'directed'] {
  return Math.random() < 0.5 ? ['straight', 'directed'] : ['directed', 'straight'];
}

export default function DirectorsBoothPage() {
  const [manifest, setManifest] = useState<SceneManifest>(() => rawManifest as SceneManifest);
  const [selectedLineId, setSelectedLineId] = useState<string>(manifest.lines[0]?.id ?? '');
  const [mode, setMode] = useState<TrackMode>('directed');
  const [languageCode, setLanguageCode] = useState<string>('hi-IN');
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioReady, setAudioReady] = useState(!manifest.mediaReady);
  const [currentTime, setCurrentTime] = useState(0);
  const [loadingTakeId, setLoadingTakeId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [rythmoOpen, setRythmoOpen] = useState(true);
  const [retakeBusy, setRetakeBusy] = useState(false);
  const [retakeStatus, setRetakeStatus] = useState<string | null>(null);

  const [blindActive, setBlindActive] = useState(false);
  const [blindOrder, setBlindOrder] = useState<['straight' | 'directed', 'straight' | 'directed']>(
    ['straight', 'directed']
  );
  const [blindRevealed, setBlindRevealed] = useState(false);
  const [blindChoice, setBlindChoice] = useState<'A' | 'B' | null>(null);
  const [blindVotes, setBlindVotes] = useState<BlindVote[]>([]);
  const [feedbackLog, setFeedbackLog] = useState<FeedbackEntry[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<BoothAudioEngine | null>(null);

  useEffect(() => {
    const engine = new BoothAudioEngine();
    engineRef.current = engine;
    if (manifest.mediaReady) {
      engine.preloadActive(manifest).finally(() => setAudioReady(true));
    }
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedLine: Line = useMemo(
    () => manifest.lines.find((l) => l.id === selectedLineId) ?? manifest.lines[0],
    [manifest.lines, selectedLineId]
  );

  const activeCaptionLine = useMemo(
    () => manifest.lines.find((l) => currentTime >= l.start && currentTime <= l.end),
    [manifest.lines, currentTime]
  );

  const pickedTake: Take | undefined = useMemo(
    () => selectedLine.takes.find((t) => t.id === selectedLine.pickedTakeId) ?? selectedLine.takes[0],
    [selectedLine]
  );

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) {
        setCurrentTime(v.currentTime);
        if (v.ended) {
          setIsPlaying(false);
          engineRef.current?.pause();
        }
      }
      if (isPlaying) rafId = requestAnimationFrame(tick);
    };
    if (isPlaying) rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const handleTogglePlay = useCallback(async () => {
    const v = videoRef.current;
    const engine = engineRef.current;
    if (isPlaying) {
      v?.pause();
      engine?.pause();
      setIsPlaying(false);
      return;
    }
    const startAt = v ? v.currentTime : currentTime;
    if (engine) {
      engine.setMode(mode);
      await engine.playFrom(startAt);
    }
    if (v && manifest.mediaReady) {
      await v.play().catch(() => undefined);
    }
    setIsPlaying(true);
  }, [currentTime, isPlaying, manifest.mediaReady, mode]);

  const handleChangeMode = useCallback(
    async (nextMode: TrackMode) => {
      setBlindActive(false);
      setMode(nextMode);
      const engine = engineRef.current;
      if (!engine) return;
      engine.setMode(nextMode);
      if (isPlaying) {
        await engine.playFrom(videoRef.current?.currentTime ?? currentTime);
      }
    },
    [currentTime, isPlaying]
  );

  const handleSeek = useCallback(
    async (time: number) => {
      setCurrentTime(time);
      if (videoRef.current) videoRef.current.currentTime = time;
      if (isPlaying && engineRef.current) {
        await engineRef.current.playFrom(time);
      }
    },
    [isPlaying]
  );

  const stepCue = useCallback(
    (delta: number) => {
      const idx = manifest.lines.findIndex((l) => l.id === selectedLine.id);
      const nextIdx = Math.max(0, Math.min(manifest.lines.length - 1, idx + delta));
      const nextLine = manifest.lines[nextIdx];
      if (nextLine) {
        setSelectedLineId(nextLine.id);
        handleSeek(nextLine.start);
      }
    },
    [handleSeek, manifest.lines, selectedLine.id]
  );

  const handleSelectTake = useCallback(async (take: Take) => {
    if (!engineRef.current || !take.audioUrl) return;
    setLoadingTakeId(take.id);
    try {
      await engineRef.current.previewTake(take);
    } finally {
      setLoadingTakeId(null);
    }
  }, []);

  const handlePickTake = useCallback(
    (takeId: string) => {
      engineRef.current?.setPickedTake(selectedLine.id, takeId);
      setManifest((prev) => ({
        ...prev,
        lines: prev.lines.map((l) =>
          l.id === selectedLine.id ? { ...l, pickedTakeId: takeId } : l
        ),
      }));
    },
    [selectedLine.id]
  );

  const handleRetake = useCallback(
    async (note: string) => {
      setRetakeBusy(true);
      setRetakeStatus('Directing delivery…');
      try {
        const directRes = await fetch('/api/direct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lineId: selectedLine.id,
            note,
            currentSettings: {
              emotion: pickedTake?.emotion ?? 'none',
              pace: pickedTake?.pace ?? 1.0,
              pitch: pickedTake?.pitch ?? 0.0,
              loudness: pickedTake?.loudness ?? 1.0,
              tagged_text: pickedTake?.text ?? selectedLine.target,
            },
          }),
        });
        const directJson = (await directRes.json()) as DirectResponse & { error?: string };
        if (!directRes.ok) {
          setRetakeStatus(directJson.error ?? 'Live direction off. Presets playable.');
          return;
        }

        setRetakeStatus('Synthesizing MP3…');
        const takeRes = await fetch('/api/take', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lineId: selectedLine.id,
            languageCode,
            emotion: directJson.emotion,
            pace: directJson.pace,
            pitch: directJson.pitch,
            loudness: directJson.loudness,
            tagged_text: directJson.tagged_text,
          }),
        });
        const takeJson = (await takeRes.json()) as {
          audioBase64?: string;
          mimeType?: string;
          warnings?: string[];
          requestId?: string;
          error?: string;
        };
        if (!takeRes.ok || !takeJson.audioBase64) {
          setRetakeStatus(takeJson.error ?? 'Synthesis off. Old take kept.');
          return;
        }

        const audioUrl = `data:${takeJson.mimeType ?? 'audio/mpeg'};base64,${takeJson.audioBase64}`;
        const newTake: Take = {
          id: `live-${Date.now()}`,
          label: 'Live retake',
          audioUrl,
          duration: selectedLine.end - selectedLine.start,
          text: directJson.tagged_text,
          emotion: directJson.emotion,
          pace: directJson.pace,
          pitch: directJson.pitch,
          loudness: directJson.loudness,
          checks: { wordsOk: true, fitRatio: 1.0, warnings: takeJson.warnings ?? [] },
          requestId: takeJson.requestId ?? 'live',
          isLive: true,
        };

        engineRef.current?.setPickedTake(selectedLine.id, newTake.id);
        setManifest((prev) => ({
          ...prev,
          lines: prev.lines.map((l) =>
            l.id === selectedLine.id
              ? { ...l, takes: [...l.takes, newTake], pickedTakeId: newTake.id }
              : l
          ),
        }));
        setRetakeStatus(directJson.explanation);
      } catch {
        setRetakeStatus('Network error. Existing takes kept.');
      } finally {
        setRetakeBusy(false);
      }
    },
    [languageCode, pickedTake, selectedLine]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowLeft') {
        stepCue(-1);
      } else if (e.code === 'ArrowRight') {
        stepCue(1);
      } else if (['Digit0', 'Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
        const takeIdx = Number(e.code.replace('Digit', ''));
        const take = selectedLine.takes[takeIdx];
        if (take) handleSelectTake(take);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectTake, handleTogglePlay, selectedLine.takes, stepCue]);

  const handleFlagMiss = (reason: string) => {
    if (!pickedTake) return;
    setFeedbackLog((prev) => [
      ...prev,
      {
        lineId: selectedLine.id,
        takeId: pickedTake.id,
        emotion: pickedTake.emotion,
        requestId: pickedTake.requestId,
        reason,
        timestamp: new Date().toISOString(),
      },
    ]);
  };

  const handleDownloadReport = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      sceneId: manifest.sceneId,
      summary: summarizeFeedback(feedbackLog),
      blindVotes,
      feedbackLog,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'directors-booth-beta-feedback.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <MotionConfig reducedMotion="user">
      {/* Locked zero-scroll 100dvh official studio workstation */}
      <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#0B0B0D]">
        <TopBar
          mode={mode}
          languageCode={languageCode}
          blindActive={blindActive}
          rythmoOpen={rythmoOpen}
          inspectorOpen={inspectorOpen}
          creditLine={manifest.creditLine}
          licenseUrl={manifest.licenseUrl}
          onChangeMode={handleChangeMode}
          onChangeLanguage={setLanguageCode}
          onToggleRythmo={() => setRythmoOpen((o) => !o)}
          onToggleInspector={() => setInspectorOpen((o) => !o)}
          onToggleBlind={() => {
            setBlindActive((prev) => !prev);
            setBlindRevealed(false);
            setBlindChoice(null);
            setBlindOrder(randomOrder());
          }}
        />

        {/* Main 2-Pane Split Workspace (Video Left · Direction Dock Right) */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          <Stage
            videoRef={videoRef}
            videoUrl={manifest.videoUrl}
            mediaReady={manifest.mediaReady}
            audioReady={audioReady}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={manifest.duration}
            mode={mode}
            activeLine={activeCaptionLine}
            blindActive={blindActive}
            blindOrder={blindOrder}
            blindRevealed={blindRevealed}
            blindChoice={blindChoice}
            blindVotes={blindVotes}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onPrevCue={() => stepCue(-1)}
            onNextCue={() => stepCue(1)}
            onBlindVote={(side) => {
              const idx = side === 'A' ? 0 : 1;
              setBlindChoice(side);
              setBlindRevealed(true);
              setBlindVotes((prev) => [
                ...prev,
                { lineId: selectedLine.id, picked: blindOrder[idx], timestamp: new Date().toISOString() },
              ]);
            }}
            onNextBlind={() => {
              setBlindOrder(randomOrder());
              setBlindRevealed(false);
              setBlindChoice(null);
            }}
          />

          <Booth
            line={selectedLine}
            languageCode={languageCode}
            pickedTakeId={selectedLine.pickedTakeId}
            loadingTakeId={loadingTakeId}
            retakeStatus={retakeStatus}
            retakeBusy={retakeBusy}
            onSelectTake={handleSelectTake}
            onPickTake={handlePickTake}
            onRetake={handleRetake}
          />
        </div>

        {/* Bottom Docked Multi-Track Timeline + Integrated Rythmo Strip */}
        <LineStrip
          lines={manifest.lines}
          duration={manifest.duration}
          selectedLineId={selectedLine.id}
          currentTime={currentTime}
          rythmoOpen={rythmoOpen}
          onSeek={handleSeek}
          onSelectLine={(line) => {
            setSelectedLineId(line.id);
            handleSeek(line.start);
          }}
        />

        <InspectorDrawer
          open={inspectorOpen}
          line={selectedLine}
          take={pickedTake}
          feedbackLog={feedbackLog}
          onClose={() => setInspectorOpen(false)}
          onFlagMiss={handleFlagMiss}
          onDownloadReport={handleDownloadReport}
        />
      </div>
    </MotionConfig>
  );
}
