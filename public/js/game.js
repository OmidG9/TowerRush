/**
 * منطق اصلی بازی: موج‌ها، دشمنان، برج‌ها، XP و باف‌ها، فروشگاه و سیستم آنلاین.
 * در حالت آنلاین، میزبان شبیه‌سازی را اجرا می‌کند (buildSnapshot) و
 * میهمان فقط وضعیت را رندر می‌کند (applySnapshot).
 */
import { W, H, rand, clamp, fa, fa1, dist2 } from './utils.js';
import { SFX } from './audio.js';

/* ===================== وضعیت ===================== */
export const MODE_MENU = 'MENU', MODE_PLAY = 'PLAY', MODE_REWARD = 'REWARD',
  MODE_LEVELUP = 'LEVELUP', MODE_OVER = 'OVER';

export let state = MODE_MENU;
export let paused = false;
export let mode = 1;              // 1 تکی · 2 دونفره محلی · 3 با کامپیوتر · 4 آنلاین
export let isHost = false;        // میزبان آنلاین (شبیه‌سازی را اجرا می‌کند)
export let isGuest = false;       // میهمان آنلاین (فقط رندر)
export let level = 0, currentWave = 0, wavesTotal = 0;
export let chapter = 1, stage = 1;
export let waveQueue = 0, spawnTimer = 0, spawnInterval = 0;
export let phase = 'inter', interT = 0, bossPending = false;
export let bossActive = false, bossRef = null, rewardT = 0, victoryT = 0;
export let coins = 0, kills = 0, score = 0, time = 0, shake = 0;
export let placing = null;
export let dmgMul = 1, rateMul = 1, speedMul = 1, bulletCount = 1, magnetR = 95, towerDmgMul = 1;
export let xp = 0, plv = 0, xpNext = 20, pendingUp = 0, luckyNext = false;
export const buffs = {};
export let bufDmg = 1, bufRate = 1, bufSpeed = 1, bufBullets = 0, bufTower = 1, bufMagnet = 1;
export let bufCrit = 0, bufLife = 0, bufExplode = 0, bufExplodeDmg = 0, bufBurn = 0,
  bufShieldLv = 0, bufRegen = 0, bufAuraR = 0, bufGreed = 1, bufPierce = 0;
export let bufDroneLv = 0, bufDroneDmg = 0, bufLaserLv = 0, bufLaserDmg = 0, bufNovaLv = 0, bufNovaDmg = 0;
export let bufChain = 0, bufPoison = 0, bufFreeze = 0;

export let players = [], enemies = [], bullets = [], ebullets = [], towers = [],
  coinsArr = [], hearts = [], particles = [], dmgTexts = [],
  xpOrbs = [], meteors = [], beams = [], rings = [];

/** حداکثر تعداد برج/سازه روی نقشه (پایه) */
export const MAX_TOWERS = 14;
export const CAP_MAX = 20;
export let towerCap = MAX_TOWERS;
export let capLevel = 0;
export function nextCapCost() { return Math.round(250 * Math.pow(1.6, capLevel)); }
export function buyTowerCap() {
  if (towerCap >= CAP_MAX) { fx('deny'); return false; }
  const cost = nextCapCost();
  if (coins < cost) { fx('deny'); return false; }
  coins -= cost;
  capLevel++;
  towerCap++;
  banner('🏗️ ظرفیت افزایش یافت!', 'حالا می‌توانی ' + fa(towerCap) + ' برج بسازی');
  fx('buy');
  return true;
}

export let bannerTxt = '', bannerSub = '', bannerT = 0, overT = 0;
export let rewardCards = [], buffChoices = [], overStats = null;
export let luLucky = false;
export let combo = 0, comboT = 0, maxCombo = 0;
export let diff = 1, waveMod = 'normal';
/* ورودی لمس (جوی‌استیک) — dx/dy در بازه -55..55 */
export const touchInput = { active: false, dx: 0, dy: 0 };
export function setDiff(i) { diff = i; }

/* ===== سترها برای ماژول‌های دیگر (ایمپورت‌ها readonly هستند) ===== */
export function setState(s) { state = s; }
export function setPaused(p) { paused = p; }
export function setPlacing(p) { placing = p; }
export function setMode(m) { mode = m; }
export function setRoles(host, guest) { isHost = host; isGuest = guest; }
export function addTime(dt) { time += dt; }
export let meteorT = 0, droneCd = 0, laserCd = 6, novaCd = 8;

/** ورودی بازیکن آنلاین (میزبان آن را می‌خواند) */
export const netKeys = { up: false, down: false, left: false, right: false };

/** صف افکت‌ها برای ارسال به میهمان */
export const fxQueue = [];

let nextId = 1;
function newId() { return nextId++; }

/** هوک‌هایی که ui.js و main.js پر می‌کنند */
export const hooks = {
  updateShopUI: null,
  onLevelUp: null,    // (choices, subText)
  onReward: null,     // (cardIndices, txt)
  onGameOver: null,   // (stats)
  onPause: null       // (paused)
};

/* ===================== سختی و حالت‌های موج ===================== */
export const DIFFS = [
  { name: 'آسان', hp: 0.75, dmg: 0.7, spd: 0.9, cnt: 0.8, elite: 0.02, score: 0.8, coins: 90 },
  { name: 'معمولی', hp: 1, dmg: 1, spd: 1, cnt: 1, elite: 0.05, score: 1, coins: 60 },
  { name: 'سخت', hp: 1.3, dmg: 1.2, spd: 1.07, cnt: 1.2, elite: 0.1, score: 1.4, coins: 70 },
  { name: 'جهنمی', hp: 1.7, dmg: 1.4, spd: 1.14, cnt: 1.45, elite: 0.15, score: 2, coins: 80 }
];
export const WAVE_MODS = [
  { id: 'normal', icon: '🌙', name: 'موج عادی' },
  { id: 'fast', icon: '⚡', name: 'دشمنان برق‌آسا' },
  { id: 'armored', icon: '🛡️', name: 'دشمنان زرهی' },
  { id: 'elite', icon: '👑', name: 'شکار نخبگان' },
  { id: 'meteor', icon: '☄️', name: 'بارش شهاب' },
  { id: 'gold', icon: '🪙', name: 'موج طلا' },
  { id: 'regen', icon: '💚', name: 'بازسازی دشمن' },
  { id: 'frenzy', icon: '🔥', name: 'هجوم دیوانه‌وار' }
];
export const STAGES_PER_CHAPTER = 8;
export const CHAPTERS_TOTAL = 4;
export const CHAPTERS = [
  { name: 'دشت خاکستر', color: '#ff9f43', boss: 'غول سنگی' },
  { name: 'قلمرو یخ', color: '#8fe8ff', boss: 'ملکه یخ' },
  { name: 'کارخانه فولاد', color: '#a9b7d4', boss: 'ماشین جنگ' },
  { name: 'قلب آشوب', color: '#b06bff', boss: 'هسته آشوب' }
];
/** باس هر فصل — مقاومت‌ها ضریب خسارت دریافتی از آن برج هستند */
export const BOSSES = [
  {
    name: 'غول سنگی', icon: '🗿', kind: 'colossus', color: '#d98b4a', hp: 23000, r: 49, armor: 0.18,
    resist: { cannon: 0.5, flame: 0.6 }
  },
  {
    name: 'ملکه یخ', icon: '❄️', kind: 'queen', color: '#8fe8ff', hp: 47000, r: 46, armor: 0.1,
    resist: { frost: 0.45, poison: 0.55 }
  },
  {
    name: 'ماشین جنگ', icon: '🤖', kind: 'mech', color: '#b6c4dc', hp: 82000, r: 50, armor: 0.22,
    resist: { laser: 0.45, tesla: 0.5 }
  },
  {
    name: 'هسته آشوب', icon: '🔮', kind: 'core', color: '#b06bff', hp: 135000, r: 53, armor: 0.12,
    resist: { sniper: 0.45, mortar: 0.5 }
  }
];

