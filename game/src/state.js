// state.js — the whole game state in one object, plus every economy action
// the player (or the auto-player) can take: build, upgrade, price, hire,
// buy supplies, and the morning settlement. Pure logic, no drawing.
import {
  BUILDINGS, BUILDING_ORDER, SUPPLIES, STAFF_KINDS, EVENTS,
  baseRent, upgradeCost, serveTicksFor, queueSlotsFor, appealFor,
} from './config.js';
import { makeRng } from './random.js';

export function plotSlots() {
  // 8 plots: 4 above the street, 4 below it. x/y are the TOP-LEFT corner.
  const xs = [58, 368, 678, 988];
  const slots = [];
  for (const x of xs) slots.push({ x, y: 108, w: 264, h: 196 });
  for (const x of xs) slots.push({ x, y: 452, w: 264, h: 196 });
  return slots;
}

export function newGame(seed) {
  const rng = makeRng(seed);
  return {
    seed,
    rng,
    phase: 'title', // title | play | profit | bankrupt
    day: 1,
    tick: 0, // ticks inside the current day
    totalTicks: 0,
    speed: 1,
    paused: false,
    money: 500,
    fame: 0,
    regulars: {}, // name -> { shop, visits, happiness }
    regularsLost: 0,
    regularsKept: 0,
    plots: plotSlots().map((s) => ({ ...s, shop: null })),
    staff: [],
    staffSeq: 0,
    customers: [],
    coins: [],
    supplies: { flour: 0, blooms: 0, leaves: 0, timber: 0, paper: 0 },
    supplyPrices: {}, // per-day overrides (shortage / sale)
    served: 0,
    walkaways: 0,
    earned: 0,
    spent: 0,
    rentPaid: 0,
    wagesPaid: 0,
    salesToday: 0,
    earnedToday: 0,
    ledger: ['Day 1 — The Row opens. $500 in your pocket, 8 empty plots.'],
    event: null,
    eventDone: {},
    selected: null, // plot index
    panel: 'build', // build | market | staff | ledger | events
    banner: '',
    bannerUntil: 0,
    criticVerdict: '',
    muted: false,
    profit: null, // filled when the run ends
  };
}

export function log(state, text) {
  state.ledger.push(`Day ${state.day} — ${text}`);
  if (state.ledger.length > 40) state.ledger.shift();
}

export function banner(state, text, ticks = 420) {
  state.banner = text;
  state.bannerUntil = state.totalTicks + ticks;
}

export function shopsOf(state) {
  return state.plots.filter((p) => p.shop).map((p) => p.shop);
}

export function shopAt(state, plotIndex) {
  return state.plots[plotIndex] ? state.plots[plotIndex].shop : null;
}

export function supplyPrice(state, key) {
  const base = SUPPLIES[key].unit;
  if (state.supplyPrices[key]) return state.supplyPrices[key];
  return base;
}

export function buySupply(state, key, packs) {
  const pack = SUPPLIES[key].pack;
  const cost = supplyPrice(state, key) * pack * packs;
  if (state.money < cost) return false;
  state.money -= cost;
  state.spent += cost;
  state.supplies[key] += pack * packs;
  log(state, `Bought ${pack * packs} ${SUPPLIES[key].name} for $${cost}.`);
  return true;
}

export function buildShop(state, plotIndex, type) {
  const plot = state.plots[plotIndex];
  if (!plot || plot.shop) return false;
  const def = BUILDINGS[type];
  if (state.money < def.cost) return false;
  state.money -= def.cost;
  state.spent += def.cost;
  plot.shop = {
    type,
    level: 1,
    price: def.basePrice,
    staff: null, // staff id
    served: 0,
    earned: 0,
    queue: [],
    serving: null,
    serveLeft: 0,
  };
  log(state, `Built a ${def.name} for $${def.cost}.`);
  return true;
}

export function upgradeShop(state, plotIndex) {
  const shop = shopAt(state, plotIndex);
  if (!shop || shop.level >= 3) return false;
  const cost = upgradeCost(shop.type, shop.level + 1);
  if (state.money < cost) return false;
  state.money -= cost;
  state.spent += cost;
  shop.level += 1;
  log(state, `${BUILDINGS[shop.type].name} upgraded to Lv${shop.level} for $${cost}.`);
  return true;
}

export function setPrice(state, plotIndex, delta) {
  const shop = shopAt(state, plotIndex);
  if (!shop) return;
  const def = BUILDINGS[shop.type];
  shop.price = Math.max(2, Math.min(def.basePrice + 8, shop.price + delta));
}

