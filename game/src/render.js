// render.js — every pixel of Regulars' Row, drawn on one canvas.
// One file, one job: given the state, paint the current frame and record
// the clickable rects for input.js. No game logic lives here.
import { BUILDINGS, BUILDING_ORDER, SUPPLIES, STAFF_KINDS, STAFF_ORDER, EVENTS, fameRank, upgradeCost, appealFor } from './config.js';
import { shopsOf, staffOf, nextEventText, supplyPrice, effectiveQueueSlots } from './state.js';

export const W = 1280;
export const H = 800;
export const PANEL_Y = 656;

const INK = '#2b2118';
const CREAM = '#f7ead2';
const PANEL = '#fff6e3';
const STREET = '#8d7b68';
const GRASS = '#7fae7a';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, weight, align) {
  ctx.fillStyle = color;
  ctx.font = `${weight || 'bold'} ${size}px sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function button(ctx, state, id, x, y, w, h, label, enabled, bg) {
  ctx.fillStyle = enabled ? (bg || '#2e7d32') : '#9a938a';
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 15, '#fff', 'bold', 'center');
  state._buttons.push({ id, x, y, w, h, enabled: !!enabled });
}

function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }

export function render(ctx, state) {
  state._buttons = [];
  ctx.clearRect(0, 0, W, H);
  if (state.phase === 'title') {
    drawStreetScene(ctx, state);
    drawTitle(ctx, state);
    return;
  }
  drawStreetScene(ctx, state);
  drawHud(ctx, state);
  drawPanel(ctx, state);
  if (state.banner && state.totalTicks < state.bannerUntil) drawBanner(ctx, state);
  if (state.phase === 'profit' || state.phase === 'bankrupt') drawProfit(ctx, state);
}

function drawStreetScene(ctx, state) {
  // Sky + ground.
  const sky = ctx.createLinearGradient(0, 0, 0, 340);
  sky.addColorStop(0, '#ffd9a0');
  sky.addColorStop(1, '#ffeecf');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, PANEL_Y);
  // Distant rooftops for depth.
  ctx.fillStyle = '#e8b98a';
  for (let i = 0; i < 9; i++) {
    const x = i * 150 + 20;
    ctx.beginPath();
    ctx.moveTo(x, 120); ctx.lineTo(x + 55, 70); ctx.lineTo(x + 110, 120); ctx.closePath();
    ctx.fill();
    ctx.fillRect(x + 8, 120, 94, 26);
  }
  // Grass verges.
  ctx.fillStyle = GRASS;
  ctx.fillRect(0, 300, W, 24);
  ctx.fillRect(0, 428, W, 24);
  // Street.
  ctx.fillStyle = STREET;
  ctx.fillRect(0, 324, W, 104);
  ctx.fillStyle = '#f7ead2';
  for (let x = 20; x < W; x += 90) ctx.fillRect(x, 372, 46, 5);
  // Plots.
  for (let i = 0; i < state.plots.length; i++) drawPlot(ctx, state, i);
  // Customers on the street.
  for (const c of state.customers) drawCustomer(ctx, state, c);
  // Coins flying to the till.
  for (const coin of state.coins) {
    const p = coin.t / 40;
    const x = coin.x + (1120 - coin.x) * p;
    const y = coin.y - 260 * p - 40 * Math.sin(p * Math.PI);
    ctx.fillStyle = '#f1c40f';
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b7950b'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '$', x, y + 1, 11, '#7d6608', 'bold', 'center');
  }
  // Clock: sun arc across the day.
  const dayP = state.phase === 'play' ? state.tick / 900 : 0.5;
  const sunX = 90 + dayP * 1100;
  const sunY = 92 - Math.sin(dayP * Math.PI) * 46;
  ctx.fillStyle = '#f9c74f';
  ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e07b39'; ctx.lineWidth = 3; ctx.stroke();
}

function drawPlot(ctx, state, i) {
  const plot = state.plots[i];
  const sel = state.selected === i;
  ctx.save();
  if (sel) {
    ctx.strokeStyle = '#e67e22';
    ctx.lineWidth = 4;
    rr(ctx, plot.x - 8, plot.y - 8, plot.w + 16, plot.h + 16, 12);
    ctx.stroke();
  }
  if (!plot.shop) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, plot.x, plot.y, plot.w, plot.h, 12);
    ctx.fill();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = '#8d7b68';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'EMPTY PLOT', plot.x + plot.w / 2, plot.y + plot.h / 2 - 14, 20, '#6b5d4f', 'bold', 'center');
    text(ctx, 'click to build', plot.x + plot.w / 2, plot.y + plot.h / 2 + 16, 14, '#8d7b68', 'bold', 'center');
    return;
  }
  drawShop(ctx, state, i, plot);
  ctx.restore();
}

function drawShop(ctx, state, i, plot) {
  const shop = plot.shop;
  const def = BUILDINGS[shop.type];
  const x = plot.x, y = plot.y, w = plot.w, h = plot.h;
  // Building body.
  ctx.fillStyle = def.color;
  rr(ctx, x + 12, y + 46, w - 24, h - 46, 8);
  ctx.fill();
  // Roof.
  ctx.fillStyle = def.roof;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 52); ctx.lineTo(x + w / 2, y + 6); ctx.lineTo(x + w - 2, y + 52);
  ctx.closePath(); ctx.fill();
  // Awning stripes.
  for (let s = 0; s < 6; s++) {
    ctx.fillStyle = s % 2 ? '#fff6e3' : def.roof;
    ctx.fillRect(x + 16 + s * 38, y + 92, 38, 18);
  }
  // Sign board with the product.
  ctx.fillStyle = '#2b2118';
  rr(ctx, x + 30, y + 118, w - 60, 34, 6);
  ctx.fill();
  text(ctx, def.short, x + w / 2, y + 136, 19, '#ffe9a8', 'bold', 'center');
  // Door + window.
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(x + w / 2 - 18, y + h - 34, 36, 34);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(x + 22, y + h - 40, 34, 26);
  ctx.fillRect(x + w - 56, y + h - 40, 34, 26);
  // Level stars.
  for (let s = 0; s < shop.level; s++) {
    text(ctx, '★', x + 24 + s * 22, y + 26, 18, '#f1c40f', 'bold', 'left');
  }
  // Price tag.
  ctx.fillStyle = '#fff6e3';
  rr(ctx, x + w - 66, y + 12, 58, 26, 6);
  ctx.fill();
  text(ctx, money(shop.price), x + w - 37, y + 26, 14, INK, 'bold', 'center');
  // Stock warning.
  const stock = state.supplies[def.supply];
  if (stock <= 0) {
    ctx.fillStyle = '#c0392b';
    rr(ctx, x + 8, y + h - 30, 92, 24, 6);
    ctx.fill();
    text(ctx, 'NO STOCK!', x + 54, y + h - 17, 13, '#fff', 'bold', 'center');
  }
  // Serving progress bar.
  if (shop.serving) {
    const total = shop.serveTotal || 100;
    const p = 1 - shop.serveLeft / total;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + 16, y + h - 12, w - 32, 8);
    ctx.fillStyle = '#2ecc71';
    ctx.fillRect(x + 16, y + h - 12, (w - 32) * Math.max(0, Math.min(1, p)), 8);
  }
  // Queue: little figures waiting at the door.
  shop.queue.forEach((c, qi) => {
    const qx = x + 30 + qi * 26;
    const qy = plot.y < 400 ? y + h + 14 : y - 18;
    drawPerson(ctx, qx, qy, c, state.totalTicks);
  });
  // Staff badge.
  const member = staffOf(state, shop);
  if (member) {
    ctx.fillStyle = '#2b2118';
    rr(ctx, x + 8, y + 52, 96, 22, 6);
    ctx.fill();
    text(ctx, member.kind.toUpperCase(), x + 56, y + 64, 12, '#ffe9a8', 'bold', 'center');
  }
}

function drawPerson(ctx, x, y, c, t) {
  const kindColor = { walker: '#5d6d7e', regular: '#e67e22', tourist: '#8e44ad', critic: '#b7950b' }[c.kind] || '#5d6d7e';
  const bob = Math.sin((t + c.bob * 10) / 9) * 1.5;
  ctx.fillStyle = kindColor;
  ctx.beginPath(); ctx.arc(x, y - 14 + bob, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(x - 7, y - 7 + bob, 14, 16);
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(x - 7, y + 9 + bob, 5, 6);
  ctx.fillRect(x + 2, y + 9 + bob, 5, 6);
  if (c.kind === 'regular') text(ctx, '★', x, y - 28 + bob, 13, '#f1c40f', 'bold', 'center');
  if (c.kind === 'critic') text(ctx, '✎', x, y - 28 + bob, 13, '#fff', 'bold', 'center');
  if (c.kind === 'tourist') text(ctx, '◉', x, y - 28 + bob, 12, '#fff', 'bold', 'center');
  if (c.state === 'queue') {
    const p = Math.max(0, c.patience / 420);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x - 12, y - 40, 24, 4);
    ctx.fillStyle = p > 0.4 ? '#2ecc71' : '#e74c3c';
    ctx.fillRect(x - 12, y - 40, 24 * p, 4);
  }
}

function drawCustomer(ctx, state, c) {
  drawPerson(ctx, c.x, c.y, c, state.totalTicks);
  if (c.state === 'walk' && c.targetPlot >= 0) {
    // A faint thought bubble: what they want.
    const shop = state.plots[c.targetPlot].shop;
    if (shop) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(c.x + 16, c.y - 34, 10, 0, Math.PI * 2); ctx.fill();
      text(ctx, BUILDINGS[shop.type].short[0], c.x + 16, c.y - 33, 11, INK, 'bold', 'center');
    }
  }
}

function drawHud(ctx, state) {
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(0, 0, W, 64);
  text(ctx, "REGULARS' ROW", 18, 33, 24, '#ffe9a8', 'bold', 'left');
  // Money.
  ctx.fillStyle = '#f1c40f';
  rr(ctx, 250, 12, 190, 40, 8); ctx.fill();
  text(ctx, money(state.money), 345, 33, 22, '#2b2118', 'bold', 'center');
  // Day + clock.
  ctx.fillStyle = '#fff6e3';
  rr(ctx, 452, 12, 210, 40, 8); ctx.fill();
  text(ctx, `Day ${state.day}/30`, 480, 33, 20, INK, 'bold', 'left');
  const dayP = state.tick / 900;
  ctx.fillStyle = '#d5c9ae';
  ctx.fillRect(580, 26, 66, 12);
  ctx.fillStyle = '#e67e22';
  ctx.fillRect(580, 26, 66 * dayP, 12);
  // Fame.
  const stars = '★'.repeat(Math.min(5, state.fame));
  text(ctx, `Fame ${state.fame} ${stars}`, 690, 33, 18, '#f1c40f', 'bold', 'left');
  // Rent + served.
  text(ctx, `Rent $${20 + state.fame}/day`, 880, 24, 15, '#f7ead2', 'bold', 'left');
  text(ctx, `Served ${state.served} · Regulars ${Object.keys(state.regulars).length}`, 880, 44, 15, '#f7ead2', 'bold', 'left');
  // Speed + pause.
  const speeds = ['▶', '▶▶', '▶▶▶'];
  text(ctx, state.paused ? '❚❚ PAUSED' : speeds[state.speed - 1] || '▶', 1180, 33, 18, '#fff', 'bold', 'left');
}

function drawBanner(ctx, state) {
  const w = Math.min(900, 40 + state.banner.length * 8.4);
  ctx.fillStyle = 'rgba(43,33,24,0.92)';
  rr(ctx, (W - w) / 2, 76, w, 40, 10);
  ctx.fill();
  text(ctx, state.banner, W / 2, 97, 16, '#ffe9a8', 'bold', 'center');
}

function drawPanel(ctx, state) {
  ctx.fillStyle = PANEL;
  ctx.fillRect(0, PANEL_Y, W, H - PANEL_Y);
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(0, PANEL_Y, W, 3);
  // Tabs.
  const tabs = [['build', 'BUILD'], ['market', 'MARKET'], ['staff', 'STAFF'], ['ledger', 'LEDGER'], ['events', 'EVENTS']];
  tabs.forEach(([id, label], i) => {
    const x = 16 + i * 128;
    const active = state.panel === id;
    ctx.fillStyle = active ? '#2e7d32' : '#d5c9ae';
    rr(ctx, x, PANEL_Y + 12, 116, 32, 8);
    ctx.fill();
    text(ctx, label, x + 58, PANEL_Y + 29, 15, active ? '#fff' : INK, 'bold', 'center');
    state._buttons.push({ id: 'tab:' + id, x, y: PANEL_Y + 12, w: 116, h: 32, enabled: true });
  });
  // Right-hand summary: today's takings, stock, next event, help.
  text(ctx, `Today: ${money(state.earnedToday)} · ${state.salesToday} sales`, 700, PANEL_Y + 24, 15, INK, 'bold', 'left');
  const stockBits = Object.keys(SUPPLIES).map((k) => `${SUPPLIES[k].name.split(' ')[0]} ${state.supplies[k]}`).join(' · ');
  text(ctx, 'Stock: ' + stockBits, 700, PANEL_Y + 46, 12, '#6b5d4f', 'bold', 'left');
  text(ctx, 'Next: ' + nextEventText(state), 700, PANEL_Y + 66, 12, '#6b5d4f', 'bold', 'left');
  text(ctx, 'Space pause · 1/2/3 speed · N end day', 1050, PANEL_Y + 24, 11, '#6b5d4f', 'bold', 'left');
  text(ctx, 'Click a plot to build, a shop to upgrade', 1050, PANEL_Y + 46, 11, '#6b5d4f', 'bold', 'left');

  if (state.panel === 'build') drawBuildPanel(ctx, state);
  else if (state.panel === 'market') drawMarketPanel(ctx, state);
  else if (state.panel === 'staff') drawStaffPanel(ctx, state);
  else if (state.panel === 'ledger') drawLedgerPanel(ctx, state);
  else drawEventsPanel(ctx, state);
}

function drawBuildPanel(ctx, state) {
  const sel = state.selected;
  const shop = sel !== null ? state.plots[sel].shop : null;
  if (shop) {
    const def = BUILDINGS[shop.type];
    const x = 16;
    text(ctx, `${def.name} — Lv${shop.level} · ${def.blurb}`, x, PANEL_Y + 62, 17, INK, 'bold', 'left');
    text(ctx, `Sells ${def.product} for ${money(shop.price)} · needs ${SUPPLIES[def.supply].name} (${state.supplies[def.supply]} in stock) · served ${shop.served} · earned ${money(shop.earned)}`, x, PANEL_Y + 84, 14, '#6b5d4f', 'bold', 'left');
    text(ctx, `Appeal ${appealFor(shop.type, shop.level)} · queue ${shop.queue.length}/${effectiveQueueSlots(state, shop)} · regulars remember this shop`, x, PANEL_Y + 102, 14, '#6b5d4f', 'bold', 'left');
    if (shop.level < 3) {
      const cost = upgradeCost(shop.type, shop.level + 1);
      button(ctx, state, 'upgrade', x, PANEL_Y + 110, 190, 30, `Upgrade to Lv${shop.level + 1} — ${money(cost)}`, state.money >= cost);
    } else {
      text(ctx, 'Fully upgraded — a Row landmark!', x, PANEL_Y + 126, 15, '#2e7d32', 'bold', 'left');
    }
    button(ctx, state, 'price-down', x + 210, PANEL_Y + 110, 44, 30, '−$1', shop.price > 2, '#8d7b68');
    button(ctx, state, 'price-up', x + 262, PANEL_Y + 110, 44, 30, '+$1', true, '#8d7b68');
    text(ctx, `Price ${money(shop.price)} — high prices earn more but regulars cool off`, x + 320, PANEL_Y + 126, 13, '#6b5d4f', 'bold', 'left');
    return;
  }
  // Build menu: six building cards with costs.
  const hint = sel === null ? 'Pick an empty plot first — then choose what to build.' : `Building on plot ${sel + 1} — pick a shop:`;
  text(ctx, hint, 16, PANEL_Y + 66, 15, INK, 'bold', 'left');
  BUILDING_ORDER.forEach((type, i) => {
    const def = BUILDINGS[type];
    const x = 16 + i * 208;
    const y = PANEL_Y + 78;
    ctx.fillStyle = '#fff';
    rr(ctx, x, y, 196, 58, 8);
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = def.color;
    ctx.fillRect(x, y, 10, 58);
    text(ctx, def.name, x + 20, y + 14, 15, INK, 'bold', 'left');
    text(ctx, `${def.product} · ${SUPPLIES[def.supply].name}`, x + 20, y + 32, 12, '#6b5d4f', 'bold', 'left');
    text(ctx, money(def.cost), x + 20, y + 48, 15, def.cost <= state.money ? '#2e7d32' : '#c0392b', 'bold', 'left');
    state._buttons.push({ id: 'build:' + type, x, y, w: 196, h: 58, enabled: sel !== null && state.money >= def.cost });
  });
}

function drawMarketPanel(ctx, state) {
  text(ctx, 'Morning market — buy supplies, or shops stand empty and regulars walk away.', 16, PANEL_Y + 66, 15, INK, 'bold', 'left');
  Object.keys(SUPPLIES).forEach((key, i) => {
    const s = SUPPLIES[key];
    const x = 16 + i * 248;
    const y = PANEL_Y + 78;
    ctx.fillStyle = '#fff';
    rr(ctx, x, y, 236, 58, 8);
    ctx.fill();
    ctx.strokeStyle = '#8d7b68';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, `${s.name} — ${money(supplyPrice(state, key))} each`, x + 12, y + 14, 14, INK, 'bold', 'left');
    text(ctx, `In stock: ${state.supplies[key]}`, x + 12, y + 32, 13, state.supplies[key] === 0 ? '#c0392b' : '#6b5d4f', 'bold', 'left');
    button(ctx, state, 'buy:' + key + ':1', x + 12, y + 40, 100, 16, 'Buy ×5', state.money >= supplyPrice(state, key) * 5, '#2e7d32');
    button(ctx, state, 'buy:' + key + ':2', x + 120, y + 40, 100, 16, 'Buy ×10', state.money >= supplyPrice(state, key) * 10, '#2e7d32');
  });
}

function drawStaffPanel(ctx, state) {
  text(ctx, 'Staff keep the Row moving — a cook speeds food shops, a clerk holds longer queues, a runner never lets a shop run dry.', 16, PANEL_Y + 66, 14, INK, 'bold', 'left');
  STAFF_ORDER.forEach((kind, i) => {
    const def = STAFF_KINDS[kind];
    const x = 16 + i * 260;
    const y = PANEL_Y + 86;
    ctx.fillStyle = '#fff';
    rr(ctx, x, y, 248, 50, 8);
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, `${def.name} — $${def.wage}/day`, x + 12, y + 14, 14, INK, 'bold', 'left');
    text(ctx, def.blurb, x + 12, y + 32, 11, '#6b5d4f', 'bold', 'left');
    button(ctx, state, 'hire:' + kind, x + 150, y + 8, 88, 34, 'Hire', state.staff.length < 6 && state.money >= def.wage * 2, def.color);
  });
  if (state.staff.length > 0) {
    text(ctx, 'Your crew — click ASSIGN, then a shop, to post them there:', 16, PANEL_Y + 148, 13, INK, 'bold', 'left');
    state.staff.forEach((m, i) => {
      const x = 16 + i * 200;
      text(ctx, `${m.name} · ${STAFF_KINDS[m.kind].name} · ${m.assigned === null ? 'unassigned' : 'plot ' + (m.assigned + 1)}`, x, PANEL_Y + 168, 12, INK, 'bold', 'left');
    });
  }
}

function drawLedgerPanel(ctx, state) {
  text(ctx, `Ledger — earned ${money(state.earned)} · spent ${money(state.spent)} · rent paid ${money(state.rentPaid)} · wages ${money(state.wagesPaid)}`, 16, PANEL_Y + 66, 14, INK, 'bold', 'left');
  const lines = state.ledger.slice(-4);
  lines.forEach((line, i) => text(ctx, line, 16, PANEL_Y + 92 + i * 18, 13, '#6b5d4f', 'bold', 'left'));
}

function drawEventsPanel(ctx, state) {
  text(ctx, 'The month ahead — plan around it: a bad day you could see coming is a bad day you chose.', 16, PANEL_Y + 66, 14, INK, 'bold', 'left');
  const days = Object.keys(EVENTS).map(Number).sort((a, b) => a - b);
  days.forEach((d, i) => {
    const x = 16 + (i % 6) * 208;
    const y = PANEL_Y + 82 + Math.floor(i / 6) * 30;
    const past = d < state.day;
    ctx.fillStyle = d === state.day ? '#ffe9a8' : '#fff';
    rr(ctx, x, y, 196, 24, 6);
    ctx.fill();
    text(ctx, `Day ${d}: ${EVENTS[d].name}`, x + 8, y + 13, 12, past ? '#9a938a' : INK, 'bold', 'left');
  });
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(43,33,24,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2b2118';
  rr(ctx, 190, 120, 900, 480, 18);
  ctx.fill();
  ctx.strokeStyle = '#f1c40f';
  ctx.lineWidth = 4;
  ctx.stroke();
  text(ctx, "REGULARS' ROW", 640, 190, 64, '#ffe9a8', 'bold', 'center');
  text(ctx, 'A TYCOON GAME ABOUT THE PEOPLE WHO COME BACK', 640, 238, 18, '#f1c40f', 'bold', 'center');
  text(ctx, 'Every shop remembers its regulars — a happy regular returns', 640, 300, 20, '#fff6e3', 'bold', 'center');
  text(ctx, 'every day, brings a friend, and pays more each visit.', 640, 330, 20, '#fff6e3', 'bold', 'center');
  text(ctx, 'Ignore them and they drift away for good.', 640, 360, 20, '#fff6e3', 'bold', 'center');
  text(ctx, '6 shops · 30 days · 4 kinds of customer · rent rises with your fame', 640, 410, 16, '#d5c9ae', 'bold', 'center');
  const pulse = 0.6 + 0.4 * Math.sin(state.totalTicks / 18);
  ctx.fillStyle = `rgba(241,196,15,${pulse.toFixed(2)})`;
  rr(ctx, 490, 440, 300, 52, 10);
  ctx.fill();
  text(ctx, 'CLICK TO OPEN THE ROW', 640, 467, 20, '#2b2118', 'bold', 'center');
  text(ctx, 'Mouse: build, price, hire · Space: pause · 1/2/3: speed · N: end day', 640, 530, 14, '#d5c9ae', 'bold', 'center');
  text(ctx, 'An original game — no borrowed names, art or music.', 640, 560, 13, '#9a938a', 'bold', 'center');
}

function drawProfit(ctx, state) {
  const p = state.profit || { money: state.money, earned: state.earned, spent: state.spent, rentPaid: state.rentPaid, wagesPaid: state.wagesPaid, served: state.served, regularsKept: Object.keys(state.regulars).length, regularsLost: state.regularsLost, shops: shopsOf(state).length, days: state.day };
  const bankrupt = state.phase === 'bankrupt';
  ctx.fillStyle = 'rgba(43,33,24,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff6e3';
  rr(ctx, 240, 90, 800, 560, 18);
  ctx.fill();
  ctx.strokeStyle = bankrupt ? '#c0392b' : '#2e7d32';
  ctx.lineWidth = 5;
  ctx.stroke();
  text(ctx, bankrupt ? 'BANKRUPT — THE ROW GOES DARK' : 'DAY 30 — THE FINAL LEDGER', 640, 140, 30, bankrupt ? '#c0392b' : INK, 'bold', 'center');
  text(ctx, bankrupt ? 'The money ran out and the shops stood empty.' : 'Thirty days of regulars, rent and hard choices.', 640, 176, 16, '#6b5d4f', 'bold', 'center');
  const rows = [
    ['Final money', money(p.money)],
    ['Total earned from customers', money(p.earned)],
    ['Total spent (builds, supplies, upgrades)', money(p.spent)],
    ['Rent paid over the month', money(p.rentPaid)],
    ['Wages paid', money(p.wagesPaid)],
    ['Customers served', String(p.served)],
    ['Regulars kept / lost', `${p.regularsKept} / ${p.regularsLost}`],
    ['Shops standing', String(p.shops)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 220 + i * 34;
    if (i % 2 === 0) { ctx.fillStyle = '#f2e7cd'; ctx.fillRect(280, y - 16, 720, 32); }
    text(ctx, label, 300, y, 17, INK, 'bold', 'left');
    text(ctx, value, 980, y, 17, INK, 'bold', 'right');
  });
  const rank = fameRank(p.money);
  text(ctx, bankrupt ? 'Rank: CLOSED DOWN' : `Your rank: ${rank}`, 640, 520, 24, bankrupt ? '#c0392b' : '#2e7d32', 'bold', 'center');
  text(ctx, bankrupt ? 'Start again — the regulars are waiting.' : 'The regulars will be back tomorrow. Press R to play again.', 640, 560, 16, '#6b5d4f', 'bold', 'center');
  text(ctx, 'PROFIT: ' + money(p.earned - p.spent), 640, 600, 20, INK, 'bold', 'center');
}
