// audio.js — tiny generated sounds (WebAudio, no assets, no network).
// Created lazily on the first user gesture; silent in headless shot mode.
let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

export function ensureAudio() {
  if (ctx || typeof window === 'undefined') return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  } catch { ctx = null; }
}

function blip(freq, dur, type, vol) {
  if (!ctx || muted) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  } catch { /* sound is garnish, never fatal */ }
}

export function sfxCoin() { blip(1320, 0.12, 'sine', 0.08); setTimeout(() => blip(1760, 0.1, 'sine', 0.06), 60); }
export function sfxBuild() { blip(220, 0.15, 'triangle', 0.1); setTimeout(() => blip(330, 0.15, 'triangle', 0.1), 90); }
export function sfxBell() { blip(880, 0.3, 'sine', 0.07); setTimeout(() => blip(1174, 0.35, 'sine', 0.05), 120); }
export function sfxSad() { blip(330, 0.25, 'sawtooth', 0.04); setTimeout(() => blip(220, 0.3, 'sawtooth', 0.04), 120); }
export function sfxClick() { blip(660, 0.05, 'square', 0.03); }
