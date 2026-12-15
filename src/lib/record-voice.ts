/**
 * Browser-only: turn whatever the phone recorded into the one format the voice
 * route takes — a 16 kHz mono WAV (see src/lib/wav.ts). Chrome and Android
 * record WebM, an iPhone records MP4, Firefox records Ogg; the browser can
 * decode its own recording, so it does, and the server never has to.
 */
import { encodeWav } from "./wav";

/** What speech recognition wants: 16 kHz is plenty for a voice, and keeps a 30 s clip under 1 MB. */
export const SPEECH_SAMPLE_RATE = 16_000;

type AudioContextClass = typeof AudioContext;

function audioContextClass(): AudioContextClass | null {
  if (typeof window === "undefined") return null;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext ?? null;
}

/** Can this browser record and convert a clip? (Needs https, MediaRecorder and Web Audio.) */
export function canRecordVoice(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof MediaRecorder !== "undefined" &&
    typeof OfflineAudioContext !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    audioContextClass() !== null
  );
}

export function newAudioContext(): AudioContext | null {
  const Ctx = audioContextClass();
  return Ctx ? new Ctx() : null;
}

/**
 * Decode a recording, mix it to mono, resample it to 16 kHz and write a WAV.
 * A quiet recording (the phone held at arm's length) is raised to a clear
 * level first, by at most 8×.
 */
export async function recordingToWav(recording: Blob): Promise<{ wav: Blob; seconds: number; peak: number }> {
  const ctx = newAudioContext();
  if (!ctx) throw new Error("This browser can't record audio.");
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await recording.arrayBuffer());
  } finally {
    void ctx.close();
  }

  const frames = Math.max(1, Math.ceil(decoded.duration * SPEECH_SAMPLE_RATE));
  const offline = new OfflineAudioContext(1, frames, SPEECH_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();

  const samples = rendered.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (v > peak) peak = v;
  }
  if (peak > 0.004 && peak < 0.5) {
    const gain = Math.min(8, 0.7 / peak);
    for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  }

  return {
    wav: new Blob([encodeWav(samples, SPEECH_SAMPLE_RATE)], { type: "audio/wav" }),
    seconds: rendered.duration,
    peak,
  };
}
