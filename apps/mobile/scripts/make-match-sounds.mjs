/**
 * Synthesises the sounds of the live match into assets/sounds as WAV files
 * (logic.md 21.4 TD21): the crowd (a loop without a seam), three kicks, the
 * gasp at a miss, the cheer at a goal and the charge of a skill. The whistles
 * have their own script, make-whistles.mjs.
 *
 * Nothing is random: the noise comes from a seeded generator, so the same
 * script writes the same files.
 *
 *   node scripts/make-match-sounds.mjs
 */
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAU = 2 * Math.PI;

/** mulberry32: 0 to 1, the same row for the same seed. */
function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(length, seed) {
  const random = createRandom(seed);
  return Float64Array.from({ length }, () => random() * 2 - 1);
}

/** A band of a sound (biquad band-pass): `q` small is wide. */
function bandPass(samples, rate, hertz, q) {
  const w = (TAU * hertz) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  const out = new Float64Array(samples.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const x = samples[index];
    const y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2;
    out[index] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
  return out;
}

function mix(length, parts) {
  const out = new Float64Array(length);
  for (const [samples, gain] of parts) {
    for (let index = 0; index < length; index += 1) out[index] += samples[index] * gain;
  }
  return out;
}

/** 0 to 1 over `attack` seconds, then a fall with the time constant `decay`, and silence at the end. */
function envelope(time, seconds, attack, decay) {
  const rise = time < attack ? Math.sin((time / attack) * (Math.PI / 2)) : 1;
  const fall = time < attack ? 1 : Math.exp(-(time - attack) / decay);
  const end = Math.min(1, Math.max(0, seconds - time) / Math.min(0.08, seconds * 0.2));
  return rise * fall * end;
}

/**
 * A crowd of voices on one vowel: each voice has its own pitch and its own
 * small drift, and sounds strongest at the two formants of the vowel.
 */
function voices({ rate, seconds, count, seed, formants, glide, spread }) {
  const length = Math.round(rate * seconds);
  const random = createRandom(seed);
  const out = new Float64Array(length);
  for (let voice = 0; voice < count; voice += 1) {
    const pitch = 105 * 2 ** (random() * 1.5);
    const late = random() * spread;
    const wobble = 3.5 + random() * 2.5;
    const phase0 = random() * TAU;
    const harmonics = [];
    for (let n = 1; n * pitch < rate * 0.4 && n <= 14; n += 1) {
      const gain = formants.reduce(
        (sum, [hertz, width, level]) => sum + level * Math.exp(-(((n * pitch - hertz) / width) ** 2)),
        0.04 / n,
      );
      if (gain > 0.01) harmonics.push([n, gain, random() * TAU]);
    }
    let phase = phase0;
    for (let index = 0; index < length; index += 1) {
      const time = index / rate - late;
      const share = Math.max(0, time) / seconds;
      const now = pitch * glide(share) * (1 + 0.012 * Math.sin(TAU * wobble * time + phase0));
      phase += (TAU * now) / rate;
      if (time < 0) continue;
      const fadeIn = Math.min(1, time / 0.07);
      let value = 0;
      for (const [n, gain, offset] of harmonics) value += Math.sin(n * phase + offset) * gain;
      out[index] += value * fadeIn;
    }
  }
  return out;
}

/** Rounds off the few highest points, so that many voices sound full at a moderate peak. */
function soften(samples) {
  const power = samples.reduce((sum, value) => sum + value * value, 0) / samples.length;
  const knee = Math.sqrt(power) * 2.2;
  return samples.map((value) => Math.tanh(value / knee));
}

/** The murmur of a stand, 8 s long. The last second is folded over the first, so its end runs into its start. */
function crowd(rate) {
  const seconds = 8;
  const fold = 1;
  const length = rate * (seconds + fold);
  const raw = noise(length, 11);
  const low = bandPass(raw, rate, 260, 0.6);
  const middle = bandPass(noise(length, 12), rate, 620, 0.7);
  const high = bandPass(noise(length, 13), rate, 1500, 0.8);
  // Slow swells, each a whole number of times in the loop.
  const swell = (time, cycles, phase, depth) => 1 + depth * Math.sin((TAU * cycles * time) / seconds + phase);
  const body = new Float64Array(length);
  for (let index = 0; index < length; index += 1) {
    const time = index / rate;
    body[index] =
      low[index] * 1 * swell(time, 2, 0.4, 0.14) +
      middle[index] * 0.8 * swell(time, 3, 1.9, 0.2) +
      high[index] * 0.28 * swell(time, 5, 4.1, 0.3);
  }
  const size = rate * seconds;
  const over = rate * fold;
  const out = body.slice(0, size);
  for (let index = 0; index < over; index += 1) {
    const share = index / over;
    // Two noises that have nothing in common: their powers add up, so sine and cosine keep the level.
    out[index] =
      body[index] * Math.sin((share * Math.PI) / 2) + body[size + index] * Math.cos((share * Math.PI) / 2);
  }
  return out;
}

/** A boot through a ball: a thud that drops in pitch, and the slap of the leather. */
function kick(rate, { seconds, from, to, drop, decay, slap, slapHertz, seed }) {
  const length = Math.round(rate * seconds);
  const leather = bandPass(noise(length, seed), rate, slapHertz, 0.8);
  const out = new Float64Array(length);
  let phase = 0;
  for (let index = 0; index < length; index += 1) {
    const time = index / rate;
    phase += (TAU * (to + (from - to) * Math.exp(-time / drop))) / rate;
    out[index] =
      Math.sin(phase) * envelope(time, seconds, 0.002, decay) +
      leather[index] * slap * envelope(time, seconds, 0.001, decay * 0.35);
  }
  return out;
}

/** "Ooh": a ball that goes past the post. */
function gasp(rate) {
  const seconds = 1.3;
  const length = Math.round(rate * seconds);
  const sung = voices({
    rate,
    seconds,
    count: 26,
    seed: 21,
    formants: [
      [380, 150, 1],
      [820, 190, 0.5],
    ],
    glide: (share) => 1.08 - 0.3 * share,
    spread: 0.12,
  });
  const breath = bandPass(noise(length, 22), rate, 700, 0.9);
  const out = mix(length, [
    [sung, 0.09],
    [breath, 0.9],
  ]);
  return soften(out).map((value, index) => value * envelope(index / rate, seconds, 0.14, 0.42));
}

/** "Yeah": the stand gets up. */
function cheer(rate) {
  const seconds = 3.2;
  const length = Math.round(rate * seconds);
  const sung = voices({
    rate,
    seconds,
    count: 34,
    seed: 31,
    formants: [
      [760, 220, 1],
      [1250, 260, 0.7],
    ],
    glide: (share) => 1.1 + 0.22 * Math.min(1, share * 5) - 0.16 * share,
    spread: 0.3,
  });
  const roar = mix(length, [
    [bandPass(noise(length, 32), rate, 900, 0.7), 1],
    [bandPass(noise(length, 33), rate, 2200, 0.8), 0.6],
  ]);
  const out = mix(length, [
    [sung, 0.07],
    [roar, 1.3],
  ]);
  return soften(out).map((value, index) => value * envelope(index / rate, seconds, 0.22, 1.5));
}

/** A skill charges: two tones, a fifth apart, that climb an octave. */
function skill(rate) {
  const seconds = 0.6;
  const length = Math.round(rate * seconds);
  const out = new Float64Array(length);
  let phase = 0;
  for (let index = 0; index < length; index += 1) {
    const time = index / rate;
    const share = time / seconds;
    phase += (TAU * 420 * 2 ** share) / rate;
    const shimmer = 1 + 0.25 * Math.sin(TAU * 14 * time);
    const level = Math.sin(Math.PI * Math.min(1, share / 0.8) * 0.5) * Math.min(1, (1 - share) / 0.25);
    out[index] = (Math.sin(phase) + 0.5 * Math.sin(phase * 1.5) + 0.2 * Math.sin(phase * 2)) * shimmer * level;
  }
  return out;
}

/**
 * The highest point of each file (1 is full scale). The loudest mix the match
 * can make (crowd, whistle and cheer) stays under 1.
 */
const SOUNDS = [
  { file: 'crowd-loop.wav', rate: 16000, peak: 0.22, make: crowd },
  {
    file: 'kick-soft.wav',
    rate: 22050,
    peak: 0.22,
    make: (rate) =>
      kick(rate, { seconds: 0.11, from: 190, to: 95, drop: 0.018, decay: 0.03, slap: 0.35, slapHertz: 1300, seed: 41 }),
  },
  {
    file: 'kick-firm.wav',
    rate: 22050,
    peak: 0.32,
    make: (rate) =>
      kick(rate, { seconds: 0.16, from: 200, to: 78, drop: 0.022, decay: 0.045, slap: 0.6, slapHertz: 1700, seed: 42 }),
  },
  {
    file: 'kick-hard.wav',
    rate: 22050,
    peak: 0.42,
    make: (rate) =>
      kick(rate, { seconds: 0.24, from: 230, to: 58, drop: 0.028, decay: 0.07, slap: 1, slapHertz: 2100, seed: 43 }),
  },
  { file: 'gasp.wav', rate: 16000, peak: 0.34, make: gasp },
  { file: 'cheer.wav', rate: 16000, peak: 0.42, make: cheer },
  { file: 'skill-charge.wav', rate: 22050, peak: 0.24, make: skill },
];

function toWav(samples, rate, peak) {
  const loudest = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-9);
  const scale = peak / loudest;
  const dataBytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28); // bytes per second
  buffer.writeUInt16LE(2, 32); // bytes per frame
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);
  for (let index = 0; index < samples.length; index += 1) {
    buffer.writeInt16LE(Math.round(samples[index] * scale * 32767), 44 + index * 2);
  }
  return buffer;
}

const outputDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');
mkdirSync(outputDir, { recursive: true });

for (const sound of SOUNDS) {
  const samples = sound.make(sound.rate);
  const wav = toWav(samples, sound.rate, sound.peak);
  writeFileSync(join(outputDir, sound.file), wav);
  const seconds = samples.length / sound.rate;
  console.log(`${sound.file}  ${seconds.toFixed(2)}s  ${(wav.length / 1024).toFixed(1)} KB`);
}
