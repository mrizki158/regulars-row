// sim.js — the fixed-step simulation: one tick = 1/60 s of play. Customers
// walk in, pick a shop, queue, get served, pay, and remember how it went.
// Also the deterministic auto-player the sim test and the profit screenshot
// use (same code path as a human playing).
import {
  BUILDINGS, BUILDING_ORDER, CUSTOMER_KINDS, NAMES, EVENTS,
  appealFor, baseRent,
} from './config.js';
import {
  shopsOf, shopAt, staffOf, effectiveServeTicks, effectiveQueueSlots,
  log, banner, endDay, endRun,
  buySupply, buildShop, upgradeShop, hireStaff,
} from './state.js';
import { sfxCoin, sfxSad, sfxBell } from './audio.js';

const STREET_TOP = 352;
const STREET_BOTTOM = 428;

function spawnRate(state) {
  const shops = shopsOf(state);
  if (shops.length === 0) return 0;
  let rate = 0.014 + shops.length * 0.008 + state.fame * 0.0008;
  if (state.event) {
    if (state.event.walkers) rate *= state.event.walkers;
  }
  return Math.min(rate, 0.12);
}

function pickShopFor(state, customer) {
  const shops = [];
  for (let i = 0; i < state.plots.length; i++) {
    const shop = state.plots[i].shop;
    if (!shop) continue;
    if (state.supplies[BUILDINGS[shop.type].supply] <= 0 && !(staffOf(state, shop) && staffOf(state, shop).kind === 'runner')) continue;
    shops.push({ index: i, shop });
  }
  if (shops.length === 0) return -1;
  // Regulars go back to THEIR shop; everyone else weighs appeal vs price.
  if (customer.kind === 'regular' && state.regulars[customer.name]) {
    const fav = state.regulars[customer.name].shop;
    const hit = shops.find((s) => s.shop.type === fav);
    if (hit) return hit.index;
  }
  let best = -1;
  let bestScore = -1;
  for (const { index, shop } of shops) {
    let score = appealFor(shop.type, shop.level) * 2 - shop.price * 0.35;
    if (shop.type === 'tea' && state.event && state.event.teaBoost) score += 3;
    if (customer.kind === 'tourist') score += state.rng.next() * 2;
    if (shop.queue.length >= effectiveQueueSlots(state, shop)) score -= 4;
    score += state.rng.next() * 1.5;
    if (score > bestScore) { bestScore = score; best = index; }
  }
  return best;
}

function spawnCustomer(state, kind) {
  const rng = state.rng;
  const name = rng.pick(NAMES);
  const fromLeft = rng.chance(0.5);
  const lane = fromLeft ? STREET_TOP + 14 : STREET_BOTTOM - 14;
  const c = {
    kind,
    name,
    x: fromLeft ? -20 : 1300,
    y: lane,
    dir: fromLeft ? 1 : -1,
    targetPlot: -1,
    state: 'walk', // walk | queue | served | leave | gone
    patience: CUSTOMER_KINDS[kind].patience,
    wait: 0,
    speed: 0.9 + rng.next() * 0.7,
    bob: rng.next() * 6,
  };
  if (kind === 'regular' && !state.regulars[name]) {
    state.regulars[name] = { shop: BUILDING_ORDER[rng.int(0, 5)], visits: 0, happiness: 3 };
  }
  state.customers.push(c);
  return c;
}

