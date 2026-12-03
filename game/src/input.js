// input.js — mouse + keyboard, and the action dispatcher for every button
// render.js records. One file, one job: turn clicks and keys into economy
// calls and phase changes.
import { BUILDING_ORDER } from './config.js';
import {
  buildShop, upgradeShop, setPrice, buySupply, hireStaff, assignStaff,
  endDay, log,
} from './state.js';
import { ensureAudio, setMuted, sfxClick, sfxBuild, sfxBell } from './audio.js';

let pendingAssign = null; // staff id waiting for a shop click

export function handleAction(state, id) {
  if (!id) return;
  if (id.startsWith('tab:')) {
    state.panel = id.slice(4);
    sfxClick();
    return;
  }
  if (id.startsWith('build:')) {
    const type = id.slice(6);
    if (state.selected !== null && buildShop(state, state.selected, type)) {
      sfxBuild();
      state.panel = 'build';
    } else sfxClick();
    return;
  }
  if (id === 'upgrade') { if (upgradeShop(state, state.selected)) sfxBuild(); return; }
  if (id === 'price-down') { setPrice(state, state.selected, -1); sfxClick(); return; }
  if (id === 'price-up') { setPrice(state, state.selected, 1); sfxClick(); return; }
  if (id.startsWith('buy:')) {
    const [, key, packs] = id.split(':');
    if (buySupply(state, key, Number(packs))) sfxBell();
    return;
  }
  if (id.startsWith('hire:')) {
    if (hireStaff(state, id.slice(5))) sfxBell();
    return;
  }
  if (id.startsWith('assign:')) {
    pendingAssign = Number(id.slice(7));
    return;
  }
}

export function attachInput(canvas, getState, onPhaseChange) {
  function posOf(e) {
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / r.width;
    const scaleY = canvas.height / r.height;
    return { x: (e.clientX - r.left) * scaleX, y: (e.clientY - r.top) * scaleY };
  }

  canvas.addEventListener('mousedown', (e) => {
    ensureAudio();
    const state = getState();
    const p = posOf(e);
    if (state.phase === 'title') {
      state.phase = 'play';
      state.panel = 'build';
      log(state, 'The Row opens — build your first shop!');
      sfxBell();
      if (onPhaseChange) onPhaseChange();
      return;
    }
    if (state.phase === 'profit' || state.phase === 'bankrupt') return;
    // Buttons first (panel + tabs).
    for (const b of state._buttons || []) {
      if (b.enabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        handleAction(state, b.id);
        return;
      }
    }
    // Then plots.
    for (let i = 0; i < state.plots.length; i++) {
      const plot = state.plots[i];
      if (p.x >= plot.x && p.x <= plot.x + plot.w && p.y >= plot.y && p.y <= plot.y + plot.h) {
        if (pendingAssign !== null) {
          if (assignStaff(state, pendingAssign, i)) sfxBell();
          pendingAssign = null;
        } else {
          state.selected = i;
          state.panel = 'build';
          sfxClick();
        }
        return;
      }
    }
    state.selected = null;
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const state = getState();
    const k = e.key.toLowerCase();
    if (state.phase === 'title' && (k === ' ' || k === 'enter')) {
      state.phase = 'play';
      if (onPhaseChange) onPhaseChange();
      return;
    }
    if (k === 'r' && (state.phase === 'profit' || state.phase === 'bankrupt')) {
      if (onPhaseChange) onPhaseChange('restart');
      return;
    }
    if (state.phase !== 'play') return;
    if (k === ' ') { state.paused = !state.paused; e.preventDefault(); }
    else if (k === '1') state.speed = 1;
    else if (k === '2') state.speed = 2;
    else if (k === '3') state.speed = 3;
    else if (k === 'n') { endDay(state); sfxBell(); }
    else if (k === 'b') state.panel = 'build';
    else if (k === 'm') { state.muted = !state.muted; setMuted(state.muted); }
    else if (k === 'escape') { state.selected = null; pendingAssign = null; }
  });
}

export function assignMode() { return pendingAssign !== null; }
export function clearAssign() { pendingAssign = null; }
export { BUILDING_ORDER };
