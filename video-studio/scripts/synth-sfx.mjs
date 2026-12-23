/**
 * Deterministic 48kHz 16-bit PCM Studio SFX & Ambient SaaS Bed Synthesizer.
 * Zero downloads, zero licensing ambiguity, exact attack-offset metadata for frame-accurate
 * Remotion sound design alignment (video-shotcraft / remotion-motion-graphics standards).
 *
 * Output: video-studio/remotion-studio/public/sfx/*.wav + sfx-manifest.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "..", "remotion-studio", "public", "sfx");
fs.mkdirSync(outDir, { recursive: true });

const SAMPLE_RATE = 48000;

function writeWav(filename, samples) {
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  const fullPath = path.join(outDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return fullPath;
}

// Seeded PRNG for deterministic noise shaping
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1. Crisp tactile UI mouse click (not synthetic game beep)
function synthClick() {
  const dur = 0.065;
  const len = Math.floor(SAMPLE_RATE * dur);
  const s = new Float32Array(len);
  const rand = mulberry32(101);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 145);
    const body = Math.sin(2 * Math.PI * (1450 * Math.exp(-t * 45) + 420) * t) * Math.exp(-t * 110);
    const noise = (rand() * 2 - 1) * env;
    lp = lp * 0.55 + noise * 0.45;
    s[i] = (body * 0.55 + lp * 0.45) * 0.85;
  }
  return { samples: s, attackMs: 2 };
}

// 2. Soft mechanical keyboard keystroke tick
function synthKeyTick() {
  const dur = 0.04;
  const len = Math.floor(SAMPLE_RATE * dur);
  const s = new Float32Array(len);
  const rand = mulberry32(202);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 210);
    const click = Math.sin(2 * Math.PI * 2200 * t) * Math.exp(-t * 240);
    const thock = Math.sin(2 * Math.PI * 310 * t) * Math.exp(-t * 120);
    lp = lp * 0.65 + (rand() * 2 - 1) * 0.35;
    s[i] = (click * 0.3 + thock * 0.45 + lp * env * 0.3) * 0.55;
  }
  return { samples: s, attackMs: 1 };
}

// 3. Silky Auto-Focus Zoom Whoosh (filtered noise sweep)
function synthWhoosh(durationSec, peakFrac, seed) {
  const len = Math.floor(SAMPLE_RATE * durationSec);
  const s = new Float32Array(len);
  const rand = mulberry32(seed);
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < len; i++) {
    const u = i / len;
    // Asymmetric bell envelope peaking at peakFrac
    const env =
      u < peakFrac
        ? Math.pow(Math.sin((u / peakFrac) * (Math.PI / 2)), 1.7)
        : Math.pow(Math.cos(((u - peakFrac) / (1 - peakFrac)) * (Math.PI / 2)), 2.2);
    const raw = rand() * 2 - 1;
    // Dynamic lowpass cutoff sweeping smoothly with envelope
    const alpha = 0.02 + 0.16 * env;
    lp1 = lp1 + alpha * (raw - lp1);
    lp2 = lp2 + (alpha * 0.7) * (lp1 - lp2);
    const subAir = Math.sin(2 * Math.PI * (90 + 110 * env) * (i / SAMPLE_RATE)) * env * 0.16;
    s[i] = (lp2 * 1.65 * env + subAir) * 0.72;
  }
  return { samples: s, attackMs: Math.round(durationSec * peakFrac * 1000) };
}

// 4. Soft badge / callout pop
function synthPop() {
  const dur = 0.11;
  const len = Math.floor(SAMPLE_RATE * dur);
  const s = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 340 + 480 * Math.exp(-t * 36);
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 38);
    s[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.65;
  }
  return { samples: s, attackMs: 4 };
}

// 5. Warm SaaS Success Chime (C5 - E5 - G5 - B5 soft electric bell)
function synthChime() {
  const dur = 1.1;
  const len = Math.floor(SAMPLE_RATE * dur);
  const s = new Float32Array(len);
  const notes = [
    { f: 523.25, delay: 0.0 },
    { f: 659.25, delay: 0.065 },
    { f: 783.99, delay: 0.13 },
    { f: 1046.5, delay: 0.2 },
  ];
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    let v = 0;
    for (const n of notes) {
      if (t >= n.delay) {
        const dt = t - n.delay;
        const env = Math.min(1, dt / 0.008) * Math.exp(-dt * 4.2);
        v += (Math.sin(2 * Math.PI * n.f * dt) * 0.75 + Math.sin(2 * Math.PI * n.f * 2 * dt) * 0.18) * env;
      }
    }
    s[i] = v * 0.28;
  }
  return { samples: s, attackMs: 12 };
}

// 5b. Deep Cinematic Sub-Bass Impact Hit (Linear/Apple scene cut slam)
function synthBassHit() {
  const dur = 0.55;
  const len = Math.floor(SAMPLE_RATE * dur);
  const s = new Float32Array(len);
  const rand = mulberry32(606);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 115 * Math.exp(-t * 9.5) + 38;
    const sub = Math.sin(2 * Math.PI * freq * t) * Math.min(1, t / 0.005) * Math.exp(-t * 6.5);
    const punch = (rand() * 2 - 1) * Math.exp(-t * 55);
    lp = lp * 0.7 + punch * 0.3;
    s[i] = Math.tanh((sub * 0.85 + lp * 0.35) * 1.35) * 0.78;
  }
  return { samples: s, attackMs: 5 };
}

// 5c. Smooth Cinematic Tension Riser (leads into 100% payoff / transition)
function synthRiser() {
  const dur = 0.85;
  const len = Math.floor(SAMPLE_RATE * dur);
  const s = new Float32Array(len);
  const rand = mulberry32(707);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const u = i / len;
    const t = i / SAMPLE_RATE;
    const env = Math.pow(u, 2.2) * (u > 0.94 ? (1 - u) / 0.06 : 1);
    const alpha = 0.015 + 0.25 * u * u;
    lp = lp + alpha * ((rand() * 2 - 1) - lp);
    const tone = Math.sin(2 * Math.PI * (180 + 440 * u * u) * t) * 0.22;
    s[i] = (lp * 1.4 + tone) * env * 0.55;
  }
  return { samples: s, attackMs: 790 };
}

// 6. Clean Modern SaaS Background Music Bed (loopable 32s warm ambient corporate pulse @ 100 BPM)
function synthBgmBed() {
  const dur = 32.0;
  const len = Math.floor(SAMPLE_RATE * dur);
  const s = new Float32Array(len);
  // Warm lush corporate progression (Am9 -> Fmaj7 -> Cmaj9 -> G6), 8s per 4-bar cycle
  const chords = [
    [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
    [196.0, 246.94, 293.66, 329.63, 392.0], // G6
  ];
  const beatDur = 0.6; // 100 BPM
  let lp = 0;

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const chordIdx = Math.floor(t / 4.0) % chords.length;
    const chordT = t % 4.0;
    const chord = chords[chordIdx];

    // Smooth crossfade per chord bar
    const barEnv = Math.min(1, chordT / 0.35) * Math.min(1, (4.0 - chordT) / 0.35);

    // Subtle warm pad
    let pad = 0;
    for (let k = 0; k < chord.length; k++) {
      const f = chord[k];
      pad += Math.sin(2 * Math.PI * f * t + k * 0.4) * 0.16;
      pad += Math.sin(2 * Math.PI * (f * 1.002) * t) * 0.08;
    }

    // Soft rhythmic pluck on eighth-notes
    const eighthT = t % (beatDur / 2);
    const stepIdx = Math.floor(t / (beatDur / 2)) % chord.length;
    const pluckFreq = chord[stepIdx] * 2;
    const pluckEnv = Math.exp(-eighthT * 11) * (stepIdx % 2 === 0 ? 1 : 0.55);
    const pluck = Math.sin(2 * Math.PI * pluckFreq * t) * pluckEnv * 0.12;

    // Very soft sub kick pulse on beat 1 & 3
    const beatT = t % (beatDur * 2);
    const kickEnv = Math.exp(-beatT * 14);
    const kick = Math.sin(2 * Math.PI * (55 + 55 * Math.exp(-beatT * 28)) * beatT) * kickEnv * 0.2;

    // Gentle low-pass so BGM never interferes with narrator speech formants (1-4kHz)
    const raw = pad * barEnv * 0.32 + pluck * 0.38 + kick * 0.35;
    lp = lp * 0.82 + raw * 0.18;

    // Global 0.5s fade in/out for seamless loop
    const edge = Math.min(1, t / 0.5) * Math.min(1, (dur - t) / 0.5);
    s[i] = lp * edge * 0.85;
  }
  return { samples: s, attackMs: 0, durationSec: dur };
}

const manifest = {};
const items = [
  ["click.wav", synthClick()],
  ["key-tick.wav", synthKeyTick()],
  ["whoosh-in.wav", synthWhoosh(0.32, 0.55, 303)],
  ["whoosh-out.wav", synthWhoosh(0.28, 0.42, 404)],
  ["transition.wav", synthWhoosh(0.38, 0.48, 505)],
  ["pop.wav", synthPop()],
  ["chime.wav", synthChime()],
  ["bass-hit.wav", synthBassHit()],
  ["riser.wav", synthRiser()],
  ["bgm-saas-bed.wav", synthBgmBed()],
];

for (const [name, data] of items) {
  writeWav(name, data.samples);
  manifest[name] = {
    file: `sfx/${name}`,
    attackMs: data.attackMs,
    durationSec: Number((data.samples.length / SAMPLE_RATE).toFixed(3)),
    sampleRate: SAMPLE_RATE,
  };
}

fs.writeFileSync(path.join(outDir, "sfx-manifest.json"), JSON.stringify(manifest, null, 2));
console.log("Synthesized Studio SFX kit:", Object.keys(manifest).join(", "));