/* ===================== موجودیت‌ها ===================== */
export const ETYPES = {
  grunt: { hp: 22, speed: 88, r: 13, dmg: 9, coins: 3, xp: 2, color: '#ff5a5a' },
  fast: { hp: 13, speed: 168, r: 9, dmg: 7, coins: 4, xp: 3, color: '#ffd24a' },
  tank: { hp: 75, speed: 52, r: 24, dmg: 16, coins: 11, xp: 5, color: '#b06bff' },
  spitter: { hp: 26, speed: 72, r: 12, dmg: 11, coins: 7, xp: 3, color: '#5aff8a' },
  splitter: { hp: 22, speed: 85, r: 16, dmg: 10, coins: 6, xp: 4, color: '#7dff5a' },
  mini: { hp: 6, speed: 125, r: 7, dmg: 5, coins: 1, xp: 1, color: '#b4ffa0' },
  bomber: { hp: 15, speed: 125, r: 12, dmg: 18, coins: 6, xp: 4, color: '#ff8a3b' },
  charger: { hp: 32, speed: 95, r: 14, dmg: 14, coins: 8, xp: 5, color: '#ff5ad2' },
  healer: { hp: 36, speed: 62, r: 17, dmg: 8, coins: 9, xp: 6, color: '#5affd2' },
  saboteur: { hp: 38, speed: 112, r: 11, dmg: 17, coins: 8, xp: 4, color: '#ff9f43', targetTower: true },
  brute: { hp: 165, speed: 44, r: 23, dmg: 24, coins: 18, xp: 9, color: '#8f7dff', armor: 0.18 },
  swarm: { hp: 7, speed: 158, r: 6, dmg: 4, coins: 1, xp: 1, color: '#ffd24a' },
  blinker: { hp: 30, speed: 82, r: 12, dmg: 13, coins: 9, xp: 4, color: '#63e6ff' },
  jammer: { hp: 56, speed: 58, r: 15, dmg: 9, coins: 13, xp: 6, color: '#c084fc' },
  warden: { hp: 92, speed: 48, r: 19, dmg: 10, coins: 16, xp: 7, color: '#ffd24a' }
};
export const TOWER_TYPES = {
  gatling: {
    name: 'برج گاتلینگ', desc: 'آتش سریع و ارزان', tag: 'سریع', cat: 'atk', shape: 'gatling',
    cost: 50, range: 220, dmg: 6, rate: 5, color: '#7fd0ff', icon: '🌀'
  },
  frost: {
    name: 'برج یخی', desc: 'کُند کردن دشمنان', tag: 'کندکننده', cat: 'ctrl', shape: 'frost',
    cost: 70, range: 185, dmg: 3, rate: 2.5, slow: true, color: '#8fe8ff', icon: '❄️'
  },
  sniper: {
    name: 'تک‌تیرانداز', desc: 'برد بلند، ضربه سنگین', tag: 'تک‌شات', cat: 'atk', shape: 'sniper',
    cost: 90, range: 390, dmg: 30, rate: 1.2, color: '#ff7fd0', icon: '🎯'
  },
  cannon: {
    name: 'برج توپ', desc: 'انفجار منطقه‌ای', tag: 'انفجاری', cat: 'atk', shape: 'cannon',
    cost: 130, range: 240, dmg: 20, rate: 1.5, splash: 80, color: '#ffb347', icon: '💣'
  },
  laser: {
    name: 'برج لیزری', desc: 'پرتو نافذ و پرشتاب', tag: 'نافذ', cat: 'atk', shape: 'laser', unlockKills: 25,
    cost: 110, range: 300, dmg: 4.5, rate: 7.5, pierce: 2, color: '#ff6ad5', icon: '🔆',
    bulletR: 3, bulletSpeed: 760, bulletLife: 1.1
  },
  tesla: {
    name: 'برج صاعقه', desc: 'برق زنجیره‌ای بین دشمنان', tag: 'زنجیره‌ای', cat: 'atk', shape: 'tesla', unlockKills: 70,
    cost: 165, range: 215, dmg: 14, rate: 1.7, chain: 3, color: '#a78bfa', icon: '⚡'
  },
  flame: {
    name: 'شعله‌انداز', desc: 'سوزاندن دشمنان نزدیک', tag: 'سوزان', cat: 'atk', shape: 'flame', unlockKills: 40,
    cost: 120, range: 155, dmg: 5, rate: 6, splash: 65, burn: 7, color: '#ff8a3b', icon: '🔥',
    bulletR: 5, bulletSpeed: 520, bulletLife: 0.8
  },
  mortar: {
    name: 'خمپاره‌انداز', desc: 'انفجار سنگین و برد بلند', tag: 'برد بلند', cat: 'atk', shape: 'mortar', unlockKills: 90,
    cost: 175, range: 350, dmg: 42, rate: 0.8, splash: 115, color: '#f59e0b', icon: '🚀',
    bulletR: 7, bulletSpeed: 260, bulletLife: 2.6
  },
  poison: {
    name: 'برج سمی', desc: 'زهر تدریجی و کندی', tag: 'سمی', cat: 'ctrl', shape: 'poison', unlockKills: 30,
    cost: 105, range: 235, dmg: 4, rate: 2.4, slow: true, poison: 9, color: '#7dff5a', icon: '🧪',
    bulletR: 6, bulletSpeed: 380, bulletLife: 1.8
  },
  slowfield: {
    name: 'میدان یخ', desc: 'کند کردن همه در محدوده', tag: 'کنترل', cat: 'ctrl', shape: 'pylon', unlockKills: 55,
    cost: 140, range: 175, auraSlow: 0.55, color: '#63e6ff', icon: '🧊'
  },
  totem: {
    name: 'توتم قدرت', desc: 'تقویت خسارت برج‌های نزدیک', tag: 'پشتیبان', cat: 'sup', shape: 'totem', unlockKills: 80,
    cost: 135, range: 175, support: 0.18, color: '#5affd2', icon: '🗿'
  },
  bank: {
    name: 'خزانه', desc: 'تولید سکه در طول زمان', tag: 'سودده', cat: 'sup', shape: 'bank', unlockKills: 100,
    cost: 150, range: 0, income: 16, incomeRate: 6, color: '#ffd24a', icon: '🏦'
  },
  obelisk: {
    name: 'ستون انرژی', desc: 'موج انفجاری دوره‌ای', tag: 'موجی', cat: 'sup', shape: 'obelisk', unlockKills: 140,
    cost: 185, range: 160, dmg: 24, rate: 0.75, pulse: true, color: '#b06bff', icon: '💠'
  }
};
export const SHOP_UPGRADES = [
  { id: 'dmg', name: '⚔️ آسیب +۲۵٪', desc: 'خسارت شلیک بازیکن‌ها', cost: 60, apply() { dmgMul *= 1.25; } },
  { id: 'rate', name: '🔥 شلیک سریع‌تر +۲۰٪', desc: 'نرخ آتش بازیکن‌ها', cost: 60, apply() { rateMul *= 1.2; } },
  { id: 'speed', name: '👟 سرعت حرکت +۱۲٪', desc: 'چابکی هر دو بازیکن', cost: 45, apply() { speedMul *= 1.12; } },
  {
    id: 'hp', name: '❤️ جان بیشتر +۲۵', desc: 'و درمان فوری همان مقدار', cost: 55,
    apply() { players.forEach(p => { p.baseHp += 25; p.hp = Math.min(p.maxHp, p.hp + 25); }); recalcBuffs(); }
  },
  { id: 'multi', name: '🔫 شلیک دوگانه', desc: '+۱ گلوله (حداکثر ۳)', cost: 150, once: true, apply() { bulletCount = Math.min(3, bulletCount + 1); } },
  {
    id: 'heal', name: '💊 درمان ۵۰٪', desc: 'برای هر دو بازیکن', cost: 30,
    apply() { players.forEach(p => { if (p.alive) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5); }); }
  }
];
export const CARDS = [
  { icon: '⚔️', name: 'آسیب بیشتر', desc: 'خسارت شلیک +۳۰٪', apply() { dmgMul *= 1.3; } },
  { icon: '🔥', name: 'شلیک سریع', desc: 'نرخ آتش +۲۵٪', apply() { rateMul *= 1.25; } },
  {
    icon: '❤️', name: 'جان آهنین', desc: '+۴۰ جان و درمان کامل',
    apply() { players.forEach(p => { p.baseHp += 40; }); recalcBuffs(); players.forEach(p => { p.hp = p.maxHp; }); }
  },
  { icon: '👟', name: 'چابکی', desc: 'سرعت حرکت +۱۵٪', apply() { speedMul *= 1.15; } },
  { icon: '🔫', name: 'شلیک دوگانه', desc: '+۱ گلوله (حداکثر ۳)', apply() { bulletCount = Math.min(3, bulletCount + 1); } },
  { icon: '🏰', name: 'برج‌های قوی', desc: 'خسارت برج‌ها +۳۰٪', apply() { towerDmgMul *= 1.3; } },
  { icon: '💎', name: 'گنج', desc: '+۱۵۰ سکه فوری', apply() { coins += 150; } },
  { icon: '🧲', name: 'آهنربا', desc: 'برد جمع سکه +۵۰٪', apply() { magnetR *= 1.5; } }
];

/* ===================== سیستم باف و XP ===================== */
export const RARITY = {
  common: { name: 'معمولی', color: '#9aa5b1', mul: 1 },
  rare: { name: 'کمیاب', color: '#4da6ff', mul: 1.5 },
  epic: { name: 'حماسی', color: '#b06bff', mul: 2.2 },
  legendary: { name: 'افسانه‌ای', color: '#ff9f43', mul: 3.4 },
  ace: { name: 'آس ⭐', color: 'ace', mul: 5.2 }
};
export const BUFFS = {
  dmg: { icon: '⚔️', name: 'قدرت', desc: (lv, m) => 'خسارت شلیک +' + fa(Math.round(15 * lv * m)) + '٪' },
  rate: { icon: '🔥', name: 'آتش سریع', desc: (lv, m) => 'سرعت شلیک +' + fa(Math.round(12 * lv * m)) + '٪' },
  speed: { icon: '👟', name: 'چابکی', desc: (lv, m) => 'سرعت حرکت +' + fa(Math.round(10 * lv * m)) + '٪' },
  hp: { icon: '❤️', name: 'جان آهنین', desc: (lv, m) => '+' + fa(Math.round(35 * lv * m)) + ' جان بیشینه' },
  bullets: { icon: '🔫', name: 'شلیک چندگانه', desc: (lv) => '+' + fa(Math.min(3, lv)) + ' گلوله هم‌زمان' },
  tower: { icon: '🏰', name: 'برج‌های قدرتمند', desc: (lv, m) => 'خسارت برج‌ها +' + fa(Math.round(20 * lv * m)) + '٪' },
  magnet: { icon: '🧲', name: 'آهن‌ربا', desc: (lv, m) => 'برد جمع‌آوری +' + fa(Math.round(35 * lv * m)) + '٪' },
  crit: { icon: '🎯', name: 'ضربه بحرانی', desc: (lv, m) => fa(Math.round(7 * lv * m)) + '٪ شانس ضربه ×۲٫۵' },
  life: { icon: '🩸', name: 'خون‌آشام', desc: (lv, m) => fa(Math.round(2 * lv * m)) + '٪ از خسارت، جان می‌گیرد' },
  explode: { icon: '💥', name: 'انفجار', desc: (lv, m) => fa(Math.round(8 * lv * m)) + '٪ شانس انفجار هنگام کشتن' },
  burn: { icon: '☄️', name: 'گلوله سوزان', desc: (lv, m) => fa(Math.round(3 * lv * m)) + ' خسارت سوزان در ثانیه' },
  shield: { icon: '🛡️', name: 'سپر انرژی', desc: (lv) => 'جذب یک ضربه هر ' + fa(Math.max(5, 12 - 2 * (lv - 1))) + ' ثانیه' },
  regen: { icon: '💚', name: 'بازسازی', desc: (lv, m) => '+' + fa1(0.8 * lv * m) + ' جان در ثانیه' },
  aura: { icon: '❄️', name: 'هاله یخ', desc: (lv) => 'کُند کردن دشمنان نزدیک (شعاع ' + fa(90 + 25 * lv) + ')' },
  greed: { icon: '🪙', name: 'ثروت', desc: (lv, m) => 'ارزش سکه‌ها +' + fa(Math.round(20 * lv * m)) + '٪' },
  pierce: { icon: '➿', name: 'نفوذ', desc: (lv) => 'گلوله‌ها ' + fa(Math.min(3, lv)) + ' دشمن را سوراخ می‌کنند' },
  drone: { icon: '🛸', name: 'پهپاد جنگی', desc: (lv, m) => fa(Math.min(3, lv)) + ' پهپاد · خسارت ' + fa(Math.round(8 * lv * m)) + ' در هر شلیک' },
  laser: { icon: '⚡', name: 'لیزر مرگبار', desc: (lv, m) => 'هر ' + fa(Math.max(3, 7 - lv)) + ' ثانیه، ' + fa(Math.round(30 * lv * m)) + ' خسارت به قوی‌ترین دشمن' },
  nova: { icon: '🔮', name: 'موج انفجاری', desc: (lv, m) => 'هر ' + fa(Math.max(4, 9 - lv)) + ' ثانیه انفجار ' + fa(Math.round(14 * lv * m)) + ' خسارت' },
  chain: { icon: '🌩️', name: 'صاعقه زنجیره‌ای', desc: (lv, m) => fa(Math.min(60, Math.round(8 * lv * m))) + '٪ شانس پرش صاعقه به دشمن نزدیک' },
  poison: { icon: '☠️', name: 'گلوله سمی', desc: (lv, m) => fa(Math.round(3 * lv * m)) + ' خسارت سم در ثانیه' },
  freeze: { icon: '🧊', name: 'انجماد', desc: (lv, m) => fa(Math.min(45, Math.round(6 * lv * m))) + '٪ شانس منجمد کردن دشمن' }
};

export function recalcBuffs() {
  bufDmg = 1; bufRate = 1; bufSpeed = 1; bufBullets = 0; bufTower = 1; bufMagnet = 1;
  bufCrit = 0; bufLife = 0; bufExplode = 0; bufExplodeDmg = 0; bufBurn = 0; bufShieldLv = 0;
  bufRegen = 0; bufAuraR = 0; bufGreed = 1; bufPierce = 0;
  bufDroneLv = 0; bufDroneDmg = 0; bufLaserLv = 0; bufLaserDmg = 0; bufNovaLv = 0; bufNovaDmg = 0;
  bufChain = 0; bufPoison = 0; bufFreeze = 0;
  let hpB = 0;
  for (const id in buffs) {
    const b = buffs[id], lv = b.lv, m = RARITY[b.rar].mul;
    switch (id) {
      case 'dmg': bufDmg *= 1 + 0.15 * lv * m; break;
      case 'rate': bufRate *= 1 + 0.12 * lv * m; break;
      case 'speed': bufSpeed *= 1 + 0.10 * lv * m; break;
      case 'hp': hpB += 35 * lv * m; break;
      case 'bullets': bufBullets += lv; break;
      case 'tower': bufTower *= 1 + 0.20 * lv * m; break;
      case 'magnet': bufMagnet *= 1 + 0.35 * lv * m; break;
      case 'crit': bufCrit += 0.07 * lv * m; break;
      case 'life': bufLife += 0.02 * lv * m; break;
      case 'explode': bufExplode += 0.08 * lv * m; bufExplodeDmg = Math.max(bufExplodeDmg, 22 * lv * m); break;
      case 'burn': bufBurn += 3 * lv * m; break;
      case 'shield': bufShieldLv = Math.max(bufShieldLv, lv); break;
      case 'regen': bufRegen += 0.8 * lv * m; break;
      case 'aura': bufAuraR = Math.max(bufAuraR, 90 + 25 * lv); break;
      case 'greed': bufGreed *= 1 + 0.2 * lv * m; break;
      case 'pierce': bufPierce += lv; break;
      case 'drone': bufDroneLv = Math.max(bufDroneLv, lv); bufDroneDmg = Math.max(bufDroneDmg, 8 * lv * m); break;
      case 'laser': bufLaserLv = Math.max(bufLaserLv, lv); bufLaserDmg = Math.max(bufLaserDmg, 30 * lv * m); break;
      case 'nova': bufNovaLv = Math.max(bufNovaLv, lv); bufNovaDmg = Math.max(bufNovaDmg, 14 * lv * m); break;
      case 'chain': bufChain += 0.08 * lv * m; break;
      case 'poison': bufPoison += 3 * lv * m; break;
      case 'freeze': bufFreeze += 0.06 * lv * m; break;
    }
  }
  bufBullets = Math.min(4, bufBullets);
  bufCrit = Math.min(0.85, bufCrit);
  bufExplode = Math.min(0.9, bufExplode);
  bufChain = Math.min(0.65, bufChain);
  bufFreeze = Math.min(0.45, bufFreeze);
  for (const p of players) {
    const nm = p.baseHp + hpB;
    p.hp = Math.min(nm, p.hp + (nm - p.maxHp));
    p.maxHp = nm;
    p.shieldCd = Math.min(p.shieldCd || 0, bufShieldLv ? Math.max(5, 12 - 2 * (bufShieldLv - 1)) : 0);
  }
}

