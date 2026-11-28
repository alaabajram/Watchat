// Reading-room sounds, made in code with Web Audio (no files): a card riffle for the shuffle, a soft slide when a
// card is chosen, a paper whoosh for the 3D flip, a low gold chime when a card is revealed, and a cut "thock".
// Plus light haptics (Telegram HapticFeedback; navigator.vibrate on Android). Muted state lives in localStorage.

let ctx: AudioContext | null = null;
const KEY = "wc-tarot-muted";

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

export const unlockSound = () => void audio();

export function isMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function setMuted(m: boolean) {
  try {
    localStorage.setItem(KEY, m ? "1" : "0");
  } catch {
    /* storage blocked */
  }
}

function noise(ac: AudioContext, at: number, ms: number, freq: number, q: number, vol: number, sweepTo?: number) {
  const len = ms / 1000;
  const buf = ac.createBuffer(1, Math.max(1, Math.ceil(ac.sampleRate * len)), ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(freq, at);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + len);
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(at);
  src.stop(at + len + 0.02);
}

function tone(ac: AudioContext, at: number, freq: number, ms: number, vol: number, type: OscillatorType = "sine") {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000);
  o.connect(g).connect(ac.destination);
  o.start(at);
  o.stop(at + ms / 1000 + 0.05);
}

type Haptics = { impactOccurred?: (s: "light" | "medium" | "heavy" | "soft") => void; selectionChanged?: () => void };
function haptic(kind: "light" | "medium" | "select") {
  try {
    const h = (window as unknown as { Telegram?: { WebApp?: { HapticFeedback?: Haptics } } }).Telegram?.WebApp?.HapticFeedback;
    if (h) {
      if (kind === "select") h.selectionChanged?.();
      else h.impactOccurred?.(kind);
      return;
    }
    navigator.vibrate?.(kind === "medium" ? 18 : 8);
  } catch {
    /* not supported */
  }
}

export type TarotCue = "shuffle" | "cut" | "pick" | "flip" | "reveal" | "place";

export function cue(c: TarotCue) {
  if (isMuted()) return;
  const ac = audio();
  haptic(c === "flip" || c === "cut" ? "medium" : c === "pick" ? "select" : "light");
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime + 0.01;
  switch (c) {
    case "shuffle": {
      // A riffle: ~26 quick paper flicks speeding up, then a soft settle.
      let at = t;
      for (let i = 0; i < 26; i++) {
        noise(ac, at, 28, 2600 + Math.random() * 1600, 1.4, 0.22);
        at += 0.045 - i * 0.0011;
      }
      noise(ac, at + 0.05, 140, 900, 0.8, 0.18);
      break;
    }
    case "cut":
      noise(ac, t, 90, 500, 0.9, 0.3);
      tone(ac, t, 110, 120, 0.12, "triangle");
      break;
    case "pick":
      noise(ac, t, 160, 1800, 1, 0.12, 700);
      break;
    case "place":
      noise(ac, t, 70, 900, 1, 0.14);
      break;
    case "flip":
      noise(ac, t, 220, 600, 0.7, 0.2, 3200);
      break;
    case "reveal":
      // A low gold chime: a fifth with a soft shimmer.
      tone(ac, t, 392, 1600, 0.07);
      tone(ac, t + 0.03, 587.3, 1500, 0.05);
      tone(ac, t + 0.06, 1174.7, 900, 0.018, "triangle");
      break;
  }
}

// A soft ambient bed for "quiet meditation": two low detuned tones and a breath of filtered noise, slowly swelling.
let bed: { stop: () => void } | null = null;

export function ambient(on: boolean): boolean {
  if (!on) {
    bed?.stop();
    bed = null;
    return false;
  }
  const ac = audio();
  if (!ac || bed) return Boolean(bed);
  const out = ac.createGain();
  out.gain.setValueAtTime(0.0001, ac.currentTime);
  out.gain.exponentialRampToValueAtTime(0.05, ac.currentTime + 2.5);
  out.connect(ac.destination);
  const lfo = ac.createOscillator();
  const lfoGain = ac.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 0.02;
  lfo.connect(lfoGain).connect(out.gain);
  const oscs = [110, 164.8, 220.5].map((f, i) => {
    const o = ac.createOscillator();
    o.type = i === 2 ? "triangle" : "sine";
    o.frequency.value = f;
    o.detune.value = i * 4 - 4;
    const g = ac.createGain();
    g.gain.value = i === 2 ? 0.12 : 0.35;
    o.connect(g).connect(out);
    o.start();
    return o;
  });
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const n = ac.createBufferSource();
  n.buffer = buf;
  n.loop = true;
  const f = ac.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 420;
  const ng = ac.createGain();
  ng.gain.value = 0.08;
  n.connect(f).connect(ng).connect(out);
  n.start();
  lfo.start();
  bed = {
    stop: () => {
      const t = ac.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), t);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      setTimeout(() => {
        for (const o of oscs) o.stop();
        n.stop();
        lfo.stop();
        out.disconnect();
      }, 1300);
    },
  };
  return true;
}
