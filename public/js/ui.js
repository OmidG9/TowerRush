/**
 * رابط کاربری DOM: منو، فروشگاه، اورلی‌های توقف/جایزه/ارتقا/پایان و صفحه آنلاین.
 * اکشن‌های بازی (خرید، ساخت برج، انتخاب باف) را به game.js یا net.js می‌فرستد.
 */
import { $, fa } from './utils.js';
import { SFX, initAudio } from './audio.js';
import { net } from './net.js';
import {
  state, paused, mode, isGuest, coins, towers, placing, diff, plv, pendingUp,
  DIFFS, TOWER_TYPES, SHOP_UPGRADES, CARDS, RARITY, BUFFS, buffs, hooks,
  newGame, togglePause, selectTower, buyUpgrade, pickReward, pickBuff, setDiff,
  MODE_PLAY
} from './game.js';

/* وضعیت نمایش اورلی‌ها (برای همگام‌سازی میهمان) */
export const shown = { over: false, reward: false, levelup: false, pause: false };

export function hideAllOverlays() {
  document.querySelectorAll('.overlay').forEach(o => o.classList.add('hidden'));
  shown.over = shown.reward = shown.levelup = shown.pause = false;
}

export function showShopPanel() {
  $('#shop').classList.remove('hidden');
  $('#shopToggle').classList.remove('hidden');
}

export function hideShopPanel() {
  $('#shop').classList.add('hidden');
  $('#shopToggle').classList.add('hidden');
}

export function showMenu() {
  hideAllOverlays();
  hideShopPanel();
  $('#menu').classList.remove('hidden');
  const bs = localStorage.getItem('arena_best');
  $('#bestScore').textContent = bs ? ('🏆 رکورد تو: ' + fa(+bs)) : 'هنوز رکوردی ثبت نشده — اولین قهرمان باش!';
}

export function setHint(txt) { $('#hintBar').textContent = txt; }

/* ===================== فروشگاه ===================== */
export function buildShop() {
  const tb = $('#towerBtns'), ub = $('#upgBtns');
  for (const k in TOWER_TYPES) {
    const t = TOWER_TYPES[k];
    const b = document.createElement('button');
    b.className = 'shop-btn';
    b.innerHTML = '<span>' + t.icon + ' ' + t.name + '</span><small>' + t.desc + '</small><span class="cost">🪙 ' + fa(t.cost) + '</span>';
    b.addEventListener('click', () => {
      b.blur();
      selectTower(k);
      updateShopUI();
    });
    tb.appendChild(b);
    t.btn = b;
  }
  for (const u of SHOP_UPGRADES) {
    const b = document.createElement('button');
    b.className = 'shop-btn';
    b.innerHTML = '<span>' + u.name + '</span><small>' + u.desc + '</small><span class="cost">🪙 ' + fa(u.cost) + '</span>';
    b.addEventListener('click', () => {
      b.blur();
      if (isGuest) net.send({ type: 'action', action: 'upgrade', id: u.id });
      else buyUpgrade(u.id);
      updateShopUI();
    });
    ub.appendChild(b);
    u.btn = b;
  }
}

export function updateShopUI() {
  const wallet = $('#wallet');
  if (wallet) wallet.textContent = '💰 ' + fa(coins);
  for (const k in TOWER_TYPES) {
    const t = TOWER_TYPES[k];
    if (!t.btn) continue;
    t.btn.disabled = coins < t.cost || towers.length >= 10;
    t.btn.style.outline = placing === k ? '2px solid #ff9f43' : '';
  }
  for (const u of SHOP_UPGRADES) {
    if (!u.btn) continue;
    u.btn.querySelector('.cost').textContent = '🪙 ' + fa(u.cost);
    u.btn.disabled = coins < u.cost || u.bought;
    if (u.bought) u.btn.style.opacity = '.3';
  }
}

/* ===================== اورلی‌های بازی ===================== */
export function showGameOver(stats) {
  shown.over = true;
  $('#goStats').innerHTML =
    '🏆 امتیاز: <b>' + fa(stats.score) + '</b>' + (stats.isBest ? ' <span style="color:#5aff8a">(رکورد جدید!)</span>' : '') + '<br>' +
    '📈 مرحله: <b>' + fa(stats.level) + '</b> · موج: <b>' + fa(stats.wave) + '</b><br>' +
    '💀 دشمنان نابودشده: <b>' + fa(stats.kills) + '</b><br>' +
    '✨ باف‌ها: <b>' + fa(stats.buffs) + '</b> · سطح: <b>' + fa(stats.plv) + '</b><br>' +
    '🔥 بهترین کمبو: <b>×' + fa(stats.maxCombo) + '</b> · سختی: <b>' + stats.diff + '</b><br>' +
    '🪙 سکه‌های جمع‌شده: <b>' + fa(stats.coins) + '</b>';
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
  $('#rewardTxt').textContent = txt || ('مرحله ' + fa(0) + ' تمام شد!');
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
    $('#shop').classList.toggle('hidden');
    this.classList.toggle('collapsed');
    this.blur();
  });

  document.addEventListener('click', () => initAudio(), { once: true });
  document.addEventListener('keydown', () => initAudio(), { once: true });

  showMenu();
}

function buildDiffBtns() {
  const box = $('#diffBtns');
  DIFFS.forEach((d, i) => {
    const b = document.createElement('button');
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