function makePlayer(id, isP2, ai, online) {
  return {
    id, x: isP2 ? W * 0.62 : W * 0.38, y: H * 0.5,
    color: ai ? '#7dffa0' : (isP2 ? '#ff9f43' : '#3fd6ff'),
    name: ai ? 'کامپیوتر' : (online ? (isP2 ? 'میهمان' : 'میزبان') : (isP2 ? 'بازیکن ۲' : 'بازیکن ۱')),
    r: 13, hp: 100, maxHp: 100, baseHp: 100, dmg: 12, fireRate: 2.6, speed: 225,
    aim: 0, inv: 0, fireCd: 0, shieldCd: 0, alive: true, respawnT: 0, hurtFlash: 0,
    ai: !!ai, net: !ai && online && isP2, strafe: 1, strafeT: 0
  };
}

/* ===================== شروع و جریان بازی ===================== */
export function newGame(m) {
  mode = m;
  players.length = 0;
  players.push(makePlayer(0, false, false, m === 4));
  if (m >= 2) players.push(makePlayer(1, true, m === 3, m === 4));
  enemies.length = 0; bullets.length = 0; ebullets.length = 0; towers.length = 0;
  coinsArr.length = 0; hearts.length = 0; particles.length = 0; dmgTexts.length = 0;
  xpOrbs.length = 0; meteors.length = 0; beams.length = 0; rings.length = 0;
  dmgMul = 1; rateMul = 1; speedMul = 1; bulletCount = 1; magnetR = 95; towerDmgMul = 1;
  xp = 0; plv = 0; xpNext = 20; pendingUp = 0; luckyNext = false;
  for (const k in buffs) delete buffs[k];
  combo = 0; comboT = 0; maxCombo = 0; meteorT = 0; droneCd = 0; laserCd = 6; novaCd = 8;
  recalcBuffs();
  coins = DIFFS[diff].coins;
  kills = 0;
  score = 0;
  level = 0;
  placing = null;
  towerCap = MAX_TOWERS; capLevel = 0;
  bossActive = false; bossRef = null; overT = 0; victoryT = 0;
  paused = false;
  state = MODE_PLAY;
  startLevel();
}

function startLevel() {
  level++;
  chapter = Math.min(CHAPTERS_TOTAL, Math.floor((level - 1) / STAGES_PER_CHAPTER) + 1);
  stage = ((level - 1) % STAGES_PER_CHAPTER) + 1;
  currentWave = 0;
  const bossStage = stage === STAGES_PER_CHAPTER;
  wavesTotal = bossStage ? 0 : 2 + Math.floor((stage - 1) / 3);
  bossPending = bossStage;
  phase = 'inter';
  interT = bossStage ? 3 : 2.2;
  const chapterName = CHAPTERS[chapter - 1].name;
  if (bossStage) {
    banner('فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' از ' + fa(STAGES_PER_CHAPTER),
      '👑 فقط باس — ' + BOSSES[chapter - 1].name);
  } else {
    banner('فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' از ' + fa(STAGES_PER_CHAPTER),
      chapterName + (level === 1 ? ' — سختی: ' + DIFFS[diff].name : ''));
  }
}

function startWave() {
  currentWave++;
  const D = DIFFS[diff];
  const cntRamp = 1 + (D.cnt - 1) * Math.min(1, currentWave / 3);
  const base = 7 + (level - 1) * 1.8 + currentWave * 2.2;
  const waveRamp = 1 + (currentWave - 1) * 0.08;
  waveQueue = Math.min(160, Math.round(base * waveRamp * cntRamp));
  spawnInterval = Math.max(0.14, 0.78 - currentWave * 0.035 - stage * 0.022 - (chapter - 1) * 0.06) * Math.max(0.55, 1 - diff * 0.08);
  if (waveMod === 'frenzy') spawnInterval *= 0.65;
  spawnTimer = 0.3;
  phase = 'wave';
  const mods = ['normal', 'fast', 'armored', 'elite', 'meteor', 'gold', 'regen', 'frenzy'];
  waveMod = (level === 1 && currentWave === 1) ? 'normal' : mods[(Math.random() * mods.length) | 0];
  const wm = WAVE_MODS.find(w => w.id === waveMod);
  banner('موج ' + fa(currentWave) + ' از ' + fa(wavesTotal), wm.icon + ' ' + wm.name);
}

function endWave() {
  coins += 10 + currentWave * 2;
  score += Math.round(15 * DIFFS[diff].score);
  if (currentWave >= wavesTotal) {
    phase = 'clear';
    const bonus = 20 + stage * 4 + chapter * 8;
    coins += bonus;
    score += Math.round((40 + stage * 10) * DIFFS[diff].score);
    banner('✅ مرحله پاک شد!', 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' — +' + fa(bonus) + ' سکه');
    fx('levelup');
    rewardT = 1.6;
  } else {
    interT = 3; phase = 'inter';
  }
}

function pickType() {
  const w = [['grunt', 10]];
  if (level >= 2) w.push(['fast', 4 + level * 0.5]);
  if (level >= 4) w.push(['swarm', 2 + level * 0.22]);
  if (level >= 4) w.push(['tank', 2 + level * 0.5]);
  if (level >= 5) w.push(['spitter', 1 + level * 0.5]);
  if (level >= 6) w.push(['splitter', 1.5 + level * 0.4]);
  if (level >= 8) w.push(['bomber', 1 + level * 0.4]);
  if (chapter >= 2) w.push(['charger', 1 + level * 0.3]);
  if (chapter >= 2 && stage >= 3) w.push(['healer', 0.8 + level * 0.25]);
  if (level >= 10) w.push(['saboteur', 1.2 + (chapter - 1) * 0.8 + stage * 0.15]);
  if (chapter >= 2) w.push(['blinker', 1 + chapter * 0.35]);
  if (chapter >= 2 && stage >= 5) w.push(['brute', 0.8 + chapter * 0.35]);
  if (chapter >= 3) w.push(['jammer', 0.7 + chapter * 0.25]);
  if (chapter >= 3 && stage >= 3) w.push(['warden', 0.6 + chapter * 0.2]);
  let tot = 0; for (const x of w) tot += x[1];
  let r = Math.random() * tot;
  for (const x of w) { if ((r -= x[1]) <= 0) return x[0]; }
  return 'grunt';
}

function spawnEnemy(type, x, y) {
  const t = ETYPES[type];
  const s = 1 + (level - 1) * 0.16;
  const D = DIFFS[diff];
  let hpMul = D.hp, spdMul = D.spd, dmgMul = D.dmg;
  if (waveMod === 'armored') hpMul *= 1.4;
  if (waveMod === 'fast') spdMul *= 1.4;
  const eliteChance = D.elite + (chapter - 1) * 0.025 + (stage - 1) * 0.008 + (waveMod === 'elite' ? 0.12 : 0);
  const elite = Math.random() < eliteChance * (level === 1 ? 0.5 : 1);
  if (elite) { hpMul *= 3; dmgMul *= 1.5; spdMul *= 1.05; }
  const e = {
    id: newId(), type, r: t.r * (elite ? 1.35 : 1), color: t.color, elite,
    hp: t.hp * s * hpMul, maxHp: t.hp * s * hpMul,
    speed: Math.min(1.35, 1 + (level - 1) * 0.012) * t.speed * (0.9 + Math.random() * 0.2) * spdMul,
    dmg: t.dmg * (1 + (level - 1) * 0.09) * dmgMul,
    coins: t.coins * (elite ? 3 : 1),
    x: x || 0, y: y || 0,
    hitFlash: 0, slow: 0, freeze: 0, atkCd: 0.5 + Math.random() * 0.5, spitCd: 1 + Math.random(),
    armor: Math.min(0.6, (t.armor || 0) + (elite && Math.random() < 0.4 ? 0.25 : 0)),
    regen: elite && Math.random() < 0.35 ? (t.hp * s * hpMul) * 0.012 : 0,
    charge: type === 'charger', dashCd: type === 'charger' ? 1.5 + Math.random() : 0, dashT: 0, dashVx: 0, dashVy: 0,
    healCd: type === 'healer' ? 1 + Math.random() : 0,
    blinkCd: type === 'blinker' ? 2 + Math.random() * 1.5 : 0,
    jamCd: type === 'jammer' ? 2.5 + Math.random() * 1.5 : 0,
    wardCd: type === 'warden' ? 2 + Math.random() * 2 : 0, wardT: 0,
    angle: 0, seed: Math.random() * 10
  };
  if (x === undefined) {
    const p = spawnPos(); e.x = p.x; e.y = p.y;
  }
  enemies.push(e);
}

function spawnPos() {
  const side = (Math.random() * 4) | 0, m = 30;
  if (side === 0) return { x: -m, y: rand(30, H - 30) };
  if (side === 1) return { x: W + m, y: rand(30, H - 30) };
  if (side === 2) return { x: rand(30, W - 30), y: -m };
  return { x: rand(30, W - 30), y: H + m };
}

function resistIcons(res) {
  return Object.keys(res || {}).map(k => (TOWER_TYPES[k] && TOWER_TYPES[k].icon) || '🛡️').join(' ');
}

function spawnBoss() {
  const D = DIFFS[diff];
  const B = BOSSES[Math.max(0, Math.min(BOSSES.length - 1, chapter - 1))];
  const hp = B.hp * D.hp;
  const b = {
    id: newId(), type: 'boss', bossKind: B.kind, bossName: B.name, bossIcon: B.icon,
    r: B.r, color: B.color,
    hp, maxHp: hp,
    speed: (45 + chapter * 4) * D.spd,
    dmg: (18 + chapter * 4) * D.dmg,
    coins: 120 + chapter * 70,
    x: W / 2, y: H / 2 - 40,
    hitFlash: 0, slow: 0, freeze: 0, atkCd: 1, burstCd: 2.5,
    summonCd: 8, angle: 0, dashCd: 3, burstCnt: 0, enraged: false,
    elite: false, armor: B.armor || 0, regen: 0, seed: 0,
    resist: Object.assign({}, B.resist),
    abilityCd: 4.5, shieldT: 0, shieldMul: 0.2,
    slamCd: 5.5, shieldCd: 7, laserCd: 4.5, phaseCd: 8, corePhase: 1
  };
  enemies.push(b); bossRef = b; bossActive = true;
  phase = 'boss';
  banner(B.icon + ' ' + B.name + '!', '🛡️ مقاوم به ' + resistIcons(B.resist));
  shake = 10; fx('boss');
}

function spawnEliteAt(x, y) {
  const types = ['fast', 'tank', 'splitter', 'charger', 'grunt'];
  const type = types[(Math.random() * types.length) | 0];
  const t = ETYPES[type];
  const s = 1 + (level - 1) * 0.16;
  const D = DIFFS[diff];
  enemies.push({
    id: newId(), type, r: t.r * 1.35, color: t.color, elite: true,
    hp: t.hp * s * D.hp * 3, maxHp: t.hp * s * D.hp * 3,
    speed: Math.min(1.35, 1 + (level - 1) * 0.012) * t.speed * 0.95 * D.spd,
    dmg: t.dmg * (1 + (level - 1) * 0.09) * D.dmg * 1.5,
    coins: t.coins * 3,
    x, y, hitFlash: 0, slow: 0, freeze: 0, atkCd: 0.5, spitCd: 1,
    armor: Math.random() < 0.4 ? 0.4 : 0,
    regen: Math.random() < 0.4 ? (t.hp * s * D.hp * 3) * 0.012 : 0,
    charge: false, dashCd: 0, dashT: 0, dashVx: 0, dashVy: 0, healCd: 0, angle: 0, seed: Math.random() * 10
  });
}

