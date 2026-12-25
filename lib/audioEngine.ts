import type { SceneManifest, Take, TrackMode } from './types';

/**
 * Single-clock Web Audio sync engine for Director's Booth.
 *
 * - Uses video.currentTime as the sole clock (drift correction > 50 ms)
 * - Pre-decodes only orig_en.mp3, bed.mp3, and the active/picked takes so mobile Safari boots fast
 * - Lazy-decodes alternate takes on demand
 * - Applies smooth background ducking (-9 dB) during dialogue cues
 * - Applies directedGain (linear -16 LUFS multiplier) to live /api/take clips
 */
export class BoothAudioEngine {
  private ctx: AudioContext | null = null;
  private origGain: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private dubGain: GainNode | null = null;

  private origBuffer: AudioBuffer | null = null;
  private bedBuffer: AudioBuffer | null = null;
  private takeBuffers = new Map<string, AudioBuffer>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();

  private activeSources: AudioBufferSourceNode[] = [];
  private isPlaying = false;
  private mode: TrackMode = 'directed';
  private manifest: SceneManifest | null = null;
  private pickedOverrides = new Map<string, string>();
  private liveTakeUrls = new Set<string>();

  async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.origGain = this.ctx.createGain();
      this.bedGain = this.ctx.createGain();
      this.dubGain = this.ctx.createGain();
      this.origGain.connect(this.ctx.destination);
      this.bedGain.connect(this.ctx.destination);
      this.dubGain.connect(this.ctx.destination);
      this.updateTrackGains(this.mode);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  private async decodeUrl(url: string): Promise<AudioBuffer | null> {
    if (!url) return null;
    const cached = this.takeBuffers.get(url);
    if (cached) return cached;

    const inflight = this.loadingPromises.get(url);
    if (inflight) return inflight;

    const task = (async () => {
      try {
        const ctx = await this.ensureContext();
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const arr = await resp.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.takeBuffers.set(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingPromises.delete(url);
      }
    })();

    this.loadingPromises.set(url, task);
    return task;
  }

  /**
   * Pre-decode only orig_en.mp3, bed.mp3, and the picked/straight takes.
   * Alternate takes stay unloaded until clicked (keeps mobile load instant).
   */
  async preloadActive(manifest: SceneManifest): Promise<void> {
    this.manifest = manifest;
    if (!manifest.mediaReady) return;

    await this.ensureContext();
    const urls = new Set<string>([manifest.origEnUrl, manifest.bedUrl]);
    for (const line of manifest.lines) {
      const straight = line.takes.find((t) => t.id === line.straightTakeId);
      const picked = line.takes.find((t) => t.id === (this.pickedOverrides.get(line.id) ?? line.pickedTakeId));
      if (straight?.audioUrl) urls.add(straight.audioUrl);
      if (picked?.audioUrl) urls.add(picked.audioUrl);
    }

    await Promise.all([...urls].map((u) => this.decodeUrl(u)));
    this.origBuffer = this.takeBuffers.get(manifest.origEnUrl) ?? null;
    this.bedBuffer = this.takeBuffers.get(manifest.bedUrl) ?? null;
  }

  async ensureTakeLoaded(take: Take): Promise<AudioBuffer | null> {
    if (!take.audioUrl) return null;
    return this.decodeUrl(take.audioUrl);
  }

  registerLiveTakeBuffer(audioUrl: string, buffer: AudioBuffer): void {
    this.takeBuffers.set(audioUrl, buffer);
    this.liveTakeUrls.add(audioUrl);
  }

  setPickedTake(lineId: string, takeId: string): void {
    this.pickedOverrides.set(lineId, takeId);
  }

  setMode(mode: TrackMode): void {
    this.mode = mode;
    this.updateTrackGains(mode);
  }

  private updateTrackGains(mode: TrackMode): void {
    if (!this.ctx || !this.origGain || !this.bedGain || !this.dubGain) return;
    const now = this.ctx.currentTime;
    const isOrig = mode === 'original';
    this.origGain.gain.setTargetAtTime(isOrig ? 1.0 : 0.0, now, 0.02);
    this.bedGain.gain.setTargetAtTime(isOrig ? 0.0 : 1.0, now, 0.02);
    this.dubGain.gain.setTargetAtTime(isOrig ? 0.0 : 1.0, now, 0.02);
  }

  private stopSources(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeSources = [];
  }

  async playFrom(offsetSec: number): Promise<void> {
    if (!this.manifest || !this.manifest.mediaReady) return;
    const ctx = await this.ensureContext();
    this.stopSources();
    this.isPlaying = true;
    const startAt = ctx.currentTime + 0.01;

    if (this.origBuffer && this.origGain && offsetSec < this.origBuffer.duration) {
      const src = ctx.createBufferSource();
      src.buffer = this.origBuffer;
      src.connect(this.origGain);
      src.start(startAt, offsetSec);
      this.activeSources.push(src);
    }

    if (this.bedBuffer && this.bedGain && offsetSec < this.bedBuffer.duration) {
      const src = ctx.createBufferSource();
      src.buffer = this.bedBuffer;
      src.connect(this.bedGain);
      this.scheduleDucking(this.bedGain, startAt, offsetSec);
      src.start(startAt, offsetSec);
      this.activeSources.push(src);
    }

    if (this.dubGain) {
      for (const line of this.manifest.lines) {
        const takeId =
          this.mode === 'straight'
            ? line.straightTakeId
            : this.pickedOverrides.get(line.id) ?? line.pickedTakeId;
        const take = line.takes.find((t) => t.id === takeId);
        if (!take?.audioUrl) continue;
        const buf = this.takeBuffers.get(take.audioUrl);
        if (!buf) continue;

        const lineEnd = line.start + buf.duration;
        if (lineEnd <= offsetSec) continue;

        const src = ctx.createBufferSource();
        src.buffer = buf;

        // Match live retake loudness to the -16 LUFS directed track
        if (take.isLive || this.liveTakeUrls.has(take.audioUrl)) {
          const trim = ctx.createGain();
          trim.gain.value = this.manifest.directedGain;
          src.connect(trim);
          trim.connect(this.dubGain);
        } else {
          src.connect(this.dubGain);
        }

        if (offsetSec <= line.start) {
          src.start(startAt + (line.start - offsetSec), 0);
        } else {
          src.start(startAt, offsetSec - line.start);
        }
        this.activeSources.push(src);
      }
    }
  }

  private scheduleDucking(bedGain: GainNode, startAt: number, offsetSec: number): void {
    if (!this.manifest) return;
    bedGain.gain.cancelScheduledValues(startAt);
    bedGain.gain.setValueAtTime(this.mode === 'original' ? 0 : 1.0, startAt);
    if (this.mode === 'original') return;

    const duckLevel = 0.35; // ~ -9 dB so every Hindi word stays clear on phone speakers
    for (const line of this.manifest.lines) {
      if (line.end < offsetSec) continue;
      const cueStart = Math.max(startAt, startAt + (line.start - offsetSec));
      const cueEnd = startAt + (line.end - offsetSec);
      bedGain.gain.setTargetAtTime(duckLevel, cueStart, 0.04);
      bedGain.gain.setTargetAtTime(1.0, cueEnd, 0.1);
    }
  }

  pause(): void {
    this.isPlaying = false;
    this.stopSources();
  }

  async previewTake(take: Take): Promise<number | null> {
    const buf = await this.ensureTakeLoaded(take);
    if (!buf) return null;
    const ctx = await this.ensureContext();
    this.stopSources();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (this.manifest && (take.isLive || this.liveTakeUrls.has(take.audioUrl))) {
      const trim = ctx.createGain();
      trim.gain.value = this.manifest.directedGain;
      src.connect(trim);
      trim.connect(ctx.destination);
    } else {
      src.connect(ctx.destination);
    }
    src.start();
    this.activeSources.push(src);
    return buf.duration;
  }

  getIsPlaying(): boolean {
    return this.isPlaying;
  }

  dispose(): void {
    this.pause();
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
