/** Small synthesized sounds (no audio files). Muted state is kept in this browser. */
const KEY = "longtail:muted";
let ctx: AudioContext | null = null;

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
    /* storage off */
  }
}

function audio(): AudioContext | null {
  if (isMuted() || typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + start);
  g.gain.setValueAtTime(0.0001, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.02);
}

/** A rumble while the stone falls. */
export function rumble(seconds: number) {
  const a = audio();
  if (!a) return;
  const len = Math.floor(a.sampleRate * seconds);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 220;
  const g = a.createGain();
  g.gain.value = 0.18;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

/** A thud on landing, with a rising chime for rarer tiers (0 = obvious ... 5 = legendary). */
export function land(tierIndex: number) {
  tone(70, 0, 0.25, "sine", 0.35);
  const notes = [392, 494, 587, 698, 880, 1047];
  for (let i = 1; i <= tierIndex; i++) tone(notes[i], 0.06 * i, 0.35, "triangle", 0.08);
}

export function miss() {
  tone(150, 0, 0.12, "square", 0.05);
}
