/**
 * رابط کاربری DOM: منو، فروشگاه، اورلی‌های توقف/جایزه/ارتقا/پایان و صفحه آنلاین.
 * اکشن‌های بازی (خرید، ساخت برج، انتخاب باف) را به game.js یا net.js می‌فرستد.
 */
import { $, fa, fa1 } from './utils.js';
import { SFX, initAudio } from './audio.js';
import { net } from './net.js';
import { paintTowerArt } from './render.js';
import {
  state, paused, mode, isGuest, coins, towers, placing, diff, plv,
  chapter, stage, kills, towerCap, capLevel, nextCapCost, buyTowerCap, CAP_MAX,
  bossActive,
  DIFFS, TOWER_TYPES, CARDS, RARITY, BUFFS, buffs, hooks,
  togglePause, selectTower, pickReward, pickBuff, setDiff,
  setPlacing, MODE_PLAY
} from './game.js';

/* وضعیت نمایش اورلی‌ها (برای همگام‌سازی میهمان) */
export const shown = { over: false, reward: false, levelup: false, pause: false };

/* وضعیت پنل فروشگاه */
let shopVisible = false;
let shopOpen = false;

const isDockWidth = () => window.matchMedia('(min-width:1080px)').matches;

function relayout() {
  window.dispatchEvent(new Event('resize'));
}

function syncShopState() {
  const shop = $('#shop'), toggle = $('#shopToggle');
  if (!shop || !toggle) return;
  const open = shopVisible && shopOpen;
  shop.classList.toggle('hidden', !open);
  toggle.classList.toggle('hidden', !shopVisible || open);
  document.body.classList.toggle('shop-open', open);
  document.body.classList.toggle('shop-paused', open && !isDockWidth() && mode !== 4);
}

export function setShopOpen(open) {
  const next = !!open;
  const changed = next !== shopOpen;
  shopOpen = next;
  syncShopState();
  if (changed) relayout();
}

export function hideAllOverlays() {
  document.querySelectorAll('.overlay').forEach(o => o.classList.add('hidden'));
  shown.over = shown.reward = shown.levelup = shown.pause = false;
}

export function showShopPanel(autoOpen) {
  shopVisible = true;
  if (autoOpen === true) shopOpen = isDockWidth();
  else if (autoOpen === false) shopOpen = false;
  syncShopState();
  if (autoOpen === true) relayout();
}

export function hideShopPanel() {
  const wasOpen = shopOpen;
  shopVisible = false;
  shopOpen = false;
  if (placing) setPlacing(null);
  document.body.classList.remove('placing');
  const bar = $('#placeBar');
  if (bar) bar.classList.add('hidden');
  syncShopState();
  if (wasOpen) relayout();
}

export function showMenu() {
  hideAllOverlays();
  hideShopPanel();
  $('#menu').classList.remove('hidden');
  const bs = localStorage.getItem('towerrush_best') || localStorage.getItem('arena_best');
  let txt = bs ? ('🏆 رکورد تو: ' + fa(+bs)) : 'هنوز رکوردی ثبت نشده — اولین قهرمان باش!';
  const bestStage = +localStorage.getItem('arena_best_stage') || 0;
  if (bestStage > 0) {
    const ch = Math.min(4, Math.floor((bestStage - 1) / 8) + 1);
    const st = ((bestStage - 1) % 8) + 1;
    txt += ' · بهترین پیشرفت: فصل ' + fa(ch) + ' مرحله ' + fa(st);
  }
  $('#bestScore').textContent = txt;
}

let hintTimer = 0;
export function setHint(txt) {
  const el = $('#hintBar');
  el.textContent = txt;
  el.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.classList.remove('show'), 8000);
}

/* ===================== فروشگاه ===================== */
const SHOP_CATS = [
  { id: 'atk', icon: '⚔️', name: 'تهاجمی' },
  { id: 'ctrl', icon: '❄️', name: 'کنترل' },
  { id: 'sup', icon: '🛠️', name: 'ویژه' }
];
let activeShopCat = 'atk';
let capBtnEl = null;

