/**
 * نقطه ورود: کانواس، ورودی کیبورد/ماوس، حلقه اصلی،
 * و اتصال حالت آنلاین (میزبان/میهمان) با اینترپولیشن اسنپ‌شات‌ها.
 */
import { W, H, clamp, mouse } from './utils.js';
import { initAudio, toggleMute, isMuted } from './audio.js';
import { net } from './net.js';
import { setCanvas, setViewport, getFit, render } from './render.js';
import * as ui from './ui.js';
import * as game from './game.js';
import {
  state, paused, mode, isHost, isGuest, placing, time, netKeys, touchInput,
  update, newGame, togglePause, tryPlaceAt, buyUpgrade, buyTowerCap, pickReward, pickBuff,
  setKeysReader, buildSnapshot, applySnapshot,
  setState, setPaused, setPlacing, setMode, setRoles, addTime,
  MODE_PLAY
} from './game.js';

const cv = document.getElementById('game');
setCanvas(cv);

/* ---------- کانواس تمام‌صفحه ---------- */
function resizeCanvas() {
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.max(1, Math.round(r.width * dpr));
  cv.height = Math.max(1, Math.round(r.height * dpr));
  setViewport(r.width, r.height, dpr);
  // محدوده میدان بازی برای چیدمان HUD و پنل موبایل
  const f = getFit();
  const root = document.documentElement.style;
  root.setProperty('--world-top', (r.top + f.oy).toFixed(1) + 'px');
  root.setProperty('--world-bottom', (r.top + f.oy + H * f.s).toFixed(1) + 'px');
}
addEventListener('resize', resizeCanvas);
addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
addEventListener('load', resizeCanvas);
if (window.ResizeObserver) new ResizeObserver(resizeCanvas).observe(cv);
resizeCanvas();

/* پیش‌لود فونت‌های کانواس */
if (document.fonts && document.fonts.load) {
  document.fonts.load('16px Lalezar');
  document.fonts.load('16px "Baloo Bhaijaan 2"');
  document.fonts.load('16px Fredoka');
}

/* ---------- ورودی ---------- */
const keys = {};
setKeysReader(code => !!keys[code]);

addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  initAudio();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state === MODE_PLAY && !isGuest) togglePause();
    else if (placing) { setPlacing(null); ui.updateShopUI(); }
  }
  if (e.code === 'KeyM') { toggleMute(); refreshMuteBtn(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === MODE_PLAY && !paused && !isGuest) togglePause();
});

function mousePos(e) {
  const r = cv.getBoundingClientRect();
  const f = getFit();
  mouse.x = clamp((e.clientX - r.left - f.ox) / f.s, 0, W);
  mouse.y = clamp((e.clientY - r.top - f.oy) / f.s, 0, H);
}
cv.addEventListener('mousemove', mousePos);
cv.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  mousePos(e);
  if (state === MODE_PLAY && !paused && placing) {
    if (isGuest) net.send({ type: 'action', action: 'place', tower: placing, x: mouse.x, y: mouse.y });
    else tryPlaceAt(mouse.x, mouse.y);
  }
});
cv.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (placing) { setPlacing(null); ui.updateShopUI(); }
});

/* ---------- کنترل لمسی (موبایل) ---------- */
const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 ||
  new URLSearchParams(location.search).get('touch') === '1';
if (isTouch) document.body.classList.add('touch');
const joyEl = document.getElementById('joyBase');
const joyKnob = document.getElementById('joyKnob');
const mMuteBtn = document.getElementById('mMute');
let joyId = null, joyCx = 0, joyCy = 0, joyMax = 40;

function refreshMuteBtn() {
  if (!mMuteBtn) return;
  mMuteBtn.textContent = isMuted() ? '🔇' : '🔊';
  mMuteBtn.setAttribute('aria-label', isMuted() ? 'روشن کردن صدا' : 'قطع صدا');
}

function setPlaying(on) {
  document.body.classList.toggle('playing', on);
  if (!on) document.body.classList.remove('placing');
}

function touchWorld(t) {
  const r = cv.getBoundingClientRect();
  const f = getFit();
  return {
    x: clamp((t.clientX - r.left - f.ox) / f.s, 0, W),
    y: clamp((t.clientY - r.top - f.oy) / f.s, 0, H),
    cx: t.clientX, cy: t.clientY
  };
}

