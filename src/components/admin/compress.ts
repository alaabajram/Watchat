"use client";

// Makes the WhatsApp version of an episode in the browser (ffmpeg.wasm, served from /ffmpeg):
// longest side 960 px, H.264 + AAC, fast-start MP4, with the bitrate worked out from the episode's
// length so the file stays under WhatsApp's 16 MB limit. Nothing leaves the computer until upload.

import type { FFmpeg } from "@ffmpeg/ffmpeg";

export const WA_MAX_BYTES = 16 * 1024 * 1024;
const TARGET_BYTES = 15 * 1000 * 1000; // headroom under 16 MiB
const AUDIO_KBPS = 64;

let ffmpeg: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;

async function load(): Promise<FFmpeg> {
  if (ffmpeg) return ffmpeg;
  loading ??= (async () => {
    // Loaded at runtime from our own site (see scripts/copy-ffmpeg.mjs), not bundled.
    const url = `${location.origin}/ffmpeg/lib/index.js`;
    const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as typeof import("@ffmpeg/ffmpeg");
    const f = new mod.FFmpeg();
    await f.load({ coreURL: `${location.origin}/ffmpeg/ffmpeg-core.js`, wasmURL: `${location.origin}/ffmpeg/ffmpeg-core.wasm` });
    ffmpeg = f;
    return f;
  })();
  return loading;
}

export function videoDuration(file: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      resolve(v.duration);
    };
    v.onerror = () => reject(new Error("Couldn't read this video."));
    v.src = URL.createObjectURL(file);
  });
}

/** Video bitrate (kbps) that keeps a clip of this length under the target size. */
export function bitrateFor(seconds: number, targetBytes = TARGET_BYTES): number {
  const totalKbps = (targetBytes * 8) / 1000 / Math.max(seconds, 1);
  return Math.floor(Math.min(1500, totalKbps - AUDIO_KBPS - 16));
}

/**
 * English chat version: the same picture with the English dub as its sound, and / or English subtitles burned
 * into the picture (WhatsApp and Telegram can't switch subtitles or audio on a video).
 */
export type ChatVersionOptions = { audio?: Blob; subtitlesVtt?: string };

/** ffmpeg arguments for one WhatsApp version (exported for tests). */
export function whatsappArgs(kbps: number, opts: { audio: boolean; subtitles: boolean }): string[] {
  const scale = "scale='if(gt(iw,ih),960,-2)':'if(gt(iw,ih),-2,960)'";
  const burn = "subtitles=subs.vtt:fontsdir=/fonts:force_style='FontName=DejaVu Sans,Bold=1,FontSize=11,Outline=2,Shadow=0,MarginV=36'";
  return [
    "-i", "in",
    ...(opts.audio ? ["-i", "aud", "-map", "0:v:0", "-map", "1:a:0"] : []),
    "-vf", opts.subtitles ? `${scale},${burn}` : scale,
    "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main", "-pix_fmt", "yuv420p",
    "-b:v", `${kbps}k`, "-maxrate", `${Math.round(kbps * 1.2)}k`, "-bufsize", `${kbps * 2}k`,
    "-c:a", "aac", "-b:a", `${AUDIO_KBPS}k`, "-ac", "2",
    "-movflags", "+faststart",
    "-y", "out.mp4",
  ];
}

export async function compressForWhatsApp(file: File, onProgress?: (p: { stage: string; pct: number }) => void, opts: ChatVersionOptions = {}): Promise<Blob> {
  onProgress?.({ stage: "Loading converter (first time ~30 MB)…", pct: 0 });
  const seconds = await videoDuration(file);
  let kbps = bitrateFor(seconds);
  if (kbps < 200) throw new Error(`This episode is ${Math.round(seconds / 60)} min; too long to fit WhatsApp's 16 MB at watchable quality.`);
  const f = await load();
  const onP = ({ progress }: { progress: number }) => onProgress?.({ stage: "Making WhatsApp version…", pct: Math.min(99, Math.round(progress * 100)) });
  f.on("progress", onP);
  try {
    await f.writeFile("in", new Uint8Array(await file.arrayBuffer()));
    if (opts.audio) await f.writeFile("aud", new Uint8Array(await opts.audio.arrayBuffer()));
    if (opts.subtitlesVtt) {
      await f.writeFile("subs.vtt", opts.subtitlesVtt);
      await f.createDir("/fonts").catch(() => undefined);
      const font = await fetch(`${location.origin}/ffmpeg/fonts/DejaVuSans-Bold.ttf`);
      if (!font.ok) throw new Error("Couldn't load the subtitle font.");
      await f.writeFile("/fonts/DejaVuSans-Bold.ttf", new Uint8Array(await font.arrayBuffer()));
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      await f.exec(whatsappArgs(kbps, { audio: Boolean(opts.audio), subtitles: Boolean(opts.subtitlesVtt) }));
      const out = await f.readFile("out.mp4");
      const bytes = out as Uint8Array;
      const blob = new Blob([new Uint8Array(bytes)], { type: "video/mp4" }); // copy into a plain ArrayBuffer
      if (blob.size <= WA_MAX_BYTES) {
        onProgress?.({ stage: "Done", pct: 100 });
        return blob;
      }
      kbps = Math.floor(kbps * 0.8); // overshot: try once more, smaller
    }
    throw new Error("Couldn't get this video under 16 MB.");
  } finally {
    f.off("progress", onP);
    await f.deleteFile("in").catch(() => {});
    await f.deleteFile("aud").catch(() => {});
    await f.deleteFile("subs.vtt").catch(() => {});
    await f.deleteFile("out.mp4").catch(() => {});
  }
}

/** ffmpeg arguments for a looping background: silent H.264 MP4, longest side ≤ `maxSide`, even sizes (exported for tests). */
export function loopArgs(maxSide: number, crf: number): string[] {
  const k = `min(1,${maxSide}/max(iw,ih))`;
  return [
    "-i", "in",
    "-an",
    "-vf", `scale='trunc(iw*${k}/2)*2':'trunc(ih*${k}/2)*2',fps=24`,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", String(crf), "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    "-y", "out.mp4",
  ];
}

/**
 * A big animated GIF / WebM / MP4 made into a light looping MP4 (no sound) in the browser, under `maxBytes`.
 * Plays the same on the site (muted, on repeat) at a fraction of a GIF's size.
 */
export async function loopForWeb(file: File, maxBytes: number, onProgress?: (p: { stage: string; pct: number }) => void): Promise<File> {
  onProgress?.({ stage: "Loading converter (first time ~30 MB)…", pct: 0 });
  const f = await load();
  const onP = ({ progress }: { progress: number }) => onProgress?.({ stage: "Making it lighter…", pct: Math.max(0, Math.min(99, Math.round(progress * 100))) });
  f.on("progress", onP);
  try {
    await f.writeFile("in", new Uint8Array(await file.arrayBuffer()));
    for (const [side, crf] of [[1280, 26], [1080, 30], [720, 33]] as const) {
      await f.exec(loopArgs(side, crf));
      const out = (await f.readFile("out.mp4")) as Uint8Array;
      if (out.byteLength && out.byteLength <= maxBytes) {
        onProgress?.({ stage: "Done", pct: 100 });
        const name = (file.name.replace(/\.[^./\\]+$/, "") || "loop") + ".mp4";
        return new File([new Uint8Array(out)], name, { type: "video/mp4" });
      }
    }
    throw new Error("Couldn't make this animation light enough. Try a shorter loop.");
  } finally {
    f.off("progress", onP);
    await f.deleteFile("in").catch(() => {});
    await f.deleteFile("out.mp4").catch(() => {});
  }
}