function towerStatChips(t) {
  const out = [];
  if (t.income) {
    out.push('🪙 ' + fa(t.income));
    out.push('⏱ ' + fa(t.incomeRate) + 's');
  } else if (t.support) {
    out.push('🎯 ' + fa(t.range));
    out.push('✨ +' + fa(Math.round(t.support * 100)) + '٪');
  } else if (t.auraSlow && t.auraSlow < 1) {
    out.push('🎯 ' + fa(t.range));
    out.push('🧊 ' + fa(Math.round((1 - t.auraSlow) * 100)) + '٪');
  } else {
    out.push('⚔️ ' + fa(t.dmg));
    out.push('🎯 ' + fa(t.range));
    out.push('⚡ ' + fa1(t.rate));
  }
  return out.map(s => '<i>' + s + '</i>').join('');
}

function paintCardArt(cv, type) {
  const g = cv.getContext('2d');
  const def = TOWER_TYPES[type];
  if (!g || !def) return;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, 42, 42);
  const rg = g.createRadialGradient(21, 21, 2, 21, 21, 22);
  rg.addColorStop(0, def.color + '55');
  rg.addColorStop(1, def.color + '00');
  g.fillStyle = rg;
  g.fillRect(0, 0, 42, 42);
  const shooter = ['gatling', 'sniper', 'cannon', 'laser', 'flame', 'mortar', 'tesla'].includes(def.shape);
  paintTowerArt(g, type, 21, 22, shooter ? -0.65 : 0, 0.62, 1.4);
}

