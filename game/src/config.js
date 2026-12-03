// config.js — every number that defines Regulars' Row: buildings, supplies,
// customers, staff, events and the economy. One file, one job: the tuning.
export const GAME_NAME = "Regulars' Row";
export const START_MONEY = 500;
export const LAST_DAY = 30;
export const DAY_TICKS = 900; // 15 s of play per day at speed 1
export const PLOT_COUNT = 8;
export const MAX_STAFF = 6;
export const WIN_MONEY = 3000;

export const SUPPLIES = {
  flour: { name: 'Flour', unit: 2, pack: 5, color: '#e8dcc0' },
  blooms: { name: 'Blooms', unit: 3, pack: 5, color: '#f2a7c3' },
  leaves: { name: 'Tea Leaves', unit: 3, pack: 5, color: '#7fb069' },
  timber: { name: 'Timber', unit: 4, pack: 5, color: '#b08954' },
  paper: { name: 'Paper', unit: 4, pack: 5, color: '#f4f1de' },
};

export const BUILDINGS = {
  noodle: {
    name: 'Noodle Stall', short: 'NOODLES', cost: 120, color: '#c0392b', roof: '#e74c3c',
    supply: 'flour', product: 'Noodles', basePrice: 7, serveTicks: 70, appeal: 3,
    blurb: 'Slurpy, fast, cheap',
  },
  flower: {
    name: 'Flower Cart', short: 'FLOWERS', cost: 150, color: '#c2185b', roof: '#ec407a',
    supply: 'blooms', product: 'Bouquets', basePrice: 10, serveTicks: 80, appeal: 3,
    blurb: 'Fresh-cut every dawn',
  },
  bakery: {
    name: 'Bakery', short: 'BAKERY', cost: 220, color: '#b45309', roof: '#f59e0b',
    supply: 'flour', product: 'Loaves', basePrice: 9, serveTicks: 85, appeal: 4,
    blurb: 'Warm loaves, warm hearts',
  },
  tea: {
    name: 'Tea House', short: 'TEA HOUSE', cost: 300, color: '#2e7d32', roof: '#66bb6a',
    supply: 'leaves', product: 'Tea', basePrice: 11, serveTicks: 95, appeal: 5,
    blurb: 'Slow tea, long talks',
  },
  toy: {
    name: 'Toy Kiosk', short: 'TOYS', cost: 360, color: '#1565c0', roof: '#42a5f5',
    supply: 'timber', product: 'Toys', basePrice: 15, serveTicks: 100, appeal: 5,
    blurb: 'Wooden wonders',
  },
  book: {
    name: 'Book Nook', short: 'BOOKS', cost: 450, color: '#5e35b1', roof: '#9575cd',
    supply: 'paper', product: 'Books', basePrice: 18, serveTicks: 110, appeal: 6,
    blurb: 'Stories by the pound',
  },
};
export const BUILDING_ORDER = ['noodle', 'flower', 'bakery', 'tea', 'toy', 'book'];

export function upgradeCost(type, level) {
  // level is the level being bought (2 or 3)
  const base = BUILDINGS[type].cost;
  return level === 2 ? Math.round(base * 0.6) : Math.round(base * 1.0);
}
export function serveTicksFor(type, level) {
  return Math.round(BUILDINGS[type].serveTicks * (1 - 0.15 * (level - 1)));
}
export function queueSlotsFor(level) { return 3 + level; }
export function appealFor(type, level) { return BUILDINGS[type].appeal + (level - 1); }

export const CUSTOMER_KINDS = {
  walker: { name: 'Walker', pay: 1.0, patience: 380, color: '#5d6d7e', weight: 62 },
  regular: { name: 'Regular', pay: 1.0, patience: 420, color: '#e67e22', weight: 22 },
  tourist: { name: 'Tourist', pay: 2.0, patience: 200, color: '#8e44ad', weight: 11 },
  critic: { name: 'Critic', pay: 1.0, patience: 500, color: '#b7950b', weight: 5 },
};

export const NAMES = [
  'Mira', 'Bimo', 'Sari', 'Dedi', 'Laras', 'Agus', 'Rina', 'Joko', 'Dewi', 'Fajar',
  'Nina', 'Rudi', 'Ayu', 'Tono', 'Lina', 'Eko', 'Putri', 'Budi', 'Sinta', 'Rian',
  'Wulan', 'Hendra', 'Ratna', 'Yoga', 'Dian', 'Arif', 'Mega', 'Ilham', 'Tari', 'Gilang',
  'Fitri', 'Andi', 'Salsa', 'Rizal', 'Nadia', 'Dimas', 'Kirana', 'Bagas', 'Anisa', 'Raka',
];

export const STAFF_KINDS = {
  cook: { name: 'Cook', wage: 8, blurb: 'Food shops serve 40% faster', color: '#d35400' },
  clerk: { name: 'Clerk', wage: 6, blurb: '+1 queue slot, 20% faster service', color: '#2471a3' },
  runner: { name: 'Runner', wage: 7, blurb: 'Restocks the shop, never runs dry', color: '#1e8449' },
};
export const STAFF_ORDER = ['cook', 'clerk', 'runner'];

export const EVENTS = {
  3: { name: 'Rainy Day', text: 'Rain keeps walkers home, but tea sells twice as fast.', walkers: 0.5, teaBoost: 2 },
  5: { name: 'Tourist Bus', text: 'A tour bus parks at the end of the Row — tourists everywhere!', tourists: 8 },
  7: { name: 'Food Critic', text: 'The city critic visits your best shop today. Quality decides your fame.', critic: true },
  9: { name: 'Flour Shortage', text: 'The mill is short — flour costs double today.', flourDouble: true },
  12: { name: 'Street Festival', text: 'Bunting, drums, twice the foot traffic — and rent is up $10.', walkers: 2, rentExtra: 10 },
  15: { name: 'Power Cut', text: 'The grid stutters — every shop serves at half speed until noon.', slowHalf: true },
  18: { name: 'Rainy Day', text: 'Rain again. Tea houses fill up; the street empties.', walkers: 0.5, teaBoost: 2 },
  21: { name: 'Food Critic Returns', text: 'The critic is back, notebook in hand. Regulars hold their breath.', critic: true },
  23: { name: 'Tourist Bus', text: 'Another tour bus — cameras out, wallets open.', tourists: 8 },
  26: { name: 'Supply Sale', text: 'The market clears stock — every supply half price today.', halfPrice: true },
  28: { name: 'Street Festival', text: 'The last festival of the month. Make it count.', walkers: 2, rentExtra: 10 },
};

export function baseRent(fame) { return 20 + fame; }
export function fameRank(money) {
  if (money >= WIN_MONEY) return 'STREET TYCOON';
  if (money >= 2000) return 'ROW BOSS';
  if (money >= 1200) return 'SHOPKEEPER';
  if (money >= 600) return 'STALLHOLDER';
  return 'STRUGGLING STALLHOLDER';
}