function nearestEnemy(x, y, range) {
  let best = null, bd = range * range;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function nearestTower(x, y, range = 1e9) {
  let best = null, bd = range * range;
  for (const t of towers) {
    if (t.dead || t.hp <= 0) continue;
    const d = dist2(x, y, t.x, t.y);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function damageTower(t, dmg) {
  if (!t || t.dead) return;
  t.hp -= dmg;
  t.repairT = 4;
  dmgTexts.push({ x: t.x + rand(-6, 6), y: t.y - 24, txt: '-' + Math.round(dmg), color: '#ff9f43', life: 0.65 });
  spark(t.x, t.y, '#ffb347', 6, 2);
  if (t.hp <= 0) {
    t.hp = 0; t.dead = true;
    const def = TOWER_TYPES[t.type];
    rings.push({ x: t.x, y: t.y, r: 8, maxR: 72, color: '#ff8a3b', life: 0.5, maxLife: 0.5 });
    spark(t.x, t.y, def ? def.color : '#ffb347', 18, 3);
    shake = Math.max(shake, 7);
    fx('boom');
    banner('💥 برج نابود شد!', def ? def.name : '');
  }
}

/* ===================== افکت صدا (و صف برای میهمان) ===================== */
function fx(name, x, y) {
  if (SFX[name]) SFX[name]();
  if (name !== 'shoot' && name !== 'hit') fxQueue.push([name, x || 0, y || 0]);
}

/* ===================== حلقه به‌روزرسانی (فقط میزبان/محلی) ===================== */
export function update(dt) {
  time += dt;
  const mR = magnetR * bufMagnet;
  if (shake > 0) shake = Math.max(0, shake - dt * 30);
  if (bannerT > 0) bannerT -= dt;
  if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }

  // --- موج‌ها ---
  if (phase === 'wave') {
    if (waveQueue > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        if (enemies.length < 80) {
          const type = pickType();
          if (type === 'swarm') {
            const p = spawnPos();
            const n = 2 + Math.floor(stage / 3);
            for (let i = 0; i < n && enemies.length < 84; i++) {
              spawnEnemy('swarm', p.x + rand(-22, 22), p.y + rand(-22, 22));
            }
          } else {
            spawnEnemy(type);
          }
        }
        waveQueue--;
        spawnTimer = spawnInterval * (0.7 + Math.random() * 0.6);
      }
    } else if (enemies.length === 0) {
      endWave();
    }
  } else if (phase === 'inter') {
    interT -= dt;
    if (interT <= 0) {
      if (bossPending) { bossPending = false; spawnBoss(); }
      else { startWave(); }
    }
  }

  // --- بارش شهاب ---
  if (waveMod === 'meteor' && phase === 'wave') {
    meteorT -= dt;
    if (meteorT <= 0) {
      meteorT = 1.1;
      if (meteors.length < 6) {
        const tx = rand(60, W - 60), ty = rand(80, H - 140);
        meteors.push({ id: newId(), x: tx + rand(-140, 140), y: -20, tx, ty, vy: rand(240, 320), r: rand(9, 14) });
      }
    }
  }
  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    m.y += m.vy * dt;
    if (m.y >= m.ty) {
      spark(m.x, m.ty, '#ffb347', 16, 4);
      shake = Math.max(shake, 6);
      fx('boom');
      for (const p of players) if (p.alive && dist2(m.x, m.ty, p.x, p.y) < 70 * 70) damagePlayer(p, 15 + level * 3);
      for (const e of enemies) if (e.hp > 0 && dist2(m.x, m.ty, e.x, e.y) < 70 * 70) hitEnemy(e, 30 + level * 5);
      meteors.splice(i, 1);
    } else if (particles.length < 400) {
      particles.push({ x: m.x, y: m.y, vx: rand(-20, 20), vy: 60, life: 0.25, maxLife: 0.25, color: '#ff8a3b', r: m.r * 0.5 });
    }
  }

  // --- بازیکن‌ها ---
  for (const p of players) {
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    if (!p.alive) {
      if (mode >= 2) { p.respawnT -= dt; if (p.respawnT <= 0) respawn(p); }
      continue;
    }
    p.inv -= dt; p.fireCd -= dt; p.shieldCd = Math.max(0, p.shieldCd - dt);
    if (bufRegen > 0) p.hp = Math.min(p.maxHp, p.hp + bufRegen * dt);
    let dx = 0, dy = 0;
    if (p.ai) {
      // 🤖 هوش کامپیوتر: جاخالی از گلوله‌ها، حفظ فاصله، جمع سکه
      for (const b of ebullets) {
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < 120 && (b.x - p.x) * b.vx + (b.y - p.y) * b.vy > 0) {
          const bl = Math.hypot(b.vx, b.vy) || 1;
          dx += -b.vy / bl; dy += b.vx / bl;
        }
      }
      const e = nearestEnemy(p.x, p.y, 1e9);
      if (e) {
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        if (d < 160) { dx += (p.x - e.x) / d; dy += (p.y - e.y) / d; }
        else if (d > 300) { dx += (e.x - p.x) / d; dy += (e.y - p.y) / d; }
        else {
          p.strafeT -= dt;
          if (p.strafeT <= 0) { p.strafeT = 1 + Math.random() * 1.5; p.strafe *= -1; }
          dx += -(e.y - p.y) / d * p.strafe; dy += (e.x - p.x) / d * p.strafe;
        }
      } else {
        let bc = null, bd = 1e9;
        for (const c of coinsArr) { const dd = dist2(p.x, p.y, c.x, c.y); if (dd < bd) { bd = dd; bc = c; } }
        if (bc && bd < magnetR * magnetR * 6) {
          const d = Math.sqrt(bd) || 1;
          dx += (bc.x - p.x) / d; dy += (bc.y - p.y) / d;
        } else {
          const dl = Math.hypot(W / 2 - p.x, H / 2 - p.y);
          if (dl > 120) { dx += (W / 2 - p.x) / dl; dy += (H / 2 - p.y) / dl; }
        }
      }
    } else if (p.net) {
      // 🌐 ورودی بازیکن آنلاین
      const k = netKeys;
      if (k.up) dy--; if (k.down) dy++; if (k.left) dx--; if (k.right) dx++;
    } else {
      if (p.id === 0) {
        if (keysHeld('KeyW')) dy--; if (keysHeld('KeyS')) dy++; if (keysHeld('KeyA')) dx--; if (keysHeld('KeyD')) dx++;
        if (touchInput.active) { dx += touchInput.dx / 55; dy += touchInput.dy / 55; }
      } else {
        if (keysHeld('ArrowUp')) dy--; if (keysHeld('ArrowDown')) dy++; if (keysHeld('ArrowLeft')) dx--; if (keysHeld('ArrowRight')) dx++;
      }
    }
    if (dx || dy) {
      const l = Math.hypot(dx, dy); dx /= l; dy /= l;
      p.aim = Math.atan2(dy, dx);
    }
    p.x = clamp(p.x + dx * p.speed * speedMul * bufSpeed * dt, 18, W - 18);
    p.y = clamp(p.y + dy * p.speed * speedMul * bufSpeed * dt, 18, H - 18);
    const t = nearestEnemy(p.x, p.y, 360);
    if (t) p.aim = Math.atan2(t.y - p.y, t.x - p.x);
    if (t && p.fireCd <= 0) {
      p.fireCd = 1 / (p.fireRate * rateMul * bufRate);
      fireBullets(p.x, p.y, p.aim, bulletCount + bufBullets, p.dmg * dmgMul * bufDmg, 420, 4, 'player');
      SFX.shoot('player');
    }
  }

  // --- دشمن‌ها ---
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.slow > 0) e.slow -= dt;
    if (e.freeze > 0) e.freeze -= dt;
    if (e.wardT > 0) e.wardT -= dt;
    const frozen = e.freeze > 0;
    if (e.burn) {
      e.burn.t -= dt;
      e.hp -= e.burn.dps * dt;
      if (e.burn.t <= 0) e.burn = null;
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.regen > 0 || waveMod === 'regen') e.hp = Math.min(e.maxHp, e.hp + (e.regen + (waveMod === 'regen' ? e.maxHp * 0.015 : 0)) * dt);
    let auraSlow = false;
    if (bufAuraR > 0) {
      for (const p of players) if (p.alive && dist2(e.x, e.y, p.x, p.y) < bufAuraR * bufAuraR) { auraSlow = true; break; }
    }
    let fieldSlow = 1;
    for (const t of towers) {
      if (t.disabledT > 0) continue;
      if (t.auraSlow && t.auraSlow < 1 && dist2(e.x, e.y, t.x, t.y) < t.range * t.range) {
        fieldSlow = Math.min(fieldSlow, t.auraSlow);
      }
    }
    const spMul = (e.slow > 0 ? (e.type === 'boss' ? 0.8 : 0.55) : 1) * (auraSlow ? 0.62 : 1) * fieldSlow * (frozen ? 0 : 1);
    let tx = null, ty = null, td = 1e9;
    if (e.type === 'saboteur') {
      const tw = nearestTower(e.x, e.y, 1e9);
      if (tw) { tx = tw.x; ty = tw.y; td = dist2(e.x, e.y, tx, ty); }
    }
    if (tx === null) {
      for (const p of players) {
        if (p.alive) { const d = dist2(e.x, e.y, p.x, p.y); if (d < td) { td = d; tx = p.x; ty = p.y; } }
      }
    }
    if (tx !== null) e.angle = Math.atan2(ty - e.y, tx - e.x);
    let vx = 0, vy = 0;
    if (tx !== null) {
      const d = Math.sqrt(td) || 1;
      let sp = e.speed * spMul;
      if (e.type === 'spitter') {
        if (d < 180) sp = -e.speed * 0.6 * spMul;
        else if (d < 250) sp = 0;
      }
      vx = (tx - e.x) / d * sp; vy = (ty - e.y) / d * sp;
    }
    e.x = clamp(e.x + vx * dt, -30, W + 30);
    e.y = clamp(e.y + vy * dt, -30, H + 30);

    // توانایی‌های دشمنان ویژه
    if (e.type === 'blinker') {
      e.blinkCd -= dt;
      if (e.blinkCd <= 0 && tx !== null && td > 120 * 120) {
        e.blinkCd = 3.5;
        const d = Math.sqrt(td) || 1;
        const step = Math.min(150, d * 0.55);
        e.x = clamp(e.x + (tx - e.x) / d * step, -25, W + 25);
        e.y = clamp(e.y + (ty - e.y) / d * step, -25, H + 25);
        rings.push({ x: e.x, y: e.y, r: 8, maxR: 52, color: '#63e6ff', life: 0.4, maxLife: 0.4 });
        spark(e.x, e.y, '#63e6ff', 7, 2);
      }
    } else if (e.type === 'jammer') {
      e.jamCd -= dt;
      if (e.jamCd <= 0) {
        e.jamCd = 6;
        let hit = false;
        for (const t of towers) {
          if (!t.dead && dist2(e.x, e.y, t.x, t.y) < 155 * 155) {
            t.disabledT = Math.max(t.disabledT, 2.2);
            hit = true;
          }
        }
        if (hit) {
          rings.push({ x: e.x, y: e.y, r: 16, maxR: 155, color: '#c084fc', life: 0.5, maxLife: 0.5 });
          spark(e.x, e.y, '#c084fc', 10, 2);
          fx('bossShot');
        }
      }
    } else if (e.type === 'warden') {
      e.wardCd -= dt;
      if (e.wardCd <= 0) {
        e.wardCd = 6.5;
        for (const o of enemies) {
          if (o.hp > 0 && dist2(e.x, e.y, o.x, o.y) < 175 * 175) o.wardT = 3.5;
        }
        rings.push({ x: e.x, y: e.y, r: 16, maxR: 175, color: '#ffd24a', life: 0.6, maxLife: 0.6 });
        spark(e.x, e.y, '#ffd24a', 8, 2);
      }
    }

    // برخورد بدنی
    e.atkCd -= dt;
    if (e.atkCd <= 0 && !frozen) {
      if (e.type === 'saboteur') {
        let tw = null, wd = (e.r + 22) * (e.r + 22);
        for (const t of towers) {
          if (t.dead || t.hp <= 0) continue;
          const d = dist2(e.x, e.y, t.x, t.y);
          if (d < wd) { wd = d; tw = t; }
        }
        if (tw) {
          damageTower(tw, e.dmg);
          e.atkCd = 1;
          e.hitFlash = 0.12;
        } else {
          for (const p of players) {
            if (!p.alive || p.inv > 0) continue;
            if (dist2(e.x, e.y, p.x, p.y) < (e.r + p.r) * (e.r + p.r)) {
              damagePlayer(p, e.dmg);
              e.atkCd = 0.9;
              break;
            }
          }
        }
      } else {
        for (const p of players) {
          if (!p.alive || p.inv > 0) continue;
          if (dist2(e.x, e.y, p.x, p.y) < (e.r + p.r) * (e.r + p.r)) {
            damagePlayer(p, e.dmg);
            e.atkCd = e.type === 'boss' ? 1 : 0.9;
            break;
          }
        }
      }
    }
    // تف‌انداز
    if (e.type === 'spitter' && tx !== null && !frozen) {
      e.spitCd -= dt;
      if (e.spitCd <= 0 && td < 420 * 420) {
        e.spitCd = 2.4;
        const a = Math.atan2(ty - e.y, tx - e.x);
        ebullets.push({ id: newId(), x: e.x, y: e.y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, dmg: e.dmg, r: 5, color: '#5aff8a', life: 4 });
        SFX.hit();
      }
    }
    // باس
    if (e.type === 'boss') {
      const enraged = e.hp < e.maxHp * 0.5;
      if (enraged && !e.enraged) {
        e.enraged = true; e.burstCd = 0.4; e.speed *= 1.45;
        banner('😡 باس خشمگین شد!', 'فاز دوم — مواظب باش!');
        shake = Math.max(shake, 12); fx('boss');
        for (let i = 0; i < 2; i++) spawnEliteAt(e.x + rand(-60, 60), e.y + rand(-60, 60));
      }
      e.angle += dt * (enraged ? 0.85 : 0.5);
      e.burstCd -= dt;
      if (e.burstCd <= 0) {
        e.burstCd = Math.max(enraged ? 1.2 : 2, 3.2 - chapter * 0.15);
        const baseDmg = (10 + chapter * 2.5) * DIFFS[diff].dmg;
        const n = 10 + chapter * 2 + (enraged ? 4 : 0);
        const sp = enraged ? 175 : 145;
        for (let i = 0; i < n; i++) {
          const a = e.angle + i / n * Math.PI * 2;
          ebullets.push({ id: newId(), x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: enraged ? baseDmg * 1.25 : baseDmg, r: 5, color: e.color || '#ff5a7a', life: 4.5 });
        }
        if (enraged && (e.burstCnt || 0) % 2 === 0) {
          for (let i = 0; i < 10; i++) {
            const a = e.angle + i / 10 * Math.PI * 2 + 0.2;
            ebullets.push({ id: newId(), x: e.x, y: e.y, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, dmg: 9 * DIFFS[diff].dmg, r: 4, color: '#ffd24a', life: 5 });
          }
        }
        e.burstCnt = (e.burstCnt || 0) + 1;
        fx('bossShot'); shake = Math.max(shake, 4);
      }
      // هجوم ناگهانی در حالت خشم
      e.dashCd -= dt;
      if (enraged && e.dashCd <= 0 && tx !== null) {
        e.dashCd = 4.5;
        const d = Math.sqrt(td) || 1;
        e.x = clamp(e.x + (tx - e.x) / d * 140, -30, W + 30);
        e.y = clamp(e.y + (ty - e.y) / d * 140, -30, H + 30);
        shake = Math.max(shake, 8); fx('bossShot');
      }
      if (e.shieldT > 0) e.shieldT -= dt;

      // مکانیک اختصاصی هر باس
      e.abilityCd -= dt;
      if (e.abilityCd <= 0) {
        if (e.bossKind === 'colossus') {
          e.abilityCd = enraged ? 5 : 6.5;
          const tw = nearestTower(e.x, e.y, 520);
          const cx = tw ? tw.x : e.x, cy = tw ? tw.y : e.y;
          rings.push({ x: cx, y: cy, r: 18, maxR: 165, color: '#d98b4a', life: 0.55, maxLife: 0.55 });
          if (tw) damageTower(tw, 55 + chapter * 18);
          for (const p of players) {
            if (p.alive && dist2(p.x, p.y, cx, cy) < 165 * 165) damagePlayer(p, e.dmg * 0.7);
          }
          shake = Math.max(shake, 11); fx('boom');
          banner('🗿 زمین‌لرزه!', 'غول سنگی با مشت کوبید');
        } else if (e.bossKind === 'queen') {
          e.abilityCd = enraged ? 7.5 : 9.5;
          e.shieldT = 4; e.shieldMul = 0.18;
          rings.push({ x: e.x, y: e.y, r: 20, maxR: 140, color: '#8fe8ff', life: 0.7, maxLife: 0.7 });
          for (let i = 0; i < 2; i++) spawnEnemy('fast', e.x + rand(-60, 60), e.y + rand(-60, 60));
          banner('❄️ سپر یخی!', 'خسارت را جذب می‌کند — کمی صبر کن');
          fx('bossShot');
        } else if (e.bossKind === 'mech') {
          e.abilityCd = enraged ? 4.5 : 5.5;
          const tw = nearestTower(e.x, e.y, 560);
          if (tw) {
            beams.push({ x1: e.x, y1: e.y, x2: tw.x, y2: tw.y, life: 0.3 });
            damageTower(tw, 65 + chapter * 22);
            rings.push({ x: tw.x, y: tw.y, r: 10, maxR: 58, color: '#ff5a5a', life: 0.4, maxLife: 0.4 });
            banner('🤖 لیزر ماشین جنگ!', 'یک برج را هدف گرفت');
          } else {
            e.shieldT = 2.8; e.shieldMul = 0.3;
          }
          fx('bossShot'); shake = Math.max(shake, 6);
        } else if (e.bossKind === 'core') {
          e.abilityCd = enraged ? 6 : 8;
          e.corePhase = e.corePhase === 1 ? 2 : 1;
          e.x = rand(110, W - 110); e.y = rand(110, H - 110);
          rings.push({ x: e.x, y: e.y, r: 20, maxR: 210, color: '#b06bff', life: 0.6, maxLife: 0.6 });
          for (let i = 0; i < 18; i++) {
            const a = i / 18 * Math.PI * 2;
            ebullets.push({ id: newId(), x: e.x, y: e.y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, dmg: 10 * DIFFS[diff].dmg, r: 5, color: '#c084fc', life: 4.5 });
          }
          for (let i = 0; i < 2; i++) spawnEnemy('charger', e.x + rand(-50, 50), e.y + rand(-50, 50));
          banner('🔮 جهش آشوب!', e.corePhase === 1 ? 'فاز تاریک' : 'فاز شعله‌ور');
          fx('bossShot'); shake = Math.max(shake, 10);
        }
      }

      e.summonCd -= dt;
      if (e.summonCd <= 0) {
        e.summonCd = enraged ? 5.5 : 8;
        if (enemies.length < 70) {
          const pool = e.bossKind === 'mech' ? ['saboteur', 'jammer', 'grunt']
            : e.bossKind === 'queen' ? ['swarm', 'fast', 'spitter']
              : e.bossKind === 'core' ? ['splitter', 'charger', 'warden', 'bomber']
                : ['brute', 'tank', 'grunt'];
          const c = 3 + chapter;
          for (let i = 0; i < c && enemies.length < 72; i++) {
            if (enraged && Math.random() < 0.45) spawnEliteAt(e.x + rand(-70, 70), e.y + rand(-70, 70));
            else spawnEnemy(pool[(Math.random() * pool.length) | 0], e.x + rand(-70, 70), e.y + rand(-70, 70));
          }
        }
      }
    }
    // شارژر: هجوم ناگهانی
    if (e.charge && !frozen) {
      if (e.dashT > 0) {
        e.dashT -= dt;
        e.x = clamp(e.x + e.dashVx * dt, -30, W + 30);
        e.y = clamp(e.y + e.dashVy * dt, -30, H + 30);
        if (e.dashT <= 0) e.dashCd = 2 + Math.random();
      } else if (tx !== null) {
        e.dashCd -= dt;
        if (e.dashCd <= 0 && td < 300 * 300) {
          const d = Math.sqrt(td) || 1;
          e.dashVx = (tx - e.x) / d * 420; e.dashVy = (ty - e.y) / d * 420;
          e.dashT = 0.45; e.dashCd = 0;
          fx('bossShot');
        }
      }
    }
    // درمانگر: هیل هم‌تیمی‌ها
    if (e.healCd) {
      e.healCd -= dt;
      if (e.healCd <= 0) {
        e.healCd = 1.6;
        let healed = false;
        for (const o of enemies) {
          if (o !== e && o.hp > 0 && o.hp < o.maxHp && dist2(e.x, e.y, o.x, o.y) < 120 * 120) {
            o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.06);
            healed = true;
          }
        }
        if (healed) rings.push({ x: e.x, y: e.y, r: 20, maxR: 120, color: '#5affd2', life: 0.5, maxLife: 0.5 });
      }
    }
  }

  // پاک‌سازی برج‌های نابودشده
  for (let i = towers.length - 1; i >= 0; i--) if (towers[i].dead) towers.splice(i, 1);

  // --- باف‌های ویژه: پهپاد، لیزر، موج انفجاری ---
  if (bufDroneLv > 0) {
    droneCd -= dt;
    if (droneCd <= 0) {
      droneCd = 0.45;
      for (const p of players) {
        if (!p.alive) continue;
        const tgt = nearestEnemy(p.x, p.y, 320);
        if (tgt) {
          for (let d = 0; d < bufDroneLv; d++) {
            const da = time * 2.2 + d / bufDroneLv * Math.PI * 2;
            const dx = p.x + Math.cos(da) * 36, dy = p.y + Math.sin(da) * 36;
            const a = Math.atan2(tgt.y - dy, tgt.x - dx);
            bullets.push({ id: newId(), x: dx, y: dy, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, dmg: bufDroneDmg, r: 3.5, color: '#7dffa0', from: 'player', life: 1.2, slow: 0, splash: 0, pierce: 0, hit: [] });
          }
        }
      }
      SFX.shoot('tower');
    }
  }
  if (bufLaserLv > 0) {
    laserCd -= dt;
    if (laserCd <= 0) {
      let best = null;
      for (const e of enemies) if (e.hp > 0 && (!best || e.hp > best.hp)) best = e;
      if (best) {
        laserCd = Math.max(3, 7 - bufLaserLv);
        for (const p of players) {
          if (!p.alive) continue;
          hitEnemy(best, bufLaserDmg);
          beams.push({ x1: p.x, y1: p.y, x2: best.x, y2: best.y, life: 0.22 });
          break;
        }
        shake = Math.max(shake, 4);
        fx('bossShot');
      } else laserCd = 0.5;
    }
  }
  if (bufNovaLv > 0) {
    novaCd -= dt;
    if (novaCd <= 0) {
      novaCd = Math.max(4, 9 - bufNovaLv);
      let fired = false;
      for (const p of players) {
        if (!p.alive) continue;
        fired = true;
        rings.push({ x: p.x, y: p.y, r: 20, maxR: 150, color: '#b06bff', life: 0.45, maxLife: 0.45 });
        for (const e of enemies) {
          if (e.hp <= 0) continue;
          const d = Math.sqrt(dist2(p.x, p.y, e.x, e.y)) || 1;
          if (d < 150) {
            hitEnemy(e, bufNovaDmg);
            e.x += (e.x - p.x) / d * 40; e.y += (e.y - p.y) / d * 40;
          }
        }
      }
      if (fired) fx('boom');
      else novaCd = 0.5;
    }
  }

  // --- برج‌ها و سازه‌ها ---
  for (const t of towers) {
    if (t.dead) continue;
    t.fireCd -= dt;
    if (t.hp < t.maxHp) {
      t.repairT -= dt;
      if (t.repairT <= 0) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.025 * dt);
    }
    if (t.disabledT > 0) {
      t.disabledT -= dt;
      continue;
    }

    // خزانه: تولید سکه
    if (t.income) {
      t.incomeCd -= dt;
      if (t.incomeCd <= 0) {
        t.incomeCd = t.incomeRate;
        coins += t.income;
        dmgTexts.push({ x: t.x, y: t.y - 24, txt: '+ ' + fa(t.income) + ' 🪙', color: '#ffd24a', life: 1.1 });
        rings.push({ x: t.x, y: t.y, r: 8, maxR: 42, color: '#ffd24a', life: 0.45, maxLife: 0.45 });
        SFX.coin();
      }
      continue;
    }

    // سازه‌های پشتیبانی/کنترلی شلیک نمی‌کنند
    if (t.support) continue;
    if (t.auraSlow && t.auraSlow < 1) continue;

    const dmgT = t.dmg * towerDmgMul * bufTower * towerSupportMul(t);

    // ستون انرژی: موج انفجاری دوره‌ای
    if (t.pulse) {
      if (t.fireCd <= 0) {
        let any = false;
        for (const e of enemies) {
          if (e.hp > 0 && dist2(t.x, t.y, e.x, e.y) < t.range * t.range) {
            hitEnemy(e, dmgT, t.type);
            any = true;
          }
        }
        if (any) {
          t.fireCd = 1 / Math.max(0.1, t.rate);
          rings.push({ x: t.x, y: t.y, r: 16, maxR: t.range, color: t.color, life: 0.55, maxLife: 0.55 });
          SFX.shoot('tower');
        }
      }
      continue;
    }

    const e = nearestEnemy(t.x, t.y, t.range);
    if (!e) continue;
    t.angle = Math.atan2(e.y - t.y, e.x - t.x);
    if (t.fireCd > 0) continue;
    t.fireCd = 1 / Math.max(0.1, t.rate);

    // صاعقه: برق زنجیره‌ای
    if (t.chain) {
      const targets = enemies
        .filter(en => en.hp > 0 && dist2(t.x, t.y, en.x, en.y) < t.range * t.range)
        .sort((a, b) => dist2(t.x, t.y, a.x, a.y) - dist2(t.x, t.y, b.x, b.y))
        .slice(0, t.chain);
      let fx1 = t.x, fy1 = t.y;
      targets.forEach((en, i) => {
        hitEnemy(en, dmgT * Math.max(0.45, 1 - i * 0.22), t.type);
        beams.push({ x1: fx1, y1: fy1, x2: en.x, y2: en.y, life: 0.22 });
        fx1 = en.x; fy1 = en.y;
      });
      SFX.shoot('tower');
      continue;
    }

    const a = t.angle;
    const speed = t.bulletSpeed || 420;
    bullets.push({
      id: newId(), x: t.x, y: t.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      dmg: dmgT, r: t.bulletR || 5, color: t.color, from: 't', life: t.bulletLife || 2,
      slow: t.slow ? 1.2 : 0, splash: t.splash || 0, pierce: bufPierce + (t.pierce || 0),
      burn: t.burn || 0, poison: t.poison || 0, src: t.type, hit: []
    });
    SFX.shoot('tower');
  }

  // --- گلوله بازیکن/برج ---
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20;
    if (!dead) {
      for (const e of enemies) {
        if (e.hp <= 0 || b.hit.includes(e)) continue;
        if (dist2(b.x, b.y, e.x, e.y) < (e.r + (b.r || 5)) * (e.r + (b.r || 5))) {
          hitEnemy(e, b.dmg, b.src);
          if (b.slow > 0) e.slow = 1.2;
          if (b.splash > 0) explode(b.x, b.y, b.splash, b.dmg, b.src);
          if (b.burn > 0) applyDot(e, b.burn, 2.5, false);
          if (b.poison > 0) applyDot(e, b.poison, 4, true);
          if (bufPoison > 0) applyDot(e, bufPoison, 3, true);
          if (bufBurn > 0) applyDot(e, bufBurn, 2.5, false);
          if (bufFreeze > 0 && e.type !== 'boss' && Math.random() < bufFreeze) e.freeze = 1.3;
          if (bufChain > 0 && Math.random() < bufChain) {
            let ct = null, cd = 160 * 160;
            for (const o of enemies) {
              if (o === e || o.hp <= 0) continue;
              const dd = dist2(e.x, e.y, o.x, o.y);
              if (dd < cd) { cd = dd; ct = o; }
            }
            if (ct) {
              hitEnemy(ct, b.dmg * 0.5, b.src);
              beams.push({ x1: e.x, y1: e.y, x2: ct.x, y2: ct.y, life: 0.16 });
            }
          }
          if (bufLife > 0 && b.from !== 't') {
            const heal = Math.min(6, b.dmg * bufLife);
            for (const p of players) if (p.alive) p.hp = Math.min(p.maxHp, p.hp + heal);
          }
          b.hit.push(e);
          if (b.pierce > 0) b.pierce--;
          else { dead = true; break; }
        }
      }
    }
    if (dead) bullets.splice(i, 1);
  }

  // --- گلوله دشمن ---
  for (let i = ebullets.length - 1; i >= 0; i--) {
    const b = ebullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30;
    if (!dead) {
      for (const p of players) {
        if (!p.alive || p.inv > 0) continue;
        if (dist2(b.x, b.y, p.x, p.y) < (b.r + p.r) * (b.r + p.r)) {
          damagePlayer(p, b.dmg);
          dead = true; break;
        }
      }
    }
    if (dead) ebullets.splice(i, 1);
  }

  // --- سکه‌ها ---
  for (let i = coinsArr.length - 1; i >= 0; i--) {
    const c = coinsArr[i];
    c.life -= dt;
    if (c.life <= 0) { coinsArr.splice(i, 1); continue; }
    let px = null, py = null, pd = 1e9;
    for (const p of players) {
      if (!p.alive) continue;
      const d = dist2(c.x, c.y, p.x, p.y);
      if (d < pd) { pd = d; px = p.x; py = p.y; }
    }
    if (px !== null && pd < mR * mR) {
      const d = Math.sqrt(pd) || 1;
      c.x += (px - c.x) / d * 420 * dt;
      c.y += (py - c.y) / d * 420 * dt;
      if (d < 16) {
        const v = Math.round(c.v * bufGreed);
        coins += v; score += v;
        fx('coin');
        spark(c.x, c.y, '#ffd24a', 4);
        coinsArr.splice(i, 1);
      }
    }
  }

  // --- کره‌های XP ---
  for (let i = xpOrbs.length - 1; i >= 0; i--) {
    const o = xpOrbs[i];
    o.life -= dt;
    if (o.life <= 0) { xpOrbs.splice(i, 1); continue; }
    let px = null, py = null, pd = 1e9;
    for (const p of players) {
      if (!p.alive) continue;
      const d = dist2(o.x, o.y, p.x, p.y);
      if (d < pd) { pd = d; px = p.x; py = p.y; }
    }
    if (px !== null && pd < mR * mR * 1.25) {
      const d = Math.sqrt(pd) || 1;
      o.x += (px - o.x) / d * 460 * dt;
      o.y += (py - o.y) / d * 460 * dt;
      if (d < 18) {
        gainXP(o.v);
        fx('xp');
        spark(o.x, o.y, '#b18cff', 5);
        dmgTexts.push({ x: o.x, y: o.y - 10, txt: '+' + fa(o.v) + ' XP', color: '#b18cff', life: 0.7 });
        xpOrbs.splice(i, 1);
      }
    }
  }

  // --- قلب‌ها ---
  for (let i = hearts.length - 1; i >= 0; i--) {
    const h = hearts[i];
    h.life -= dt;
    if (h.life <= 0) { hearts.splice(i, 1); continue; }
    for (const p of players) {
      if (p.alive && dist2(h.x, h.y, p.x, p.y) < 24 * 24) {
        p.hp = Math.min(p.maxHp, p.hp + 15);
        spark(h.x, h.y, '#ff5a8a', 6);
        fx('coin');
        hearts.splice(i, 1);
        break;
      }
    }
  }

  // --- ذرات، متن‌ها، پرتوها، حلقه‌ها ---
  for (let i = particles.length - 1; i >= 0; i--) {
    const pa = particles[i];
    pa.x += pa.vx * dt; pa.y += pa.vy * dt;
    pa.vx *= 0.9; pa.vy *= 0.9;
    pa.life -= dt;
    if (pa.life <= 0) particles.splice(i, 1);
  }
  for (let i = dmgTexts.length - 1; i >= 0; i--) {
    const t = dmgTexts[i];
    t.y -= 40 * dt; t.life -= dt;
    if (t.life <= 0) dmgTexts.splice(i, 1);
  }
  for (let i = beams.length - 1; i >= 0; i--) { beams[i].life -= dt; if (beams[i].life <= 0) beams.splice(i, 1); }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.r += (r.maxR - r.r) * 8 * dt;
    r.life -= dt;
    if (r.life <= 0) rings.splice(i, 1);
  }

  // --- جایزه بعد از مرحله ---
  if (rewardT > 0) {
    rewardT -= dt;
    if (rewardT <= 0) showReward();
  }
  // --- پیروزی نهایی ---
  if (victoryT > 0) {
    victoryT -= dt;
    if (victoryT <= 0) finishVictory();
  }
  // --- پایان بازی (تاخیر) ---
  if (overT > 0) {
    overT -= dt;
    if (overT <= 0) finishGameOver();
  }
  // پاک‌سازی دشمنان مرده (رفع باگ توقف موج‌ها)
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].hp <= 0) enemies.splice(i, 1);
  maybeOpenLevelUp();
  if (hooks.updateShopUI) hooks.updateShopUI();
}