export function setShopTab(cat) {
  if (!SHOP_CATS.some(c => c.id === cat)) return;
  activeShopCat = cat;
  document.querySelectorAll('#shopTabs .shop-tab').forEach(b => {
    const on = b.dataset.cat === cat;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  document.querySelectorAll('#towerBtns .tower-pane').forEach(p => {
    p.classList.toggle('hidden', p.dataset.cat !== cat);
  });
}

export function buildShop() {
  const tb = $('#towerBtns'), tabs = $('#shopTabs');
  tb.innerHTML = '';
  tabs.innerHTML = '';

  for (const c of SHOP_CATS) {
    const count = Object.values(TOWER_TYPES).filter(t => t.cat === c.id).length;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'shop-tab';
    b.dataset.cat = c.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', 'false');
    b.setAttribute('aria-label', c.name + ' — ' + fa(count) + ' مورد');
    b.innerHTML = '<span>' + c.icon + '</span>' + c.name + '<b>' + fa(count) + '</b>';
    b.addEventListener('click', () => {
      b.blur();
      setShopTab(c.id);
      SFX.buy();
    });
    tabs.appendChild(b);
  }

  const panes = {};
  for (const c of SHOP_CATS) {
    const pane = document.createElement('div');
    pane.className = 'tower-pane';
    pane.dataset.cat = c.id;
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-label', c.name);
    tb.appendChild(pane);
    panes[c.id] = pane;
  }

  for (const k in TOWER_TYPES) {
    const t = TOWER_TYPES[k];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'shop-btn';
    b.title = t.name + ' — ' + t.desc;
    b.innerHTML =
      '<span class="sb-art-wrap"><canvas class="sb-art" width="84" height="84" aria-hidden="true"></canvas></span>' +
      '<span class="sb-main">' +
        '<span class="sb-top"><b>' + t.name + '</b>' +
          '<em class="sb-tag" style="color:' + t.color + ';background:' + t.color + '1f;border-color:' + t.color + '44">' + t.tag + '</em>' +
        '</span>' +
        '<small>' + t.desc + '</small>' +
        '<span class="sb-meta">' + towerStatChips(t) + '</span>' +
        '<span class="sb-lock hidden"></span>' +
      '</span>' +
      '<span class="cost">🪙 ' + fa(t.cost) + '</span>';

    const wrap = b.querySelector('.sb-art-wrap');
    wrap.style.background = 'radial-gradient(circle at 50% 38%,' + t.color + '33,rgba(8,12,24,.55) 72%)';
    wrap.style.boxShadow = 'inset 0 0 16px ' + t.color + '22';
    paintCardArt(b.querySelector('canvas'), k);

    b.addEventListener('click', () => {
      b.blur();
      selectTower(k);
      updateShopUI();
      if (placing && !isDockWidth()) setShopOpen(false);
    });
    (panes[t.cat] || panes.atk).appendChild(b);
    t.btn = b;
  }

  // کارت افزایش ظرفیت ساخت (خرید مکرر با سکه زیاد)
  const cap = document.createElement('button');
  cap.type = 'button';
  cap.className = 'shop-btn cap-btn';
  cap.innerHTML =
    '<span class="sb-art-wrap cap-art" aria-hidden="true">🏗️</span>' +
    '<span class="sb-main">' +
      '<span class="sb-top"><b>افزایش ظرفیت</b><em class="sb-tag cap-tag">ساخت</em></span>' +
      '<small>یک جای ساخت بیشتر تا پایان این بازی</small>' +
      '<span class="sb-meta"><i id="capProgress">۱۴ → ۱۵</i><i>🏰 تا ۲۰ برج</i></span>' +
    '</span>' +
    '<span class="cost" id="capCost">🪙 ۲۵۰</span>';
  cap.addEventListener('click', () => {
    cap.blur();
    if (isGuest) net.send({ type: 'action', action: 'capacity' });
    else buyTowerCap();
    updateShopUI();
  });
  (panes.sup || panes.atk).appendChild(cap);
  capBtnEl = cap;

  setShopTab(activeShopCat);
}

let lastShopSig = '';
export function updateShopUI() {
  document.body.classList.toggle('boss-fight', !!bossActive);
  const sig = coins + '|' + placing + '|' + towers.length + '|' + kills + '|' + towerCap + '|' + capLevel;
  if (sig === lastShopSig) return;
  lastShopSig = sig;

  const walletTxt = '💰 ' + fa(coins);
  const wallet = $('#wallet');
  if (wallet) wallet.textContent = walletTxt;
  const mini = $('#shopCoins');
  if (mini) mini.textContent = '💰 ' + fa(coins);
  const capEl = $('#towerCap');
  if (capEl) {
    capEl.textContent = '🏰 ' + fa(towers.length) + '/' + fa(towerCap);
    capEl.classList.toggle('full', towers.length >= towerCap);
  }

  for (const k in TOWER_TYPES) {
    const t = TOWER_TYPES[k];
    if (!t.btn) continue;
    const locked = !!t.unlockKills && kills < t.unlockKills;
    t.btn.disabled = locked || coins < t.cost || towers.length >= towerCap;
    t.btn.classList.toggle('locked', locked);
    t.btn.classList.toggle('selected', placing === k);
    const lockEl = t.btn.querySelector('.sb-lock');
    const metaEl = t.btn.querySelector('.sb-meta');
    if (lockEl && metaEl) {
      lockEl.classList.toggle('hidden', !locked);
      metaEl.classList.toggle('hidden', locked);
      if (locked) lockEl.textContent = '🔒 ' + fa(kills) + ' / ' + fa(t.unlockKills) + ' کشته';
    }
  }

  // کارت افزایش ظرفیت
  if (capBtnEl) {
    const cost = nextCapCost();
    const maxed = towerCap >= CAP_MAX;
    capBtnEl.disabled = maxed || coins < cost;
    const costEl = capBtnEl.querySelector('#capCost');
    if (costEl) costEl.textContent = maxed ? '✔ بیشینه' : ('🪙 ' + fa(cost));
    const prog = capBtnEl.querySelector('#capProgress');
    if (prog) prog.textContent = maxed ? (fa(towerCap) + ' برج') : (fa(towerCap) + ' → ' + fa(towerCap + 1));
  }

  // نوار ساخت برج
  const showPlace = !!placing && state === MODE_PLAY && !paused;
  document.body.classList.toggle('placing', showPlace);
  const bar = $('#placeBar');
  if (bar) bar.classList.toggle('hidden', !showPlace);
  if (showPlace) {
    const t = TOWER_TYPES[placing];
    if (t) $('#placeTxt').textContent = t.icon + ' ' + t.name + ' — روی نقشه بزن';
  }
}

/* ===================== اورلی‌های بازی ===================== */
export function showGameOver(stats) {
  shown.over = true;
  const win = !!stats.win;
  const best = stats.isBest
    ? '<span class="new-best">رکورد جدید!</span>'
    : (win ? '<span class="new-best">پیروزی کامل!</span>' : '');
  const icon = $('#goIcon'), title = $('#goTitle');
  if (icon) icon.textContent = win ? '🏆' : '💀';
  if (title) title.textContent = win ? 'پیروزی!' : 'پایان بازی';
  $('#goStats').innerHTML =
    '<div class="stat big"><span>🏆 امتیاز</span><b>' + fa(stats.score) + '</b>' + best + '</div>' +
    '<div class="stat"><span>📖 فصل</span><b>' + fa(stats.chapter || 1) + '</b></div>' +
    '<div class="stat"><span>🏁 مرحله</span><b>' + fa(stats.stage || 1) + '</b></div>' +
    '<div class="stat"><span>💀 نابودشده</span><b>' + fa(stats.kills) + '</b></div>' +
    '<div class="stat"><span>🔥 بهترین کمبو</span><b>×' + fa(stats.maxCombo) + '</b></div>' +
    '<div class="stat"><span>✨ باف‌ها</span><b>' + fa(stats.buffs) + '</b></div>' +
    '<div class="stat"><span>⭐ سطح</span><b>' + fa(stats.plv) + '</b></div>' +
    '<div class="stat"><span>🪙 سکه‌ها</span><b>' + fa(stats.coins) + '</b></div>' +
    '<div class="stat"><span>🎯 سختی</span><b>' + stats.diff + '</b></div>';
  $('#reward').classList.add('hidden');
  $('#levelup').classList.add('hidden');
  $('#pause').classList.add('hidden');
  hideShopPanel();
  $('#gameover').classList.remove('hidden');
}

export function hideGameOverlays() {
  shown.over = false; shown.reward = false; shown.levelup = false;
  $('#gameover').classList.add('hidden');
  $('#reward').classList.add('hidden');
  $('#levelup').classList.add('hidden');
  $('#pause').classList.add('hidden');
}

export function showReward(cardIndices, txt) {
  shown.reward = true;
  $('#rewardTxt').textContent = txt || ('فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' تمام شد!');
  const box = $('#cards');
  box.innerHTML = '';
  for (const i of cardIndices) {
    const c = CARDS[i];
    if (!c) continue;
    const d = document.createElement('div');
    d.className = 'card';
    d.innerHTML = '<div class="ic">' + c.icon + '</div><h3>' + c.name + '</h3><p>' + c.desc + '</p>';
    d.addEventListener('click', () => {
      if (isGuest) net.send({ type: 'action', action: 'reward', i });
      else {
        $('#reward').classList.add('hidden');
        shown.reward = false;
        pickReward(i);
      }
    });
    box.appendChild(d);
  }
  $('#reward').classList.remove('hidden');
}

export function showLevelUp(choices, subTxt) {
  shown.levelup = true;
  $('#luSub').textContent = subTxt || 'سطح ' + fa(plv) + ' — یکی از ۳ باف را انتخاب کن';
  const box = $('#luCards');
  box.innerHTML = '';
  for (const ch of choices) {
    const id = ch.id, rar = ch.rar, def = BUFFS[id], cur = buffs[id];
    const col = rar === 'ace' ? '#ffd24a' : RARITY[rar].color;
    const nextLv = cur ? Math.min(3, cur.lv + 1) : 1;
    const d = document.createElement('div');
    d.className = 'lu-card' + (rar === 'ace' ? ' ace' : '');
    d.style.borderColor = col;
    d.style.boxShadow = '0 0 18px ' + col + '55, inset 0 0 30px ' + col + '11';
    d.innerHTML = '<div class="rar" style="color:' + col + ';border-color:' + col + '">' + RARITY[rar].name + '</div>' +
      '<div class="ic">' + def.icon + '</div><h3>' + def.name + '</h3><p>' + def.desc(nextLv, RARITY[rar].mul) + '</p>' +
      '<div class="lvl">' + (cur ? ('سطح ' + fa(cur.lv) + ' ← <b>' + fa(nextLv) + '</b>') : '<b>سطح ۱</b>') + '</div>';
    d.addEventListener('click', () => {
      if (isGuest) net.send({ type: 'action', action: 'buff', id, rar });
      else {
        $('#levelup').classList.add('hidden');
        shown.levelup = false;
        pickBuff(id, rar);
      }
    });
    box.appendChild(d);
  }
  $('#levelup').classList.remove('hidden');
}

export function setPauseOverlay(p) {
  shown.pause = p;
  $('#pause').classList.toggle('hidden', !p);
}

/* ===================== صفحه آنلاین ===================== */
export function showOnlineMenu() {
  hideAllOverlays();
  $('#onlineMenu').classList.remove('hidden');
  $('#onlineWait').classList.add('hidden');
  $('#online').classList.remove('hidden');
}

export function showOnlineWait(txt, showCode) {
  $('#waitTxt').textContent = txt;
  $('#codeBox').classList.toggle('hidden', !showCode);
  const tip = $('#codeTip');
  if (tip) tip.classList.toggle('hidden', !showCode);
  $('#onlineMenu').classList.add('hidden');
  $('#onlineWait').classList.remove('hidden');
  $('#online').classList.remove('hidden');
}

export function setOnlineCode(code) { $('#codeBox').textContent = code; }

export function hideOnline() { $('#online').classList.add('hidden'); }

export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._tm);
  toast._tm = setTimeout(() => t.classList.add('hidden'), 3000);
}

/* ===================== اتصال هوک‌ها و دکمه‌ها ===================== */
export function initUI({ onStartLocal, onOpenOnline, onJoin, onCreate, onCancelOnline, onQuitToMenu, onAgain, onOnlineBack, onBackToMenuOnline }) {
  // هوک‌های بازی → UI
  hooks.updateShopUI = updateShopUI;
  hooks.onLevelUp = showLevelUp;
  hooks.onReward = showReward;
  hooks.onGameOver = showGameOver;
  hooks.onPause = setPauseOverlay;

  buildShop();
  buildDiffBtns();

  $('#btn1p').addEventListener('click', function () { this.blur(); onStartLocal(1); });
  $('#btn2p').addEventListener('click', function () { this.blur(); onStartLocal(2); });
  $('#btnAI').addEventListener('click', function () { this.blur(); onStartLocal(3); });
  $('#btnOnline').addEventListener('click', function () { this.blur(); onOpenOnline(); });
  $('#btnCreate').addEventListener('click', function () { this.blur(); onCreate(); });
  $('#btnJoin').addEventListener('click', function () { this.blur(); onJoin($('#codeInput').value); });
  $('#codeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') onJoin($('#codeInput').value); });
  $('#btnCancelOnline').addEventListener('click', function () { this.blur(); onCancelOnline(); });
  $('#btnOnlineBack').addEventListener('click', function () { this.blur(); onOnlineBack(); });
  $('#btnResume').addEventListener('click', function () { this.blur(); togglePause(); });
  $('#btnQuit').addEventListener('click', function () { this.blur(); onQuitToMenu(); });
  $('#btnAgain').addEventListener('click', function () { this.blur(); onAgain(); });
  $('#btnMenu').addEventListener('click', function () { this.blur(); onBackToMenuOnline(); });

  $('#shopToggle').addEventListener('click', function () {
    this.blur();
    setShopOpen(true);
  });
  $('#shopClose').addEventListener('click', function () {
    this.blur();
    setShopOpen(false);
  });
  $('#placeCancel').addEventListener('click', function () {
    this.blur();
    setPlacing(null);
    updateShopUI();
  });

  document.addEventListener('click', () => initAudio(), { once: true });
  document.addEventListener('keydown', () => initAudio(), { once: true });
  addEventListener('resize', () => { if (shopVisible) syncShopState(); });

  showMenu();
}

function buildDiffBtns() {
  const box = $('#diffBtns');
  DIFFS.forEach((d, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'diff-btn' + (i === diff ? ' active' : '');
    b.textContent = d.name;
    b.addEventListener('click', () => {
      b.blur();
      setDiff(i);
      document.querySelectorAll('#diffBtns .diff-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      SFX.buy();
    });
    box.appendChild(b);
  });
}
