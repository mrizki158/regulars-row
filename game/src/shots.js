// shots.js — deterministic staged states for the four screenshots.
// Every shot is built by the game's own code (same newGame / buildShop /
// tick / autoPlay functions a player uses), with a fixed seed, so retaking
// a shot reproduces it byte for byte.
import { newGame, buildShop } from './state.js';
import { tick, autoPlayTo, autoPlayFull } from './sim.js';

export function stageCover() {
  const state = newGame(1);
  state.phase = 'title';
  // A lively street behind the title: three shops, a few strollers.
  state.money = 2000;
  buildShop(state, 0, 'noodle');
  buildShop(state, 1, 'bakery');
  buildShop(state, 5, 'tea');
  state.supplies.flour = 20; state.supplies.leaves = 12;
  state.money = 812;
  state.day = 1;
  state.fame = 2;
  state.totalTicks = 360; // freezes the title pulse at one frame
  return state;
}

export function stageBuild() {
  const state = newGame(1);
  state.phase = 'play';
  state.money = 2000;
  buildShop(state, 0, 'noodle');
  buildShop(state, 1, 'flower');
  buildShop(state, 2, 'bakery');
  buildShop(state, 4, 'tea');
  state.supplies.flour = 18; state.supplies.blooms = 10; state.supplies.leaves = 8;
  state.money = 812;
  state.day = 6;
  state.fame = 4;
  // An empty plot selected, build menu open over it.
  state.selected = 3;
  state.panel = 'build';
  // A few ticks so customers are mid-street and sales are happening.
  for (let i = 0; i < 600 && state.phase === 'play'; i++) tick(state);
  return state;
}

export function stagePlay() {
  const state = newGame(1);
  state.phase = 'play';
  // Play deterministically to mid-day 12, then open the Tea House panel.
  autoPlayTo(state, 12, 430);
  state.selected = state.plots.findIndex((p) => p.shop && p.shop.type === 'tea');
  if (state.selected < 0) state.selected = state.plots.findIndex((p) => p.shop);
  state.panel = 'build';
  return state;
}

export function stageProfit() {
  const state = newGame(1);
  state.phase = 'play';
  autoPlayFull(state);
  return state;
}

export function stageFor(name) {
  if (name === 'cover') return stageCover();
  if (name === 'build') return stageBuild();
  if (name === 'play') return stagePlay();
  if (name === 'profit') return stageProfit();
  return stageCover();
}
