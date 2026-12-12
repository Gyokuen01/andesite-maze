// Tiny WebAudio voice for Andesite: stone footsteps, seal chimes,
// a wisp sting and a short gate fanfare. No audio files, no network.

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
  return muted;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (muted) return null;
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, startOffset, duration, type, gainValue, slideTo) {
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

export function playStep() {
  tone(150 + Math.random() * 40, 0, 0.07, 'triangle', 0.05, 90);
}

export function playBump() {
  tone(85, 0, 0.1, 'sine', 0.09, 55);
}

export function playSeal(count) {
  const base = 523.25 * Math.pow(1.122, count - 1);
  tone(base, 0, 0.35, 'sine', 0.14);
  tone(base * 1.5, 0.09, 0.4, 'sine', 0.12);
  tone(base * 2, 0.18, 0.5, 'triangle', 0.08);
}

export function playGateOpen() {
  [392, 523.25, 659.25, 783.99].forEach((freq, i) => tone(freq, i * 0.11, 0.55, 'triangle', 0.13));
}

export function playLocked() {
  tone(196, 0, 0.18, 'square', 0.05);
  tone(185, 0.14, 0.24, 'square', 0.05);
}

export function playWisp() {
  tone(880, 0, 0.4, 'sine', 0.1, 220);
  tone(1174.66, 0.05, 0.35, 'sine', 0.06, 293.66);
}

export function playHint() {
  tone(1046.5, 0, 0.3, 'sine', 0.07, 1567.98);
}

export function playWin() {
  [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((freq, i) =>
    tone(freq, i * 0.13, 0.6, 'triangle', 0.14));
  tone(261.63, 0, 1.1, 'sine', 0.08);
  tone(392, 0.26, 0.9, 'sine', 0.07);
}
