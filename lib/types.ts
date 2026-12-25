export type Speaker = 'sintel' | 'shaman';

export type TrackMode = 'original' | 'straight' | 'directed';

export type EmotionTag =
  | 'happy'
  | 'sad'
  | 'angry'
  | 'fear'
  | 'confused'
  | 'whisper'
  | 'shout';

export type SoundTag = 'LAUGH' | 'CRY' | 'SIGH' | 'COUGH';

export interface TakeChecks {
  wordsOk: boolean;
  fitRatio: number;
  warnings: string[];
}

export interface Take {
  id: string;
  label: string;
  audioUrl: string;
  duration: number;
  text: string;
  emotion: EmotionTag | 'none';
  pace: number;
  pitch: number;
  loudness: number;
  checks: TakeChecks;
  requestId: string;
  envelope?: number[];
  isLive?: boolean;
  isBaseline?: boolean;
}

export interface DirectionPreset {
  label: string;
  note: string;
}

export interface Line {
  id: string;
  cueNumber: number;
  speaker: Speaker;
  speakerVoice: string;
  start: number;
  end: number;
  source: string;
  target: string;
  direction: string;
  presets: DirectionPreset[];
  origEnvelope: number[];
  takes: Take[];
  pickedTakeId: string;
  straightTakeId: string;
}

export interface SceneManifest {
  sceneId: string;
  title: string;
  duration: number;
  videoUrl: string;
  origEnUrl: string;
  bedUrl: string;
  directedGain: number;
  creditLine: string;
  licenseUrl: string;
  mediaReady: boolean;
  lines: Line[];
}

export interface DirectRequest {
  lineId: string;
  note: string;
  currentSettings: {
    emotion: EmotionTag | 'none';
    pace: number;
    pitch: number;
    loudness: number;
    tagged_text: string;
  };
}

export interface DirectResponse {
  emotion: EmotionTag | 'none';
  pace: number;
  pitch: number;
  loudness: number;
  tagged_text: string;
  explanation: string;
}

export interface BlindVote {
  lineId: string;
  picked: 'straight' | 'directed';
  timestamp: string;
}

export interface FeedbackEntry {
  lineId: string;
  takeId: string;
  emotion: string;
  requestId: string;
  reason: string;
  timestamp: string;
}