function fireBullets(x, y, aim, count, dmg, speed, r, from) {
  const spread = 0.12;
  for (let i = 0; i < count; i++) {
    const a = aim + (count > 1 ? (i - (count - 1) / 2) * spread : 0);
    bullets.push({ id: newId(), x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, r, color: '#fff', from, life: 1.4, slow: 0, splash: 0, pierce: bufPierce, hit: [] });
  }
}

/** مجموع بونوس توتم‌های نزدیک برای یک برج (حداکثر ۱٫۷۵ برابر) */
function towerSupportMul(t) {
  let mul = 1;
  for (const s of towers) {
    if (s === t || !s.support || s.disabledT > 0) continue;
    if (dist2(t.x, t.y, s.x, s.y) < s.range * s.range) mul += s.support;
  }
  return Math.min(mul, 1.75);
}

/** اعمال/ترکیب خسارت تدریجی روی دشمن */
function applyDot(e, dps, dur, poison) {
  const cur = e.burn;
  e.burn = {
    dps: Math.max(dps, cur ? cur.dps : 0),
    t: Math.max(dur, cur ? cur.t : 0),
    poison: !!poison || !!(cur && cur.poison)
  };
}

function hitEnemy(e, dmg, src) {
  if (e.armor > 0) dmg *= (1 - e.armor);
  if (e.type !== 'boss' && e.wardT > 0) dmg *= 0.55;
  if (e.type === 'boss') {
    if (src && e.resist && e.resist[src]) dmg *= e.resist[src];
    if (e.shieldT > 0) dmg *= e.shieldMul;
  }
  let crit = false;
  if (bufCrit > 0 && Math.random() < bufCrit) { dmg *= 2.5; crit = true; }
  e.hp -= dmg;
  e.hitFlash = 0.08;
  if (dmg >= 5) dmgTexts.push({ x: e.x + rand(-8, 8), y: e.y - e.r, txt: (crit ? '⚡' : '') + Math.round(dmg), color: crit ? '#ffd24a' : '#fff', life: 0.7 });
  SFX.hit();
  if (e.hp <= 0) killEnemy(e);
}