/* جویاستیک ثابت پایین-چپ */
function joyReset() {
  joyId = null;
  joyEl.classList.remove('active');
  joyKnob.style.transform = 'translate(-50%,-50%)';
  touchInput.active = false; touchInput.dx = 0; touchInput.dy = 0;
}
function joyMove(clientX, clientY) {
  let dx = clientX - joyCx, dy = clientY - joyCy;
  const d = Math.hypot(dx, dy);
  if (d > joyMax) { dx = dx / d * joyMax; dy = dy / d * joyMax; }
  const dead = joyMax * 0.1;
  touchInput.active = true;
  touchInput.dx = Math.hypot(dx, dy) < dead ? 0 : dx / joyMax * 55;
  touchInput.dy = Math.hypot(dx, dy) < dead ? 0 : dy / joyMax * 55;
  joyKnob.style.transform = 'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' + dy.toFixed(1) + 'px))';
}
joyEl.addEventListener('touchstart', e => {
  e.preventDefault();
  e.stopPropagation();
  if (state !== MODE_PLAY || paused) return;
  initAudio();
  if (joyId !== null) return;
  const t = e.changedTouches[0];
  if (!t) return;
  joyId = t.identifier;
  const r = joyEl.getBoundingClientRect();
  joyCx = r.left + r.width / 2;
  joyCy = r.top + r.height / 2;
  joyMax = r.width * 0.29;
  joyEl.classList.add('active');
  joyMove(t.clientX, t.clientY);
}, { passive: false });
joyEl.addEventListener('touchmove', e => {
  e.preventDefault();
  e.stopPropagation();
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) joyMove(t.clientX, t.clientY);
  }
}, { passive: false });
joyEl.addEventListener('touchend', e => {
  for (const t of e.changedTouches) if (t.identifier === joyId) joyReset();
}, { passive: false });
joyEl.addEventListener('touchcancel', joyReset, { passive: false });

/* لمس روی نقشه: فقط برای ساخت برج (حرکت با جویاستیک ثابت است) */
cv.addEventListener('touchstart', e => {
  e.preventDefault();
  initAudio();
  if (state === MODE_PLAY && !paused && placing) {
    const t = e.changedTouches[0];
    if (!t) return;
    const p = touchWorld(t);
    mouse.x = p.x; mouse.y = p.y;
    if (isGuest) net.send({ type: 'action', action: 'place', tower: placing, x: p.x, y: p.y });
    else tryPlaceAt(p.x, p.y);
  }
}, { passive: false });
cv.addEventListener('touchmove', e => { e.preventDefault(); }, { passive: false });

document.getElementById('mPause').addEventListener('click', function () {
  this.blur();
  initAudio();
  if (isGuest) ui.toast('در بازی آنلاین فقط میزبان می‌تواند توقف کند');
  else togglePause();
});
mMuteBtn.addEventListener('click', function () {
  this.blur();
  initAudio();
  toggleMute();
  refreshMuteBtn();
});
refreshMuteBtn();

/* ---------- شروع حالت‌های محلی ---------- */
function localHint(m) {
  if (isTouch) {
    let h = m === 2
      ? '👥 بازیکن ۱: جویاستیک · بازیکن ۲: فلش‌های کیبورد · 🛒 فروشگاه: پایین-راست'
      : '📱 جویاستیک: پایین-چپ · 🛒 ساخت برج: پایین-راست';
    if (innerHeight > innerWidth) h += ' · برای تجربه بهتر گوشی را افقی بگیر';
    return h;
  }
  return m === 2 ? 'بازیکن ۱: WASD · بازیکن ۲: فلش‌ها · P توقف · M صدا' :
    m === 3 ? 'حرکت: WASD · هم‌تیمی کامپیوتری کنار تو می‌جنگد · P توقف · M صدا' :
    'حرکت: WASD · P توقف · M صدا';
}

function startLocal(m) {
  net.leave();
  setRoles(false, false);
  ui.hideAllOverlays();
  ui.hideOnline();
  newGame(m);
  setPlaying(true);
  ui.showShopPanel(true);
  ui.setHint(localHint(m));
}