function serveCustomer(state, plotIndex, customer) {
  const shop = shopAt(state, plotIndex);
  const def = BUILDINGS[shop.type];
  const key = def.supply;
  const member = staffOf(state, shop);
  if (state.supplies[key] <= 0) {
    if (member && member.kind === 'runner') {
      // Runner restocks from the market on credit: one unit, at cost.
      const cost = 4;
      if (state.money >= cost) { state.money -= cost; state.spent += cost; state.supplies[key] += 1; }
      else return false;
    } else return false;
  }
  state.supplies[key] -= 1;
  let pay = shop.price;
  if (customer.kind === 'tourist') pay *= 2;
  if (customer.kind === 'regular') {
    const reg = state.regulars[customer.name];
    if (reg) pay = Math.round(pay * (1 + Math.min(0.5, reg.visits * 0.1)));
  }
  state.money += pay;
  state.earned += pay;
  state.earnedToday += pay;
  state.salesToday += 1;
  state.served += 1;
  shop.served += 1;
  shop.earned += pay;
  // Coins fly from the shop to the money counter.
  const plot = state.plots[plotIndex];
  state.coins.push({ x: plot.x + plot.w / 2, y: plot.y + 30, t: 0, pay });
  sfxCoin();
  // Memory: a happy regular comes back tomorrow, brings a friend, pays more.
  if (customer.kind === 'regular' && state.regulars[customer.name]) {
    const reg = state.regulars[customer.name];
    reg.visits += 1;
    reg.happiness = Math.min(5, reg.happiness + 1);
    reg.shop = shop.type;
    if (reg.visits === 3) {
      state.fame += 1;
      log(state, `${customer.name} is now a true regular of the ${def.name} — and brought a friend!`);
      banner(state, `${customer.name} became a regular! Fame +1`, 300);
    }
  }
  if (customer.kind === 'critic') {
    const quality = shop.level + (member ? 1 : 0);
    if (quality >= 3) {
      state.fame += 4;
      state.criticVerdict = 'The critic loved it — fame +4!';
      log(state, 'The critic RAVED about the ' + def.name + '. Fame +4.');
    } else {
      state.fame = Math.max(0, state.fame - 3);
      state.criticVerdict = 'The critic was unimpressed — fame -3.';
      log(state, 'The critic shrugged at the ' + def.name + '. Fame -3.');
    }
    banner(state, state.criticVerdict, 500);
  }
  return true;
}

function walkAway(state, customer, why) {
  customer.state = 'gone';
  state.walkaways += 1;
  if (customer.kind === 'regular' && state.regulars[customer.name]) {
    const reg = state.regulars[customer.name];
    reg.happiness -= 1;
    if (reg.happiness <= 0) sfxSad();
  }
}

export function tick(state) {
  if (state.phase !== 'play') return;
  state.tick += 1;
  state.totalTicks += 1;

  // Spawn walkers through the day; tourists and the critic on their days.
  const rate = spawnRate(state);
  if (state.tick < 820 && state.rng.next() < rate) {
    let kind = 'walker';
    const roll = state.rng.next();
    if (roll < 0.16) kind = 'regular';
    else if (roll < 0.16 + 0.08 && state.fame >= 3) kind = 'tourist';
    spawnCustomer(state, kind);
  }
  if (state.event && state.event.tourists && state.tick === 120) {
    for (let i = 0; i < state.event.tourists; i++) spawnCustomer(state, 'tourist');
  }
  if (state.event && state.event.critic && state.tick === 300) {
    spawnCustomer(state, 'critic');
  }

  // Move customers, queue them, serve them.
  for (const c of state.customers) {
    if (c.state === 'gone') continue;
    if (c.state === 'walk') {
      const target = c.targetPlot < 0 ? pickShopFor(state, c) : c.targetPlot;
      c.targetPlot = target;
      if (target < 0) {
        c.x += c.dir * c.speed * 1.6;
        if (c.x < -30 || c.x > 1310) c.state = 'gone';
        continue;
      }
      const plot = state.plots[target];
      const destX = plot.x + plot.w / 2;
      const doorY = plot.y < 400 ? STREET_TOP + 14 : STREET_BOTTOM - 14;
      const dx = destX - c.x;
      if (Math.abs(dx) > 4) { c.x += Math.sign(dx) * c.speed * 1.8; }
      else if (Math.abs(c.y - doorY) > 4) { c.y += Math.sign(doorY - c.y) * c.speed * 1.4; }
      else {
        const shop = plot.shop;
        if (shop && shop.queue.length < effectiveQueueSlots(state, shop) && !shop.queue.includes(c)) {
          shop.queue.push(c);
          c.state = 'queue';
        } else if (shop) {
          // Queue full: try another shop before giving up.
          c.retries = (c.retries || 0) + 1;
          if (c.retries >= 3) walkAway(state, c, 'full');
          else c.targetPlot = -1;
        } else {
          walkAway(state, c, 'full');
        }
      }
    } else if (c.state === 'queue') {
      c.wait += 1;
      c.patience -= 1;
      if (c.patience <= 0) {
        const shop = shopAt(state, c.targetPlot);
        if (shop) { const i = shop.queue.indexOf(c); if (i >= 0) shop.queue.splice(i, 1); }
        walkAway(state, c, 'impatient');
      }
    }
  }
  state.customers = state.customers.filter((c) => c.state !== 'gone');

  // Each shop serves the head of its queue.
  for (let i = 0; i < state.plots.length; i++) {
    const shop = state.plots[i].shop;
    if (!shop) continue;
    if (shop.serving) {
      shop.serveLeft -= 1;
      if (shop.serveLeft <= 0) {
        const c = shop.serving;
        shop.serving = null;
        if (serveCustomer(state, i, c)) { c.state = 'served'; c.serveFlash = 30; }
        else { walkAway(state, c, 'nostock'); }
      }
    } else if (shop.queue.length > 0) {
      const next = shop.queue[0];
      if (state.supplies[BUILDINGS[shop.type].supply] > 0 || (staffOf(state, shop) && staffOf(state, shop).kind === 'runner')) {
        shop.queue.shift();
        shop.serving = next;
        shop.serveLeft = effectiveServeTicks(state, shop);
        shop.serveTotal = shop.serveLeft;
        next.state = 'served';
      } else {
        // Out of stock: the queue dissolves, unhappy.
        for (const q of shop.queue.splice(0)) walkAway(state, q, 'nostock');
      }
    }
  }
  for (const c of state.customers) {
    if (c.state === 'served' && c.serveFlash !== undefined) {
      c.serveFlash -= 1;
      if (c.serveFlash <= 0) { c.state = 'leave'; }
    } else if (c.state === 'served') { c.state = 'leave'; }
    if (c.state === 'leave') {
      c.x += c.dir * c.speed * 1.6;
      if (c.x < -30 || c.x > 1310) c.state = 'gone';
    }
  }
  state.customers = state.customers.filter((c) => c.state !== 'gone');

  // Coins drift up to the money counter.
  for (const coin of state.coins) coin.t += 1;
  state.coins = state.coins.filter((coin) => coin.t < 40);

  if (state.tick >= 900) endDay(state);
}

