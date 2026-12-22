/**
 * Synthesises the referee's whistle into assets/sounds as WAV files.
 *
 * The web client plays the same sound live with WebAudio (playWhistle in
 * apps/web/src/MatchView.tsx): two sines, 1880 Hz with an 18 Hz vibrato of
 * 55 Hz depth and a quieter 2630 Hz, under one gain envelope. This script
 * renders that graph offline so the mobile app can play a file.
 *
 *   node scripts/make-whistles.mjs
 */
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 44100;

const PRIMARY_HZ = 1880;
const UPPER_HZ = 2630;
const UPPER_GAIN = 0.18;
const VIBRATO_HZ = 18;
const VIBRATO_DEPTH_HZ = 55;

/** The envelope of the web's master gain. */
const FLOOR = 0.0001;
const ATTACK_END_S = 0.035;
const PEAK = 0.1;
const SUSTAIN = 0.085;
const RELEASE_S = 0.28;
/** The oscillators stop this long after the envelope ends. */
const TAIL_S = 0.02;

/**
 * The web plays at the device's volume with a peak gain of 0.1. A file is
 * rendered louder so the app's volume control has room; the peak stays well
 * under full scale.
 */
const OUTPUT_PEAK = 0.32;

const WHISTLES = [
  { file: 'whistle-kickoff.wav', seconds: 2 },
  { file: 'whistle-stoppage.wav', seconds: 0.55 },
  { file: 'whistle-restart.wav', seconds: 0.3 },
];

/** AudioParam.exponentialRampToValueAtTime between two points. */
function exponentialRamp(from, to, start, end, time) {
  if (end <= start) return to;
  return from * Math.pow(to / from, (time - start) / (end - start));
}

function envelope(time, seconds) {
  const releaseStart = Math.max(0.05, seconds - RELEASE_S);
  if (time < ATTACK_END_S) return exponentialRamp(FLOOR, PEAK, 0, ATTACK_END_S, time);
  if (time < releaseStart) return PEAK;
  if (time < seconds) return exponentialRamp(SUSTAIN, FLOOR, releaseStart, seconds, time);
  return FLOOR;
}

function synthesise(seconds) {
  const length = Math.ceil((seconds + TAIL_S) * SAMPLE_RATE);
  const samples = new Float64Array(length);
  // The vibrato moves the frequency, so the phase is its running sum.
  let primaryPhase = 0;
  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE;
    const frequency = PRIMARY_HZ + VIBRATO_DEPTH_HZ * Math.sin(2 * Math.PI * VIBRATO_HZ * time);
    primaryPhase += (2 * Math.PI * frequency) / SAMPLE_RATE;
    const upper = Math.sin(2 * Math.PI * UPPER_HZ * time) * UPPER_GAIN;
    samples[index] = (Math.sin(primaryPhase) + upper) * envelope(time, seconds);
  }
  return samples;
}

function toWav(samples) {
  const scale = OUTPUT_PEAK / (PEAK * (1 + UPPER_GAIN));
  const dataBytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // bytes per second
  buffer.writeUInt16LE(2, 32); // bytes per frame
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index] * scale));
    buffer.writeInt16LE(Math.round(value * 32767), 44 + index * 2);
  }
  return buffer;
}

const outputDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');
mkdirSync(outputDir, { recursive: true });

for (const whistle of WHISTLES) {
  const wav = toWav(synthesise(whistle.seconds));
  writeFileSync(join(outputDir, whistle.file), wav);
  console.log(`${whistle.file}  ${whistle.seconds}s  ${(wav.length / 1024).toFixed(1)} KB`);
}