function checkTowerUnlocks() {
  const newly = [];
  for (const k in TOWER_TYPES) {
    const t = TOWER_TYPES[k];
    if (t.unlockKills && t.unlockKills === kills) newly.push(t.icon + ' ' + t.name);
  }
  if (newly.length) {
    banner('🔓 برج جدید باز شد!', newly.join(' · '));
    fx('levelup');
  }
}

function killEnemy(e) {
  spark(e.x, e.y, e.color, e.type === 'boss' ? 40 : 12, 3);
  if (e.type === 'boss') {
    bossActive = false; bossRef = null;
    for (const o of enemies) if (o !== e) o.hp = 0;
    players.forEach(p => { p.inv = Math.max(p.inv, 3); });
    const bonus = Math.round((90 + chapter * 45) * (1 + diff * 0.2));
    coins += bonus;
    score += Math.round(500 * DIFFS[diff].score * chapter);
    kills++;
    checkTowerUnlocks();
    for (let i = 0; i < 15; i++) {
      coinsArr.push({ id: newId(), x: e.x + rand(-60, 60), y: e.y + rand(-60, 60), v: 5, life: 20 });
    }
    for (let i = 0; i < 14; i++) dropXP(e.x, e.y, 3);
    luckyNext = true;
    hearts.push({ id: newId(), x: e.x + rand(-40, 40), y: e.y + rand(-40, 40), life: 15 });
    hearts.push({ id: newId(), x: e.x + rand(-40, 40), y: e.y + rand(-40, 40), life: 15 });
    shake = 18; fx('bossDie');
    phase = 'clear';
    if (chapter === CHAPTERS_TOTAL) {
      victoryT = 2.4;
      banner('🏆 پیروزی!', 'هر چهار فصل فتح شد — افسانه‌ای!');
    } else {
      banner('👑 باس فصل نابود شد!', '+' + fa(bonus) + ' سکه — جایزه فصل را بگیر');
      rewardT = 1.8;
    }
  } else {
    kills++;
    checkTowerUnlocks();
    combo++; comboT = 3; maxCombo = Math.max(maxCombo, combo);
    const comboMul = 1 + Math.min(combo, 20) * 0.05;
    score += Math.round(10 * comboMul * DIFFS[diff].score);
    if (combo % 10 === 0) {
      players.forEach(p => { if (p.alive) p.hp = Math.min(p.maxHp, p.hp + 8); });
      spark(e.x, e.y, '#ffd24a', 20);
      dmgTexts.push({ x: e.x, y: e.y - e.r - 14, txt: 'کمبو ×' + fa(combo) + '!', color: '#ffd24a', life: 1 });
    }
    const n = 1 + (e.coins >= 5 ? 1 : 0);
    const cv = waveMod === 'gold' ? 2 : 1;
    for (let i = 0; i < n; i++) {
      coinsArr.push({ id: newId(), x: e.x + rand(-8, 8), y: e.y + rand(-8, 8), v: e.coins * cv, life: 20 });
    }
    dropXP(e.x, e.y, (ETYPES[e.type] ? ETYPES[e.type].xp : 1) * (e.elite ? 3 : 1));
    if (e.type === 'splitter') {
      for (let i = 0; i < 2; i++) spawnEnemy('mini', e.x + rand(-6, 6), e.y + rand(-6, 6));
    }
    if (e.type === 'bomber') {
      explode(e.x, e.y, 95, e.dmg);
      for (const p of players) if (p.alive && dist2(e.x, e.y, p.x, p.y) < 110 * 110) damagePlayer(p, e.dmg);
    }
    if (Math.random() < 0.05) hearts.push({ id: newId(), x: e.x, y: e.y, life: 12 });
    if (bufExplode > 0 && Math.random() < bufExplode) explode(e.x, e.y, 85, bufExplodeDmg);
  }
}