/* ---------- حالت آنلاین ---------- */
const guestSync = {
  buf: [], first: true,
  push(snap) {
    this.buf.push({ s: snap, t: performance.now() });
    if (this.buf.length > 4) this.buf.shift();
  },
  frame(now) {
    const DELAY = 100;
    while (this.buf.length > 2 && this.buf[1].t < now - DELAY) this.buf.shift();
    const a = this.buf[0], b = this.buf[1];
    if (!b) return;
    const span = b.t - a.t || 66;
    const alpha = clamp((now - DELAY - a.t) / span, 0, 1);
    applySnapshot(a.s, b.s, alpha);
    syncGuestUI(b.s.meta);
  }
};

let lastMetaState = null;
function resetGuestSync() {
  guestSync.buf.length = 0;
  guestSync.first = true;
  lastMetaState = null;
}
function syncGuestUI(m) {
  if (guestSync.first) {
    guestSync.first = false;
    ui.hideAllOverlays();
    ui.hideOnline();
    setPlaying(true);
    ui.showShopPanel(true);
    ui.setHint(isTouch
      ? '📱 جویاستیک: پایین-چپ · 🛒 فروشگاه: پایین-راست · توقف فقط برای میزبان'
      : 'شما «میهمان» هستید — حرکت: WASD · P توقف فقط برای میزبان · M صدا');
  }
  if (m.state !== lastMetaState) {
    lastMetaState = m.state;
    if (m.state === 'OVER') ui.showGameOver(m.overStats);
    else if (m.state === 'REWARD') ui.showReward(m.rewardCards, m.rewardTxt);
    else if (m.state === 'LEVELUP') ui.showLevelUp(m.buffChoices, m.luSub);
    else if (m.state === MODE_PLAY) {
      if (ui.shown.over || ui.shown.reward || ui.shown.levelup) ui.hideGameOverlays();
      ui.showShopPanel();
    }
  }
}

function endOnline(reason) {
  if (!isGuest && !isHost) return;
  setRoles(false, false);
  setState('MENU');
  net.role = null;
  resetGuestSync();
  setPlaying(false);
  ui.hideAllOverlays();
  ui.hideOnline();
  ui.hideShopPanel();
  ui.showMenu();
  if (reason) ui.toast(reason);
}

function handleHostAction(m) {
  if (m.action === 'upgrade') buyUpgrade(m.id);
  else if (m.action === 'capacity') buyTowerCap();
  else if (m.action === 'place') tryPlaceAt(m.x, m.y, m.tower);
  else if (m.action === 'reward') { ui.hideGameOverlays(); pickReward(m.i); }
  else if (m.action === 'buff') { ui.hideGameOverlays(); pickBuff(m.id, m.rar); }
  else if (m.action === 'restart') restartOnline();
}
function restartOnline() {
  ui.hideGameOverlays();
  newGame(mode);
  setPlaying(true);
  ui.showShopPanel(true);
  net.send({ type: 'restart' });
}

net.onMessage = (m) => {
  switch (m.type) {
    case 'created':
      net.code = m.code;
      ui.setOnlineCode(m.code);
      ui.showOnlineWait('اتاق ساخته شد — منتظر بازیکن دوم باش', true);
      break;
    case 'joined':
      net.role = 'guest';
      resetGuestSync();
      setRoles(false, true);
      setMode(4);
      setState(MODE_PLAY);
      break;
    case 'peer-joined':
      ui.hideOnline();
      startHostGame();
      break;
    case 'error':
      ui.toast(m.msg);
      if (!isGuest && !isHost) ui.showOnlineMenu();
      break;
    case 'peer-left':
      endOnline('بازیکن دیگر بازی را ترک کرد');
      break;
    case 'snapshot':
      if (isGuest) guestSync.push(m.snap);
      break;
    case 'input':
      if (isHost) {
        netKeysUpdater(m.keys);
      }
      break;
    case 'action':
      if (isHost) handleHostAction(m);
      break;
    case 'restart':
      if (isGuest) {
        lastMetaState = null;
        ui.hideGameOverlays();
        setPlaying(true);
        ui.showShopPanel(true);
      }
      break;
  }
};
net.onClose = () => {
  if (isGuest || isHost) endOnline('اتصال قطع شد');
  else if (!document.getElementById('online').classList.contains('hidden')) {
    ui.hideOnline();
    ui.showMenu();
    ui.toast('اتصال به سرور قطع شد');
  }
};

function netKeysUpdater(k) {
  netKeys.up = !!k.u; netKeys.down = !!k.d; netKeys.left = !!k.l; netKeys.right = !!k.r;
}

