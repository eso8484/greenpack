/**
 * WAV (RIFF, 16-bit PCM): the one audio format the voice feature sends over
 * the wire. Client-safe and dependency-free.
 *
 * Whatever a phone records (WebM on Android and Chrome, MP4 on an iPhone, Ogg
 * on Firefox) is decoded in the browser and written out with `encodeWav()`
 * (see src/lib/record-voice.ts). The server reads it back with `parseWav()`, so
 * it can check exactly what it was sent, and how long it runs, before paying
 * to have it transcribed.
 */

export interface WavInfo {
  sampleRate: number;
  channels: number;
  /** Byte offset of the PCM samples. */
  dataOffset: number;
  /** Length of the PCM samples, in bytes. */
  dataBytes: number;
  seconds: number;
}

/** Mono 16-bit PCM WAV from samples in the range -1..1. */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array<ArrayBuffer> {
  const dataBytes = samples.length * 2;
  const out = new Uint8Array(44 + dataBytes);
  const view = new DataView(out.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) out[offset + i] = text.charCodeAt(i);
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk length
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}

/**
 * Reads a 16-bit PCM WAV (mono or stereo, 8–48 kHz). Anything else — another
 * format, a truncated header, a file merely named .wav — is `null`.
 */
export function parseWav(bytes: Uint8Array): WavInfo | null {
  if (bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;

  let fmt: { format: number; channels: number; sampleRate: number; bits: number } | null = null;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt ") {
      if (size < 16 || body + 16 > bytes.length) return null;
      fmt = {
        format: view.getUint16(body, true),
        channels: view.getUint16(body + 2, true),
        sampleRate: view.getUint32(body + 4, true),
        bits: view.getUint16(body + 14, true),
      };
    } else if (id === "data") {
      if (!fmt || fmt.format !== 1 || fmt.bits !== 16) return null;
      if (fmt.channels < 1 || fmt.channels > 2 || fmt.sampleRate < 8000 || fmt.sampleRate > 48000) return null;
      const frame = fmt.channels * 2;
      const available = Math.min(size, bytes.length - body);
      const dataBytes = available - (available % frame);
      return {
        sampleRate: fmt.sampleRate,
        channels: fmt.channels,
        dataOffset: body,
        dataBytes,
        seconds: dataBytes / (fmt.sampleRate * frame),
      };
    }
    // Chunks are padded to an even length.
    offset = body + size + (size % 2);
  }
  return null;
}

/** The loudest sample, 0–1. Close to 0 means the microphone heard nothing. */
export function wavPeak(bytes: Uint8Array, info: WavInfo): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let peak = 0;
  const end = info.dataOffset + info.dataBytes;
  for (let o = info.dataOffset; o + 1 < end; o += 2) {
    const v = Math.abs(view.getInt16(o, true));
    if (v > peak) peak = v;
  }
  return peak / 32768;
}