function dropXP(x, y, v) {
  xpOrbs.push({ id: newId(), x: x + rand(-6, 6), y: y + rand(-6, 6), v, life: 25, seed: Math.random() * 10 });
}

function explode(x, y, r, dmg, src) {
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    if (dist2(x, y, e.x, e.y) < (r + e.r) * (r + e.r)) hitEnemy(e, dmg * 0.8, src);
  }
  spark(x, y, '#ffb347', 26, 4);
  shake = Math.max(shake, 7);
  fx('boom');
}

function damagePlayer(p, dmg) {
  if (!p.alive || p.inv > 0) return;
  if (bufShieldLv > 0 && p.shieldCd <= 0) {
    p.shieldCd = Math.max(5, 12 - 2 * (bufShieldLv - 1));
    spark(p.x, p.y, '#7dfcff', 14);
    dmgTexts.push({ x: p.x, y: p.y - 22, txt: '🛡️', color: '#7dfcff', life: 0.7 });
    fx('shield');
    return;
  }
  p.hp -= dmg;
  p.inv = 0.8;
  p.hurtFlash = 0.25;
  shake = Math.max(shake, 3);
  dmgTexts.push({ x: p.x, y: p.y - 20, txt: Math.round(dmg), color: '#ff5a5a', life: 0.7 });
  fx('hurt');
  spark(p.x, p.y, '#ff5a5a', 8);
  if (p.hp <= 0) {
    p.hp = 0; p.alive = false;
    spark(p.x, p.y, p.color, 30, 4);
    shake = Math.max(shake, 10);
    fx('boom');
    if (mode === 1 || players.every(q => !q.alive)) {
      overT = 1.2;
    } else {
      p.respawnT = 8;
      const mate = players.find(q => q.id !== p.id);
      banner('💀 ' + p.name + ' افتاد!', mate ? mate.name + ' باید زنده بماند' : '');
    }
  }
}

function respawn(p) {
  let bx = W / 2, by = H / 2, bd = -1;
  for (let i = 0; i < 25; i++) {
    const x = rand(50, W - 50), y = rand(50, H - 50);
    let d = 1e9;
    for (const e of enemies) { if (e.hp > 0) d = Math.min(d, Math.sqrt(dist2(x, y, e.x, e.y))); }
    if (d > bd) { bd = d; bx = x; by = y; }
  }
  p.x = bx; p.y = by; p.alive = true; p.hp = p.maxHp * 0.6; p.inv = 2;
  spark(p.x, p.y, '#7dffa0', 20);
  fx('respawn');
  banner('✅ ' + p.name + ' برگشت!');
}

/* ===================== اکشن‌های فروشگاه (محلی و آنلاین) ===================== */
export function selectTower(k) {
  const t = TOWER_TYPES[k];
  if (!t) return;
  if (coins >= t.cost) { placing = placing === k ? null : k; fx('buy'); }
  else fx('deny');
}

export function tryPlaceAt(x, y, type) {
  const t = TOWER_TYPES[type || placing];
  if (!t) return;
  if (t.unlockKills && kills < t.unlockKills) { denyAt(x, y); return; }
  const ok = (x > 30 && x < W - 30 && y > 30 && y < H - 30 && towers.length < towerCap);
  if (ok) {
    for (const e of enemies) if (dist2(x, y, e.x, e.y) < 50 * 50) { denyAt(x, y); return; }
    for (const tw of towers) if (dist2(x, y, tw.x, tw.y) < 55 * 55) { denyAt(x, y); return; }
  }
  if (!ok || coins < t.cost) { denyAt(x, y); return; }
  coins -= t.cost;
  const maxHp = Math.round(70 + t.cost * 0.75);
  towers.push({
    id: newId(), x, y, type: type || placing, cost: t.cost,
    range: t.range, dmg: t.dmg || 0, rate: t.rate || 1, color: t.color,
    slow: !!t.slow, splash: t.splash || 0, pierce: t.pierce || 0,
    burn: t.burn || 0, poison: t.poison || 0, chain: t.chain || 0,
    support: t.support || 0, auraSlow: t.auraSlow || 1,
    income: t.income || 0, incomeRate: t.incomeRate || 6, incomeCd: 2.5,
    pulse: !!t.pulse, bulletR: t.bulletR || 5,
    bulletSpeed: t.bulletSpeed || 420, bulletLife: t.bulletLife || 2,
    hp: maxHp, maxHp, repairT: 0, dead: false, disabledT: 0,
    fireCd: 0.4, angle: 0
  });
  spark(x, y, t.color, 14);
  fx('buy');
  placing = null;
}

function denyAt(x, y) {
  fx('deny', x, y);
  dmgTexts.push({ x, y: y - 16, txt: 'اینجا نمی‌شود!', color: '#ff5a5a', life: 0.7 });
  shake = Math.max(shake, 2);
}

export function buyUpgrade(id) {
  const u = SHOP_UPGRADES.find(x => x.id === id);
  if (!u) return;
  if (coins >= u.cost && !u.bought) {
    coins -= u.cost;
    u.apply();
    if (!u.once) u.cost = Math.round(u.cost * 1.6);
    else u.bought = true;
    placing = null;
    fx('buy');
  } else fx('deny');
}

export function pickReward(i) {
  if (state !== MODE_REWARD) return;   // جلوگیری از انتخاب دوباره/هم‌زمان
  const c = CARDS[i];                  // i خودش ایندکس کارت است
  if (!c) return;
  c.apply();
  fx('levelup');
  state = MODE_PLAY;
  startLevel();
}

export function pickBuff(id, rar) {
  if (state !== MODE_LEVELUP) return;  // جلوگیری از انتخاب دوباره/هم‌زمان
  applyBuff(id, rar);
  pendingUp--;
  if (rar === 'ace') fx('ace'); else fx('levelup');
  state = MODE_PLAY;
  const def = BUFFS[id];
  const cur = buffs[id];
  banner('✨ باف فعال شد!', def.name + ' · ' + RARITY[rar].name + (cur ? ' · سطح ' + fa(buffs[id].lv) : ''));
  if (pendingUp > 0) maybeOpenLevelUp();
}

/* ===================== ارتقای سطح و انتخاب باف ===================== */
function gainXP(v) {
  xp += v;
  let up = false;
  while (xp >= xpNext) {
    xp -= xpNext;
    plv++;
    pendingUp++;
    xpNext = Math.round(20 + plv * 15 + plv * plv * 2);
    up = true;
  }
  if (up) {
    coins += 10 + plv * 2;
    score += 30;
    players.forEach(p => { if (p.alive) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.15); });
    fx('levelup');
    banner('⬆️ ارتقای سطح!', 'سطح ' + fa(plv) + ' — یک باف انتخاب کن');
    maybeOpenLevelUp();
  }
}

function rollRarity() {
  const w = { common: 100, rare: 42, epic: 18, legendary: 7, ace: 1.4 };
  const s = { common: 1, rare: 1 + plv * 0.07, epic: 1 + plv * 0.13, legendary: 1 + plv * 0.17, ace: 1 + plv * 0.10 };
  let tot = 0;
  for (const k in w) tot += w[k] * s[k];
  let r = Math.random() * tot;
  const order = ['common', 'rare', 'epic', 'legendary', 'ace'];
  for (const k of order) { if ((r -= w[k] * s[k]) <= 0) return k; }
  return 'common';
}

function pickBuffChoices() {
  const ids = Object.keys(BUFFS).filter(id => !buffs[id] || buffs[id].lv < 3);
  ids.sort(() => Math.random() - 0.5);
  // پهپاد جنگی همیشه یکی از گزینه‌هاست تا وقتی به ۳ نرسیده
  if ((!buffs.drone || buffs.drone.lv < 3) && ids.includes('drone')) {
    ids.splice(ids.indexOf('drone'), 1);
    ids.unshift('drone');
  }
  const res = ids.slice(0, 3).map(id => ({ id, rar: rollRarity() }));
  if (!res.length) return res;
  const order = ['common', 'rare', 'epic', 'legendary', 'ace'];
  if (luckyNext) {
    luckyNext = false;
    const i = order.indexOf(res[0].rar);
    res[0].rar = order[Math.max(3, i + 1)]; // بعد از باس: حداقل افسانه‌ای
  } else if (plv % 5 === 0) {
    const i = order.indexOf(res[0].rar);
    res[0].rar = order[Math.max(1, i + 1)]; // هر ۵ سطح: حداقل کمیاب
  }
  return res;
}

function applyBuff(id, rar) {
  const tier = { common: 0, rare: 1, epic: 2, legendary: 3, ace: 4 };
  if (buffs[id]) {
    buffs[id].lv = Math.min(3, buffs[id].lv + 1);
    if (tier[rar] > tier[buffs[id].rar]) buffs[id].rar = rar;
  } else buffs[id] = { lv: 1, rar };
  recalcBuffs();
}