export function hireStaff(state, kind) {
  if (state.staff.length >= 6) return false;
  const def = STAFF_KINDS[kind];
  if (state.money < def.wage * 2) return false; // signing cost = 2 days' wage
  state.money -= def.wage * 2;
  state.spent += def.wage * 2;
  const id = ++state.staffSeq;
  state.staff.push({ id, kind, name: state.rng.pick(['Mira', 'Bimo', 'Sari', 'Dedi', 'Laras', 'Agus', 'Rina', 'Joko']) + ' #' + id, assigned: null });
  log(state, `Hired a ${def.name} ($${def.wage}/day).`);
  return true;
}

export function assignStaff(state, staffId, plotIndex) {
  const member = state.staff.find((s) => s.id === staffId);
  const shop = shopAt(state, plotIndex);
  if (!member || !shop) return false;
  for (const p of state.plots) if (p.shop && p.shop.staff === staffId) p.shop.staff = null;
  shop.staff = staffId;
  member.assigned = plotIndex;
  return true;
}

export function staffOf(state, shop) {
  if (!shop || !shop.staff) return null;
  return state.staff.find((s) => s.id === shop.staff) || null;
}

export function effectiveServeTicks(state, shop) {
  let t = serveTicksFor(shop.type, shop.level);
  const member = staffOf(state, shop);
  if (member) {
    if (member.kind === 'cook' && (shop.type === 'noodle' || shop.type === 'bakery' || shop.type === 'tea')) t = Math.round(t * 0.6);
    if (member.kind === 'clerk') t = Math.round(t * 0.8);
  }
  if (state.event && state.event.slowHalf && state.tick < 450) t *= 2;
  return t;
}

export function effectiveQueueSlots(state, shop) {
  let n = queueSlotsFor(shop.level);
  const member = staffOf(state, shop);
  if (member && member.kind === 'clerk') n += 1;
  return n;
}

// Morning settlement: rent, wages, the day's event, supply prices.
export function startDay(state) {
  state.event = EVENTS[state.day] || null;
  state.supplyPrices = {};
  if (state.event) {
    if (state.event.flourDouble) state.supplyPrices.flour = SUPPLIES.flour.unit * 2;
    if (state.event.halfPrice) {
      for (const k of Object.keys(SUPPLIES)) state.supplyPrices[k] = Math.max(1, Math.floor(SUPPLIES[k].unit / 2));
    }
    log(state, `${state.event.name}: ${state.event.text}`);
    banner(state, `${state.event.name} — ${state.event.text}`, 600);
  }
  const rent = baseRent(state.fame) + (state.event && state.event.rentExtra ? state.event.rentExtra : 0);
  state.money -= rent;
  state.rentPaid += rent;
  state.spent += rent;
  const wages = state.staff.reduce((s, m) => s + STAFF_KINDS[m.kind].wage, 0);
  state.money -= wages;
  state.wagesPaid += wages;
  state.spent += wages;
  // Regulars decide whether to come back today.
  for (const name of Object.keys(state.regulars)) {
    const r = state.regulars[name];
    if (r.happiness <= 0) {
      delete state.regulars[name];
      state.regularsLost += 1;
      log(state, `${name} drifted away from the ${BUILDINGS[r.shop].name} for good.`);
    }
  }
  state.salesToday = 0;
  state.earnedToday = 0;
  state.tick = 0;
  if (state.money < 0 && shopsOf(state).length === 0) endRun(state, 'bankrupt');
}

export function endDay(state) {
  if (state.day >= 30) { endRun(state, 'profit'); return; }
  state.day += 1;
  startDay(state);
}

export function endRun(state, how) {
  state.phase = how === 'bankrupt' ? 'bankrupt' : 'profit';
  state.profit = {
    money: state.money,
    earned: state.earned,
    spent: state.spent,
    rentPaid: state.rentPaid,
    wagesPaid: state.wagesPaid,
    served: state.served,
    regularsKept: Object.keys(state.regulars).length,
    regularsLost: state.regularsLost,
    shops: shopsOf(state).length,
    days: state.day,
  };
  if (how === 'bankrupt') log(state, 'Bankrupt — the Row goes dark.');
  else log(state, `Day 30 done. Final tally: $${state.money}.`);
}

export function nextEventText(state) {
  for (let d = state.day + 1; d <= 30; d++) {
    if (EVENTS[d]) return `Day ${d}: ${EVENTS[d].name}`;
  }
  return 'No more events — finish strong.';
}

export function buildingTypes() { return BUILDING_ORDER; }
