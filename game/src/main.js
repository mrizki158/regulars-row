// main.js — boot + game loop. Wires state, sim, render and input together,
// serves staged screenshots (?shot=cover|build|play|profit&seed=1) and the
// headless sim test (?simtest=1) that plays a full 30-day run in-page.
import { newGame, startDay } from './state.js';
import { tick, autoPlayFull } from './sim.js';
import { render, W, H } from './render.js';
import { attachInput } from './input.js';
import { stageFor } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const simtest = params.get('simtest') === '1';
const seed = Number(params.get('seed') || '1');

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');

let state;

if (shotName) {
  // Staged, frozen frame: no animation loop, no wall-clock input.
  state = stageFor(shotName);
  state._shot = shotName;
  render(ctx, state);
  document.title = 'shot:' + shotName;
} else if (simtest) {
  // Headless full-game test: play 30 days, report the outcome into the DOM.
  state = newGame(7);
  state.phase = 'play';
  startDay(state);
  autoPlayFull(state);
  const p = state.profit || {};
  const el = document.getElementById('simtest');
  el.textContent = JSON.stringify({
    phase: state.phase,
    day: state.day,
    money: state.money,
    served: state.served,
    earned: state.earned,
    spent: state.spent,
    regularsKept: Object.keys(state.regulars).length,
    regularsLost: state.regularsLost,
    shops: state.plots.filter((pl) => pl.shop).length,
    staff: state.staff.length,
    walkaways: state.walkaways,
    fame: state.fame,
    ledgerLines: state.ledger.length,
  });
  document.title = 'simtest:' + state.phase;
  render(ctx, state);
} else {
  // Live play.
  state = newGame((Date.now() % 2147483647) || 1);
  startDay(state);
  attachInput(canvas, () => state, (what) => {
    if (what === 'restart') {
      state = newGame((Date.now() % 2147483647) || 1);
      startDay(state);
      state.phase = 'play';
    }
  });
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(100, now - last);
    last = now;
    if (state.phase === 'play' && !state.paused) {
      acc += dt * state.speed;
      while (acc >= 1000 / 60) {
        acc -= 1000 / 60;
        tick(state);
        if (state.phase !== 'play') break;
      }
    } else {
      // Title pulse + profit screen still animate a little.
      state.totalTicks += 1;
    }
    render(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Surface any error into the DOM so headless checks can see it.
window.addEventListener('error', (e) => {
  const el = document.getElementById('errors');
  if (el) el.textContent += 'ERROR: ' + e.message + '\n';
});