function maybeOpenLevelUp() {
  if (state !== MODE_PLAY || pendingUp <= 0) return;
  const avail = Object.keys(BUFFS).filter(id => !buffs[id] || buffs[id].lv < 3).length;
  if (avail === 0) {
    pendingUp = 0;
    coins += 150;
    banner('🪙 جایزه', 'همه باف‌ها بیشینه شدند: +۱۵۰ سکه');
    return;
  }
  openLevelUp();
}

function openLevelUp() {
  state = MODE_LEVELUP;
  luLucky = luckyNext;           // قبل از مصرف شدن در pickBuffChoices
  buffChoices = pickBuffChoices();
  const subTxt = 'سطح ' + fa(plv) + ' — یکی از ۳ باف را انتخاب کن' +
    (luLucky ? ' 🍀 شانس باس!' : '') + (pendingUp > 1 ? (' · ' + fa(pendingUp) + ' انتخاب دیگر') : '');
  if (hooks.onLevelUp) hooks.onLevelUp(buffChoices, subTxt);
}

function showReward() {
  state = MODE_REWARD;
  rewardCards = CARDS.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 3);
  const txt = 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' تمام شد! یکی از این پاداش‌ها را انتخاب کن:';
  if (hooks.onReward) hooks.onReward(rewardCards, txt);
}

function saveBestRun() {
  let best = 0;
  for (const key of ['arena_best', 'towerrush_best']) {
    const v = +localStorage.getItem(key) || 0;
    if (v > best) best = v;
  }
  const isBest = score > best;
  if (isBest) {
    localStorage.setItem('arena_best', score);
    localStorage.setItem('towerrush_best', score);
  }
  const bestStage = +localStorage.getItem('arena_best_stage') || 0;
  if (level > bestStage) localStorage.setItem('arena_best_stage', level);
  return isBest;
}

function buildOverStats(win) {
  return {
    win, score, isBest: saveBestRun(), chapter, stage, level,
    wave: currentWave, kills,
    buffs: Object.keys(buffs).length, plv, maxCombo,
    diff: DIFFS[diff].name, coins
  };
}

function finishGameOver() {
  if (state === MODE_OVER) return;
  state = MODE_OVER;
  overStats = buildOverStats(false);
  if (hooks.onGameOver) hooks.onGameOver(overStats);
  fx('gameover');
}

function finishVictory() {
  if (state === MODE_OVER) return;
  state = MODE_OVER;
  overStats = buildOverStats(true);
  if (hooks.onGameOver) hooks.onGameOver(overStats);
  fx('ace');
}

export function togglePause() {
  if (state !== MODE_PLAY) return;
  paused = !paused;
  if (hooks.onPause) hooks.onPause(paused);
}

export function banner(txt, sub) {
  bannerTxt = txt; bannerSub = sub || ''; bannerT = 2.2;
}

function spark(x, y, color, n, sp) {
  for (let i = 0; i < n; i++) {
    if (particles.length > 400) break;
    const a = Math.random() * Math.PI * 2, s = rand(30, sp ? sp * 40 : 120);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), maxLife: 0.7, color, r: rand(1.5, 3.5) });
  }
}

/* ===================== اسنپ‌شات آنلاین ===================== */
const ETYPE_IDX = { grunt: 0, fast: 1, tank: 2, spitter: 3, splitter: 4, mini: 5, bomber: 6, charger: 7, healer: 8, saboteur: 9, brute: 10, swarm: 11, blinker: 12, jammer: 13, warden: 14, boss: 15 };
const ETYPE_NAMES = ['grunt', 'fast', 'tank', 'spitter', 'splitter', 'mini', 'bomber', 'charger', 'healer', 'saboteur', 'brute', 'swarm', 'blinker', 'jammer', 'warden', 'boss'];
const TOWER_NAMES = Object.keys(TOWER_TYPES);
const TOWER_IDX = Object.fromEntries(TOWER_NAMES.map((k, i) => [k, i]));
const PAL = ['#fff', '#7fd0ff', '#8fe8ff', '#ff7fd0', '#ffb347', '#7dffa0', '#5aff8a', '#ff5a7a', '#ffd24a',
  '#ff6ad5', '#a78bfa', '#ff8a3b', '#f59e0b', '#63e6ff', '#5affd2', '#b06bff'];

export function buildSnapshot() {
  const ci = c => { const i = PAL.indexOf(c); return i >= 0 ? i : 0; };
  const snap = {
    seq: nextId++,
    meta: {
      state, level, chapter, stage, wave: currentWave, wavesTotal, phase, interT, coins, kills, score,
      combo, comboT, xp, plv, xpNext, waveMod,
      cap: towerCap, capLv: capLevel,
      bossActive, bossHp: bossRef ? bossRef.hp : 0, bossMaxHp: bossRef ? bossRef.maxHp : 0,
      bannerTxt, bannerSub, bannerT,
      rewardCards: state === MODE_REWARD ? rewardCards : null,
      buffChoices: state === MODE_LEVELUP ? buffChoices : null,
      luSub: state === MODE_LEVELUP ? openLevelUpText() : '',
      overStats: state === MODE_OVER ? overStats : null,
      drone: bufDroneLv, shield: bufShieldLv,
      upg: SHOP_UPGRADES.map(u => [u.cost, u.bought ? 1 : 0]),
      buffsList: Object.keys(buffs).map(id => [id, buffs[id].lv, buffs[id].rar]),
      fx: fxQueue.slice()
    },
    players: players.map(p => [p.x, p.y, p.hp, p.maxHp, p.aim, p.alive ? 1 : 0, p.respawnT, p.inv, p.color, p.name]),
    enemies: enemies.map(e => [e.id, e.x, e.y, ETYPE_IDX[e.type] ?? 0, e.hp, e.maxHp, e.slow, e.angle, e.elite ? 1 : 0, e.armor, e.r, e.wardT || 0]),
    bullets: bullets.map(b => [b.id, b.x, b.y, b.vx, b.vy, b.r, ci(b.color)]),
    ebullets: ebullets.map(b => [b.id, b.x, b.y, b.vx, b.vy, b.r, ci(b.color)]),
    towers: towers.map(t => [t.id, t.x, t.y, TOWER_IDX[t.type] ?? 0, t.angle, t.hp, t.maxHp, t.disabledT || 0]),
    coins: coinsArr.map(c => [c.id, c.x, c.y, c.v]),
    xpOrbs: xpOrbs.map(o => [o.id, o.x, o.y, o.v, o.seed]),
    hearts: hearts.map(h => [h.id, h.x, h.y]),
    meteors: meteors.map(m => [m.id, m.x, m.y, m.tx, m.ty, m.r])
  };
  fxQueue.length = 0;
  return snap;
}

/** متن زیرعنوان صفحه ارتقای سطح (برای همگام‌سازی میهمان) */
function openLevelUpText() {
  return 'سطح ' + fa(plv) + ' — یکی از ۳ باف را انتخاب کن' +
    (luLucky ? ' 🍀 شانس باس!' : '') + (pendingUp > 1 ? (' · ' + fa(pendingUp) + ' انتخاب دیگر') : '');
}

function interpById(prevA, nextA, alpha, make) {
  const pm = new Map();
  if (prevA) for (const o of prevA) pm.set(o[0], o);
  const out = [];
  for (const n of nextA) {
    const p = pm.get(n[0]);
    const x = p ? p[1] + (n[1] - p[1]) * alpha : n[1];
    const y = p ? p[2] + (n[2] - p[2]) * alpha : n[2];
    out.push(make(n, x, y));
  }
  return out;
}

export function applySnapshot(prev, next, alpha) {
  const m = next.meta;
  state = m.state;
  level = m.level; chapter = m.chapter || 1; stage = m.stage || 1;
  currentWave = m.wave; wavesTotal = m.wavesTotal;
  phase = m.phase; interT = m.interT; waveMod = m.waveMod;
  coins = m.coins; kills = m.kills; score = m.score;
  towerCap = m.cap || MAX_TOWERS; capLevel = m.capLv || 0;
  combo = m.combo; comboT = m.comboT; xp = m.xp; plv = m.plv; xpNext = m.xpNext;
  bossActive = m.bossActive;
  bossRef = m.bossActive ? { hp: m.bossHp, maxHp: m.bossMaxHp } : null;
  bannerTxt = m.bannerTxt; bannerSub = m.bannerSub; bannerT = m.bannerT;
  rewardCards = m.rewardCards || [];
  buffChoices = m.buffChoices || [];
  overStats = m.overStats;
  bufDroneLv = m.drone; bufShieldLv = m.shield;
  for (const k in buffs) delete buffs[k];
  for (const [id, lv, rar] of m.buffsList) buffs[id] = { lv, rar };
  for (let i = 0; i < SHOP_UPGRADES.length; i++) {
    if (m.upg && m.upg[i]) { SHOP_UPGRADES[i].cost = m.upg[i][0]; SHOP_UPGRADES[i].bought = !!m.upg[i][1]; }
  }
  if (m.fx) for (const f of m.fx) {
    if (SFX[f[0]]) SFX[f[0]]();
    if (f[0] === 'deny') dmgTexts.push({ x: f[1], y: f[2] - 16, txt: 'اینجا نمی‌شود!', color: '#ff5a5a', life: 0.7 });
  }

  players = next.players.map((p, i) => {
    const pp = prev ? prev.players[i] : null;
    return {
      id: i, x: pp ? pp[0] + (p[0] - pp[0]) * alpha : p[0],
      y: pp ? pp[1] + (p[1] - pp[1]) * alpha : p[1],
      hp: p[2], maxHp: p[3], aim: p[4], alive: !!p[5], respawnT: p[6], inv: p[7],
      color: p[8], name: p[9], r: 13, fireCd: 0, shieldCd: 0, hurtFlash: 0, ai: false, net: i === 1 && mode === 4
    };
  });

  enemies = interpById(prev ? prev.enemies : null, next.enemies, alpha, (n, x, y) => {
    const type = ETYPE_NAMES[n[3]] || 'grunt';
    const cfg = type === 'boss' ? { r: 44, color: '#ff3b5c' } : ETYPES[type];
    return {
      id: n[0], type, x, y, r: n[10] || cfg.r, color: cfg.color,
      hp: n[4], maxHp: n[5], slow: n[6], angle: n[7], elite: !!n[8], armor: n[9],
      wardT: n[11] || 0,
      hitFlash: 0, seed: (n[0] * 0.618) % 10
    };
  });

  const mkBullet = (n, x, y) => ({ id: n[0], x, y, vx: n[3], vy: n[4], r: n[5], color: PAL[n[6]] || '#fff' });
  bullets = interpById(prev ? prev.bullets : null, next.bullets, alpha, mkBullet);
  ebullets = interpById(prev ? prev.ebullets : null, next.ebullets, alpha, mkBullet);

  towers = next.towers.map(t => ({
    id: t[0], x: t[1], y: t[2], type: TOWER_NAMES[t[3]] || 'gatling',
    angle: t[4], color: TOWER_TYPES[TOWER_NAMES[t[3]] || 'gatling'].color,
    hp: t[5] || 0, maxHp: t[6] || 0, disabledT: t[7] || 0,
    range: 0, dmg: 0, rate: 1, fireCd: 0, slow: false, splash: 0
  }));

  coinsArr = next.coins.map(c => ({ id: c[0], x: c[1], y: c[2], v: c[3], life: 20 }));
  xpOrbs = next.xpOrbs.map(o => ({ id: o[0], x: o[1], y: o[2], v: o[3], life: 25, seed: o[4] }));
  hearts = next.hearts.map(h => ({ id: h[0], x: h[1], y: h[2], life: 15 }));
  meteors = next.meteors.map(mm => ({ id: mm[0], x: mm[1], y: mm[2], tx: mm[3], ty: mm[4], r: mm[5], vy: 300 }));
}

/** وضعیت کلیدهای فیزیکی (تزریق‌شده از main برای جلوگیری از وابستگی چرخه‌ای) */
let _keysFn = null;
export function setKeysReader(fn) { _keysFn = fn; }
function keysHeld(code) { return _keysFn ? _keysFn(code) : false; }