function startHostGame() {
  setRoles(true, false);
  resetGuestSync();
  ui.hideAllOverlays();
  ui.hideOnline();
  newGame(4);
  setPlaying(true);
  ui.showShopPanel(true);
  ui.setHint(isTouch
    ? '📱 جویاستیک: پایین-چپ · 🛒 فروشگاه: پایین-راست · شما میزبان هستید'
    : 'شما «میزبان» هستید — حرکت: WASD · P توقف · M صدا');
}

function openOnline() {
  net.connect();
  ui.showOnlineMenu();
}

function onJoin(code) {
  code = (code || '').trim().toUpperCase();
  if (!code || code.length !== 4) { ui.toast('کد باید ۴ حرفی باشد'); return; }
  if (!net.connected) net.connect();
  ui.showOnlineWait('در حال اتصال به اتاق…', false);
  net.join(code);
}

function onCreate() {
  if (!net.connected) net.connect();
  ui.showOnlineWait('در حال ساخت اتاق…', false);
  net.create();
}

function onCancelOnline() {
  net.leave();
  ui.hideOnline();
  ui.showMenu();
}

/* ---------- دکمه‌های مشترک ---------- */
function onQuitToMenu() {
  setPaused(false);
  if (isHost || isGuest) {
    net.leave();
    setRoles(false, false);
  }
  setPlaying(false);
  ui.hideAllOverlays();
  ui.hideOnline();
  ui.hideShopPanel();
  ui.showMenu();
}

function onAgain() {
  if (isGuest) net.send({ type: 'action', action: 'restart' });
  else {
    if (isHost) { restartOnline(); }
    else {
      ui.hideGameOverlays();
      newGame(mode);
      setPlaying(true);
      ui.showShopPanel(true);
    }
  }
}

function onBackToMenuOnline() {
  onQuitToMenu();
}

ui.initUI({
  onStartLocal: startLocal,
  onOpenOnline: openOnline,
  onJoin,
  onCreate,
  onCancelOnline,
  onQuitToMenu,
  onAgain,
  onOnlineBack: onCancelOnline,
  onBackToMenuOnline
});

/* ---------- حلقه اصلی ---------- */
let last = performance.now();
let snapT = 0, inputT = 0, lastInput = '';

function loop(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;

  // شبیه‌سازی: فقط میزبان/محلی و فقط در حالت PLAY
  // روی صفحه‌های کوچک، وقتی پنل فروشگاه بازی را می‌پوشاند، بازی موقتاً متوقف می‌شود
  const shopBlocking = document.body.classList.contains('shop-paused');
  if (state === MODE_PLAY && !paused && !isGuest && !shopBlocking) {
    update(dt);
  }

  // میهمان: همیشه اسنپ‌شات بگیر و رندر کن (حتی در اورلی‌های LEVELUP/REWARD/OVER)
  if (isGuest && mode === 4 && !paused) {
    addTime(dt);
    guestSync.frame(now);
    // ارسال ورودی
    inputT += dt;
    if (inputT >= 1 / 20) {
      inputT = 0;
      const k = {
        u: !!(keys['KeyW'] || keys['ArrowUp'] || (touchInput.active && touchInput.dy < -16)),
        d: !!(keys['KeyS'] || keys['ArrowDown'] || (touchInput.active && touchInput.dy > 16)),
        l: !!(keys['KeyA'] || keys['ArrowLeft'] || (touchInput.active && touchInput.dx < -16)),
        r: !!(keys['KeyD'] || keys['ArrowRight'] || (touchInput.active && touchInput.dx > 16))
      };
      const s = (k.u ? 1 : 0) + '' + (k.d ? 1 : 0) + (k.l ? 1 : 0) + (k.r ? 1 : 0);
      if (s !== lastInput) {
        lastInput = s;
        net.send({ type: 'input', keys: k });
      }
    }
  }

  // میزبان: ارسال اسنپ‌شات در همه حالت‌های بازی (حتی وقتی اورلی باز است)
  if (isHost && mode === 4 && net.ws && net.ws.readyState === 1) {
    snapT += dt;
    if (snapT >= 1 / 15) {
      snapT = 0;
      net.send({ type: 'snapshot', snap: buildSnapshot() });
    }
  }

  render();
  ui.updateShopUI();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

/* ---------- پل دیباگ/تست (دسترسی از کنسول مرورگر) ---------- */
window.__game = game;
window.__net = net;
window.__ui = ui;