// ---- auto-player: plays the game with a simple, deterministic policy ----
// Used by the headless sim test and by the profit-screen staged screenshot.
// Same functions a human clicks: buySupply, buildShop, upgradeShop, hireStaff.
export function autoPlayMorning(state) {
  const needed = {};
  for (const shop of shopsOf(state)) needed[BUILDINGS[shop.type].supply] = true;
  for (const key of Object.keys(needed)) {
    if (state.supplies[key] < 20 && state.money > 150) buySupply(state, key, 4);
  }
  const empty = state.plots.findIndex((p) => !p.shop);
  if (empty >= 0) {
    // Variety first: prefer a shop type the Row does not have yet, so the
    // street shows many kinds; only duplicate once all six exist.
    const have = new Set(shopsOf(state).map((s) => s.type));
    const missing = BUILDING_ORDER.find((t) => !have.has(t));
    const type = missing || BUILDING_ORDER[0];
    if (state.money > BUILDINGS[type].cost + 200) buildShop(state, empty, type);
  }
  for (let i = 0; i < state.plots.length; i++) {
    const shop = state.plots[i].shop;
    if (shop && shop.level === 1 && state.money > 700) upgradeShop(state, i);
  }
  const foodShops = shopsOf(state).filter((s) => ['noodle', 'bakery', 'tea'].includes(s.type)).length;
  if (foodShops >= 2 && state.staff.length === 0 && state.money > 200) hireStaff(state, 'cook');
  if (shopsOf(state).length >= 4 && state.staff.length === 1 && state.money > 200) hireStaff(state, 'clerk');
}

export function autoPlayTo(state, targetDay, targetTick) {
  while (state.phase === 'play' && (state.day < targetDay || (state.day === targetDay && state.tick < targetTick))) {
    if (state.tick === 0) autoPlayMorning(state);
    tick(state);
    if (state.phase !== 'play') break;
  }
}

export function autoPlayFull(state) {
  // Runs the whole 30-day game; returns the finished state.
  while (state.phase === 'play') {
    if (state.tick === 0) autoPlayMorning(state);
    tick(state);
  }
  return state;
}
