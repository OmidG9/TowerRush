/**
 * رندر: همه رسم روی Canvas. وضعیت را مستقیم از game.js می‌خواند
 * (با Live Binding ماژول‌های ES همیشه آخرین مقدار را می‌بیند).
 */
import { W, H, rand, clamp, fa, en, dist2, mouse } from './utils.js';
import {
  state, paused, mode, level, currentWave, wavesTotal, phase, interT, waveMod,
  bossActive, bossRef, coins, kills, combo, comboT, xp, xpNext, plv, buffs,
  placing, time, shake, bannerTxt, bannerSub, bannerT, diff,
  chapter, stage, BOSSES, CHAPTERS, towerCap,
  players, enemies, bullets, ebullets, towers, coinsArr, hearts, particles, dmgTexts,
  xpOrbs, meteors, beams, rings,
  DIFFS, WAVE_MODS, ETYPES, TOWER_TYPES, RARITY, BUFFS, bufDroneLv, bufShieldLv,
  MODE_MENU, MODE_PLAY
} from './game.js';

/* ---------- ویوپورت تمام‌صفحه ---------- */
let ctx = null;
let vw = 960, vh = 600, vdpr = 1;
const dots = [];

export function setCanvas(c) { ctx = c.getContext('2d'); }

/** main بعد از هر resize این را صدا می‌زند */
export function setViewport(w, h, dpr) {
  vw = w; vh = h; vdpr = dpr;
  dots.length = 0;
  for (let i = 0; i < 40; i++) {
    dots.push({ x: Math.random() * vw, y: Math.random() * vh, s: 0.3 + Math.random() * 0.9, p: Math.random() * 6.28 });
  }
}

/** تبدیل مختصات صفحه → دنیای بازی (برای ماوس) */
export function getFit() {
  const s = Math.min(vw / W, vh / H);
  return { s, ox: (vw - W * s) / 2, oy: (vh - H * s) / 2 };
}

function drawCircle(x, y, r, fill, stroke, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}

/** مستطیل گوشه‌گرد (سازگار با مرورگرهای قدیمی‌تر) */
function roundRect(x, y, w, h, r, fill, stroke, lw) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, rr);
  else {
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  return { x, y, w, h };
}

const UI_FONT = '"Baloo Bhaijaan 2", Vazirmatn, Tahoma, sans-serif';
const NUM_FONT = 'Fredoka, "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
const TAU = Math.PI * 2;

/**
 * رسم شکل اختصاصی هر برج/سازه.
 * هم روی میدان بازی و هم برای تصویر کوچک فروشگاه استفاده می‌شود.
 */
export function paintTowerArt(g, type, x, y, angle, scale, tm) {
  const def = TOWER_TYPES[type] || TOWER_TYPES.gatling;
  const col = def.color || '#7fd0ff';
  const a = angle || 0;
  const t = tm || 0;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // سکو و سایه
  g.save();
  g.shadowColor = col;
  g.shadowBlur = 9;
  g.fillStyle = 'rgba(6,10,20,.92)';
  g.beginPath(); g.arc(0, 3, 15.5, 0, TAU); g.fill();
  g.restore();
  g.globalAlpha = .22; g.fillStyle = col;
  g.beginPath(); g.arc(0, 3, 12.5, 0, TAU); g.fill();
  g.globalAlpha = .85; g.strokeStyle = col; g.lineWidth = 1.6;
  g.beginPath(); g.arc(0, 3, 15, 0, TAU); g.stroke();
  g.globalAlpha = .10; g.fillStyle = '#fff';
  g.beginPath(); g.arc(-4, -2, 8, 0, TAU); g.fill();
  g.globalAlpha = 1;

  switch (def.shape || 'gatling') {
    case 'gatling': {
      g.save(); g.rotate(a);
      for (const off of [-0.17, 0, 0.17]) {
        g.save(); g.rotate(off);
        g.fillStyle = '#d8ecff'; g.fillRect(3, -2, 21, 4);
        g.fillStyle = 'rgba(10,20,36,.55)'; g.fillRect(20, -2, 4, 4);
        g.restore();
      }
      g.fillStyle = col; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
      g.fillStyle = '#0a1220'; g.beginPath(); g.arc(0, 0, 3.2, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-1.5, -1.5, 1.2, 0, TAU); g.fill();
      g.restore();
      break;
    }
    case 'frost': {
      g.save(); g.rotate(t * .45);
      for (let i = 0; i < 6; i++) {
        g.rotate(TAU / 6);
        g.fillStyle = 'rgba(190,248,255,.88)';
        g.beginPath(); g.moveTo(4, 0); g.lineTo(13, 2.6); g.lineTo(18, 0); g.lineTo(13, -2.6); g.closePath(); g.fill();
        g.strokeStyle = '#dffaff'; g.lineWidth = .8; g.stroke();
      }
      g.fillStyle = '#e9ffff'; g.beginPath(); g.arc(0, 0, 4.6, 0, TAU); g.fill();
      g.globalAlpha = .65; g.strokeStyle = col; g.lineWidth = 1.3;
      g.beginPath(); g.arc(0, 0, 8 + Math.sin(t * 3) * .8, 0, TAU); g.stroke();
      g.restore();
      break;
    }
    case 'sniper': {
      g.save(); g.rotate(a);
      g.fillStyle = '#37455e'; g.fillRect(-7, -5, 15, 10);
      g.fillStyle = '#dce8ff'; g.fillRect(2, -1.4, 31, 2.8);
      g.fillStyle = col; g.fillRect(19, -2.6, 11, 5.2);
      g.fillStyle = '#0b111e'; g.fillRect(-3, -7.5, 9, 4.2);
      g.fillStyle = '#9fe8ff'; g.fillRect(-1, -6.6, 2, 2);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(31, 0, 1.3, 0, TAU); g.fill();
      g.restore();
      break;
    }
    case 'cannon': {
      g.save(); g.rotate(a);
      g.fillStyle = '#5b4024'; g.fillRect(-5, -7.5, 16, 15);
      g.fillStyle = col; g.fillRect(8, -5.5, 19, 11);
      g.fillStyle = '#2d2010'; g.beginPath(); g.arc(27, 0, 6.2, 0, TAU); g.fill();
      g.fillStyle = '#ffd9a0'; g.beginPath(); g.arc(27, 0, 3, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(11, -4.4, 12, 1.6);
      g.restore();
      break;
    }
    case 'laser': {
      g.save(); g.rotate(a);
      g.globalAlpha = .22; g.fillStyle = col;
      g.beginPath(); g.moveTo(2, -10); g.lineTo(28, 0); g.lineTo(2, 10); g.closePath(); g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = col; g.lineWidth = 1.6; g.stroke();
      g.fillStyle = '#2b1633'; g.fillRect(-7, -4.5, 12, 9);
      g.fillStyle = col; g.fillRect(-5, -2.5, 7, 5);
      g.shadowColor = col; g.shadowBlur = 9;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(19, 0, 3, 0, TAU); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(21, -1, 7, 2);
      g.restore();
      break;
    }
    case 'tesla': {
      g.save();
      g.strokeStyle = col; g.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        g.beginPath(); g.ellipse(0, -2 - i * 4.5, 9 - i * 1.1, 2.6, 0, 0, TAU); g.stroke();
      }
      g.fillStyle = '#171231'; g.fillRect(-1.6, -17, 3.2, 19);
      g.shadowColor = col; g.shadowBlur = 10;
      g.fillStyle = col; g.beginPath(); g.arc(0, -17, 4.2, 0, TAU); g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(220,255,255,.9)'; g.lineWidth = 1;
      for (let k = 0; k < 2; k++) {
        g.beginPath(); let px = 0, py = -17; g.moveTo(px, py);
        for (let i = 0; i < 3; i++) { px += (i % 2 ? 1 : -1) * (5 + k * 2); py += 4.5; g.lineTo(px, py); }
        g.stroke();
      }
      g.restore();
      break;
    }
    case 'flame': {
      g.save(); g.rotate(a);
      g.fillStyle = '#412515'; g.beginPath(); g.arc(0, 1, 11.5, 0, TAU); g.fill();
      g.strokeStyle = col; g.lineWidth = 1.6; g.stroke();
      g.fillStyle = col; g.fillRect(4, -4.5, 13, 9);
      g.fillStyle = '#2a160c'; g.beginPath(); g.arc(17, 0, 3.5, 0, TAU); g.fill();
      const fl = 5 + Math.sin(t * 13) * 1.8;
      g.globalAlpha = .9; g.fillStyle = 'rgba(255,140,40,.92)';
      g.beginPath(); g.ellipse(22, 0, fl, fl * .55, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,235,130,.95)';
      g.beginPath(); g.arc(22, 0, Math.max(1.6, fl * .4), 0, TAU); g.fill();
      g.globalAlpha = 1;
      g.restore();
      break;
    }
    case 'mortar': {
      g.save(); g.rotate(a);
      g.fillStyle = '#4a361b'; g.fillRect(-7, -8.5, 15, 17);
      g.fillStyle = col; g.fillRect(4, -6, 17, 12);
      g.fillStyle = '#251c0c'; g.beginPath(); g.arc(22, 0, 5.6, 0, TAU); g.fill();
      g.fillStyle = '#ffd08a'; g.beginPath(); g.arc(22, 0, 2.5, 0, TAU); g.fill();
      g.fillStyle = '#2b2111'; g.fillRect(-9, -10, 6, 20);
      g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(7, -4.7, 10, 1.4);
      g.restore();
      break;
    }
    case 'poison': {
      g.save();
      g.fillStyle = 'rgba(9,28,18,.96)'; g.beginPath(); g.arc(0, 2, 13, 0, TAU); g.fill();
      g.strokeStyle = col; g.lineWidth = 1.8; g.stroke();
      g.fillStyle = 'rgba(125,255,90,.28)'; g.beginPath(); g.arc(0, 3, 9.4, 0, TAU); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(0, 3, 5.6, 0, TAU); g.fill();
      for (let i = 0; i < 3; i++) {
        const bx = Math.sin(t * 2.2 + i * 2.1) * 6;
        const by = -3 - i * 3.4 + Math.sin(t * 3 + i) * 1.4;
        g.globalAlpha = .8; g.fillStyle = '#c7ffb0';
        g.beginPath(); g.arc(bx, by, 1.5 + i * .35, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#2e4a30'; g.fillRect(-2, -16, 4, 6);
      g.fillStyle = col; g.beginPath(); g.arc(0, -16, 2.6, 0, TAU); g.fill();
      g.restore();
      break;
    }
    case 'pylon': {
      g.save();
      for (let i = 0; i < 3; i++) {
        const aa = i * TAU / 3 + Math.PI / 6;
        const px = Math.cos(aa) * 10, py = Math.sin(aa) * 7.5 + 1;
        g.save(); g.translate(px, py); g.rotate(aa + Math.PI / 2);
        g.fillStyle = col; g.beginPath(); g.moveTo(0, -6.5); g.lineTo(4.2, 3); g.lineTo(-4.2, 3); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(0, -5); g.lineTo(1.4, 0); g.lineTo(-1.4, 0); g.closePath(); g.fill();
        g.restore();
      }
      const pulse = 4.5 + Math.sin(t * 3.2) * 1.4;
      g.shadowColor = col; g.shadowBlur = 8;
      g.fillStyle = 'rgba(235,255,255,.9)'; g.beginPath(); g.arc(0, 1, pulse, 0, TAU); g.fill();
      g.shadowBlur = 0;
      g.globalAlpha = .7; g.strokeStyle = col; g.lineWidth = 1.3;
      g.beginPath(); g.arc(0, 1, 9 + Math.sin(t * 3.2) * 1.2, 0, TAU); g.stroke();
      g.restore();
      break;
    }
    case 'totem': {
      g.save();
      g.fillStyle = '#3b2a1b'; g.fillRect(-5, -16, 10, 24);
      g.fillStyle = '#5a4128'; g.fillRect(-6.5, -4, 13, 4);
      g.fillStyle = col;
      g.beginPath(); g.moveTo(-5, -4); g.lineTo(-13, 4); g.lineTo(-4, 4); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(5, -4); g.lineTo(13, 4); g.lineTo(4, 4); g.closePath(); g.fill();
      g.fillStyle = '#1a2430'; g.beginPath(); g.arc(0, -10, 5.4, 0, TAU); g.fill();
      g.shadowColor = col; g.shadowBlur = 11;
      g.fillStyle = '#eafff8'; g.beginPath(); g.arc(0, -10, 3, 0, TAU); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = '#0a1420'; g.beginPath(); g.arc(0, -10, 1.2, 0, TAU); g.fill();
      g.restore();
      break;
    }
    case 'bank': {
      g.save();
      g.fillStyle = 'rgba(58,40,12,.97)';
      g.beginPath();
      if (g.roundRect) g.roundRect(-13, -10, 26, 21, 5); else g.rect(-13, -10, 26, 21);
      g.fill();
      g.strokeStyle = col; g.lineWidth = 1.6; g.stroke();
      g.fillStyle = 'rgba(255,210,74,.14)';
      g.beginPath();
      if (g.roundRect) g.roundRect(-9, -6.5, 18, 14, 3); else g.rect(-9, -6.5, 18, 14);
      g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(0, 1.5, 5.6, 0, TAU); g.fill();
      g.fillStyle = '#503708'; g.beginPath(); g.arc(0, 1.5, 2.7, 0, TAU); g.fill();
      g.fillStyle = '#ffe28a'; g.fillRect(-4, -13.5, 8, 4);
      g.globalAlpha = .7 + Math.sin(t * 4) * .3; g.fillStyle = '#fff6c0';
      g.beginPath(); g.arc(9, -8, 1.3, 0, TAU); g.fill();
      g.globalAlpha = 1;
      g.restore();
      break;
    }
    case 'obelisk':
    default: {
      g.save();
      g.fillStyle = 'rgba(30,20,50,.97)';
      g.beginPath(); g.moveTo(0, -20); g.lineTo(7, -8); g.lineTo(5, 6); g.lineTo(-5, 6); g.lineTo(-7, -8); g.closePath(); g.fill();
      g.strokeStyle = col; g.lineWidth = 1.6; g.stroke();
      const glow = .6 + Math.sin(t * 4) * .3;
      g.globalAlpha = glow; g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = col;
      g.beginPath(); g.moveTo(0, -14.5); g.lineTo(3.2, -5); g.lineTo(0, 1); g.lineTo(-3.2, -5); g.closePath(); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,.8)';
      g.beginPath(); g.arc(0, -7, 1.4, 0, TAU); g.fill();
      g.globalAlpha = 1;
      g.restore();
      break;
    }
  }
  g.restore();
}


/** رسم اعداد با جهت LTR تا در متن RTL جابه‌جا نشوند */
function drawNum(txt, x, y) {
  const d = ctx.direction;
  ctx.direction = 'ltr';
  ctx.fillText(txt, x, y);
  ctx.direction = d;
}

function bossOfChapter() {
  return BOSSES[Math.max(0, Math.min(BOSSES.length - 1, chapter - 1))] || BOSSES[0];
}

function resistText(res) {
  return Object.keys(res || {}).map(k => (TOWER_TYPES[k] && TOWER_TYPES[k].icon) || '🛡️').join(' ');
}

function drawAmbient(f) {
  const t = performance.now() / 1000;
  // پایه
  const g = ctx.createLinearGradient(0, 0, 0, vh);
  g.addColorStop(0, '#0c1124');
  g.addColorStop(0.55, '#070a15');
  g.addColorStop(1, '#090c1b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, vw, vh);
  // هاله‌های رنگی پشت میدان
  const arw = W * f.s, arh = H * f.s;
  const acx = f.ox + arw / 2, acy = f.oy + arh / 2;
  const r1 = ctx.createRadialGradient(acx, acy, Math.min(arw, arh) * 0.15, acx, acy, Math.max(arw, arh) * 0.85);
  r1.addColorStop(0, 'rgba(70,120,255,0.10)'); r1.addColorStop(1, 'rgba(70,120,255,0)');
  ctx.fillStyle = r1; ctx.fillRect(0, 0, vw, vh);
  const r2 = ctx.createRadialGradient(acx, acy, Math.min(arw, arh) * 0.1, acx, acy, Math.max(arw, arh) * 0.65);
  r2.addColorStop(0, 'rgba(255,159,67,0.05)'); r2.addColorStop(1, 'rgba(255,159,67,0)');
  ctx.fillStyle = r2; ctx.fillRect(0, 0, vw, vh);
  // شبکه محو
  ctx.strokeStyle = 'rgba(100,140,230,0.05)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= vw; x += 44) { ctx.moveTo(x, 0); ctx.lineTo(x, vh); }
  for (let y = 0; y <= vh; y += 44) { ctx.moveTo(0, y); ctx.lineTo(vw, y); }
  ctx.stroke();
  // نقطه‌های شناور
  for (const d of dots) {
    const dx = d.x + Math.sin(t * 0.12 + d.p) * 14;
    const dy = d.y + Math.cos(t * 0.1 + d.p * 1.7) * 14;
    const a = 0.1 + 0.08 * Math.sin(t * 0.8 + d.p * 3);
    ctx.fillStyle = 'rgba(150,190,255,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(dx, dy, d.s * 1.6, 0, 6.283);
    ctx.fill();
  }
}

function tooltipDraw(title, body, x, y) {
  ctx.font = 'bold 12px "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
  const w1 = ctx.measureText(title).width;
  ctx.font = '11px "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
  const w2 = ctx.measureText(body).width;
  const tw = Math.max(w1, w2) + 18;
  const tx = clamp(x - tw / 2, 6, W - tw - 6);
  const ty = y - 44;
  ctx.fillStyle = 'rgba(10,14,26,0.92)';
  ctx.strokeStyle = '#35466e';
  if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(tx, ty, tw, 40, 8); ctx.fill(); ctx.stroke(); }
  else { ctx.fillRect(tx, ty, tw, 40); ctx.strokeRect(tx, ty, tw, 40); }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 12px "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
  ctx.fillText(title, x, ty + 15);
  ctx.fillStyle = '#aab6d0';
  ctx.font = '11px "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
  ctx.fillText(body, x, ty + 31);
}

export function render() {
  const f = getFit();
  // ===== ۱) صفحه: محیط اطراف میدان =====
  ctx.setTransform(vdpr, 0, 0, vdpr, 0, 0);
  drawAmbient(f);
  // ===== ۲) دنیای بازی (مختصات ۹۶۰×۶۰۰) =====
  ctx.setTransform(f.s * vdpr, 0, 0, f.s * vdpr, f.ox * vdpr, f.oy * vdpr);
  ctx.clearRect(-8, -8, W + 16, H + 16);
  const sx = shake > 0 ? rand(-shake, shake) : 0;
  const sy = shake > 0 ? rand(-shake, shake) : 0;
  ctx.save();
  ctx.translate(sx, sy);
  // پس‌زمینه میدان
  const bgG = ctx.createLinearGradient(0, 0, 0, H);
  bgG.addColorStop(0, '#10142b');
  bgG.addColorStop(0.5, '#0c101f');
  bgG.addColorStop(1, '#0a0d1b');
  ctx.fillStyle = bgG; ctx.fillRect(-20, -20, W + 40, H + 40);
  ctx.strokeStyle = 'rgba(80,110,180,0.08)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  // قاب میدان: هاله نئونی + گوشه‌های طلایی
  ctx.strokeStyle = 'rgba(150,180,255,0.4)'; ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(90,150,255,0.55)'; ctx.shadowBlur = 16;
  ctx.strokeRect(2, 2, W - 4, H - 4);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,210,74,0.9)'; ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  const ck = 30, m2 = 10;
  const corner = (cx2, cy2, dx2, dy2) => {
    ctx.beginPath();
    ctx.moveTo(cx2 + dx2 * ck, cy2);
    ctx.lineTo(cx2, cy2);
    ctx.lineTo(cx2, cy2 + dy2 * ck);
    ctx.stroke();
  };
  corner(m2, m2, 1, 1); corner(W - m2, m2, -1, 1);
  corner(m2, H - m2, 1, -1); corner(W - m2, H - m2, -1, -1);
  // قلب‌ها
  for (const h of hearts) {
    ctx.save(); ctx.translate(h.x, h.y);
    ctx.font = '16px "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('❤️', 0, Math.sin(time * 4) * 2);
    ctx.restore();
  }
  // سکه‌ها
  for (const c of coinsArr) {
    const tw = Math.abs(Math.sin(time * 5 + c.v * 7));
    ctx.save(); ctx.translate(c.x, c.y); ctx.scale(0.3 + 0.7 * tw, 1);
    drawCircle(0, 0, 7, '#ffd24a', '#b8860b', 1.5);
    drawCircle(-2, -2, 2.5, '#fff0b0', null);
    ctx.restore();
  }
  // کره‌های XP
  for (const o of xpOrbs) {
    const tw = 0.7 + 0.3 * Math.sin(time * 6 + o.seed);
    ctx.save();
    ctx.shadowColor = '#b18cff'; ctx.shadowBlur = 10;
    drawCircle(o.x, o.y, 5 * tw, '#7d5aff', '#b18cff', 1);
    ctx.restore();
  }
  // شهاب‌ها
  for (const m of meteors) {
    ctx.globalAlpha = 0.3;
    drawCircle(m.tx, m.ty, 18, null, '#ff8a3b', 2);
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.shadowColor = '#ff8a3b'; ctx.shadowBlur = 14;
    drawCircle(m.x, m.y, m.r, '#ff8a3b', '#ffd24a', 2);
    ctx.restore();
  }
  // هاله سازه‌های پشتیبانی و کنترلی
  for (const t of towers) {
    if (t.disabledT > 0) continue;
    const def = TOWER_TYPES[t.type] || TOWER_TYPES.gatling;
    const auraR = def.range || t.range || 0;
    if (def.support) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
      ctx.save();
      ctx.globalAlpha = 0.045 + pulse * 0.03;
      ctx.fillStyle = def.color;
      drawCircle(t.x, t.y, auraR, def.color, null);
      ctx.globalAlpha = 0.16 + pulse * 0.08;
      ctx.strokeStyle = def.color; ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 7]); ctx.lineDashOffset = -time * 16;
      drawCircle(t.x, t.y, auraR, null, def.color, 1.2);
      ctx.restore();
    } else if (def.auraSlow && def.auraSlow < 1) {
      ctx.save();
      ctx.globalAlpha = 0.05;
      drawCircle(t.x, t.y, auraR, def.color, null);
      ctx.globalAlpha = 0.2;
      ctx.setLineDash([2, 5]); ctx.lineDashOffset = time * 10;
      drawCircle(t.x, t.y, auraR, null, def.color, 1.1);
      ctx.restore();
    } else if (def.income) {
      ctx.save();
      ctx.globalAlpha = 0.12 + Math.sin(time * 2.5) * 0.04;
      drawCircle(t.x, t.y, 22 + Math.sin(time * 2.5) * 2, 'rgba(255,210,74,.45)', null);
      ctx.restore();
    }
  }
  // برج‌ها و سازه‌ها (شکل اختصاصی هر نوع)
  for (const t of towers) {
    paintTowerArt(ctx, t.type, t.x, t.y, t.angle || 0, 1, time);
    if (t.maxHp && t.hp < t.maxHp) {
      const bw = 30, bh = 4, bx = t.x - bw / 2, by = t.y - 27;
      const frac = clamp(t.hp / t.maxHp, 0, 1);
      ctx.fillStyle = 'rgba(4,8,15,.8)'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = frac > .5 ? '#5aff8a' : (frac > .25 ? '#ffd24a' : '#ff5a5a');
      ctx.fillRect(bx + 1, by + 1, (bw - 2) * frac, bh - 2);
    }
    if (t.disabledT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(time * 12) * 0.2;
      ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      drawCircle(t.x, t.y, 22, null, '#c084fc', 2);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(t.x - 8, t.y - 28); ctx.lineTo(t.x - 2, t.y - 20); ctx.lineTo(t.x - 7, t.y - 14);
      ctx.moveTo(t.x + 8, t.y - 28); ctx.lineTo(t.x + 2, t.y - 20); ctx.lineTo(t.x + 7, t.y - 14);
      ctx.stroke();
      ctx.restore();
    }
  }
  // دشمن‌ها
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    ctx.save(); ctx.translate(e.x, e.y);
    if (e.type === 'boss') {
      const B = BOSSES[Math.max(0, Math.min(BOSSES.length - 1, chapter - 1))] || BOSSES[0];
      const kind = e.bossKind || B.kind;
      ctx.save();
      ctx.shadowColor = e.color || B.color; ctx.shadowBlur = 22;
      ctx.globalAlpha = .18;
      drawCircle(0, 0, e.r + 16, e.color || B.color, null);
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      if (kind === 'colossus') {
        ctx.rotate(e.angle * 0.08);
        // شانه‌ها و مشت‌های سنگی
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(side * (e.r + 5), e.r * 0.52);
          drawCircle(0, 0, e.r * 0.3, '#6b3f1f', '#3d2210', 2.5);
          ctx.fillStyle = '#9a6636';
          for (let i = 0; i < 3; i++) drawCircle(side * (i - 1) * 4, -5, 3, '#9a6636', null);
          ctx.restore();
        }
        // بدن ناهموار سنگی
        ctx.fillStyle = '#8a5630';
        ctx.strokeStyle = '#4a2a12'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 20; i++) {
          const a = i / 20 * Math.PI * 2;
          const rr = i % 2 === 0 ? e.r + 17 : e.r - 7;
          const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        drawCircle(0, 0, e.r - 4, '#6b3f1f', '#3d2210', 2);
        ctx.fillStyle = 'rgba(190,125,65,.35)';
        drawCircle(-e.r * .28, -e.r * .28, e.r * .5, 'rgba(190,125,65,.35)', null);
        // شاخ‌ها
        ctx.fillStyle = '#4a2a12';
        ctx.beginPath();
        ctx.moveTo(-e.r * .7, -e.r * .62); ctx.lineTo(-e.r * 1.02, -e.r * 1.25); ctx.lineTo(-e.r * .32, -e.r * .82); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(e.r * .7, -e.r * .62); ctx.lineTo(e.r * 1.02, -e.r * 1.25); ctx.lineTo(e.r * .32, -e.r * .82); ctx.closePath(); ctx.fill();
        // ترک‌ها و رگه‌های گدازه
        ctx.strokeStyle = 'rgba(255,175,95,.8)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-e.r * .5, -e.r * .4); ctx.lineTo(-e.r * .22, -e.r * .05); ctx.lineTo(-e.r * .45, e.r * .3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(e.r * .5, -e.r * .35); ctx.lineTo(e.r * .2, 0); ctx.lineTo(e.r * .4, e.r * .35); ctx.stroke();
        // چشم‌های درخشان
        ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 12;
        drawCircle(-e.r * .28, -e.r * .12, e.r * .12, '#ffd24a', '#7a3a10', 2);
        drawCircle(e.r * .28, -e.r * .12, e.r * .12, '#ffd24a', '#7a3a10', 2);
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#3a1a08';
        drawCircle(-e.r * .28, -e.r * .12, e.r * .05, '#3a1a08', null);
        drawCircle(e.r * .28, -e.r * .12, e.r * .05, '#3a1a08', null);
        ctx.strokeStyle = '#3a1a08'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, e.r * .3, e.r * .18, 0, Math.PI); ctx.stroke();
      } else if (kind === 'queen') {
        ctx.save(); ctx.rotate(time * 0.18);
        ctx.strokeStyle = 'rgba(180,245,255,.75)'; ctx.lineWidth = 2;
        for (let i = 0; i < 12; i++) {
          ctx.rotate(Math.PI / 6);
          ctx.beginPath(); ctx.moveTo(e.r + 2, 0); ctx.lineTo(e.r + 15, 3); ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = '#4a7f9f';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 - Math.PI / 2;
          const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#d8fbff'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#9fe8ff';
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2 - Math.PI / 2;
          const px = Math.cos(a) * (e.r + 12), py = Math.sin(a) * (e.r + 12) - 6;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
          ctx.lineTo(Math.cos(a + .3) * e.r, Math.sin(a + .3) * e.r - 6);
        }
        ctx.closePath(); ctx.globalAlpha = .85; ctx.fill(); ctx.globalAlpha = 1;
        drawCircle(0, 0, e.r * .45, '#d8fbff', '#8fe8ff', 2);
        drawCircle(-12, -8, 4, '#1a4a6a', null); drawCircle(12, -8, 4, '#1a4a6a', null);
      } else if (kind === 'mech') {
        ctx.save(); ctx.rotate(-time * 0.3);
        ctx.strokeStyle = 'rgba(200,220,255,.55)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, e.r + 12, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2;
          drawCircle(Math.cos(a) * (e.r + 12), Math.sin(a) * (e.r + 12), 3.5, '#dce8ff', null);
        }
        ctx.restore();
        ctx.fillStyle = '#58657c';
        ctx.strokeStyle = '#d9e6ff'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + Math.PI / 6;
          const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1d2636'; ctx.fillRect(-e.r * .55, -e.r * .22, e.r * 1.1, e.r * .44);
        drawCircle(0, 0, e.r * .28, '#ff5a5a', '#ffd24a', 2);
        ctx.fillStyle = '#fff'; drawCircle(-4, -3, 3, '#fff', null);
        ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -e.r); ctx.lineTo(0, -e.r - 18); ctx.stroke();
        drawCircle(0, -e.r - 19, 3, '#ff5a5a', null);
      } else {
        ctx.save(); ctx.rotate(time * .4);
        ctx.strokeStyle = 'rgba(200,140,255,.75)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, e.r + 18, e.r * .42, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 0, e.r + 10, e.r * .78, 0.8, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        const g = ctx.createRadialGradient(-8, -8, 4, 0, 0, e.r);
        g.addColorStop(0, '#f0d5ff'); g.addColorStop(.35, '#a84fff'); g.addColorStop(1, '#2a0f4a');
        drawCircle(0, 0, e.r, g, '#d9a6ff', 2.5);
        ctx.globalAlpha = .75 + Math.sin(time * 5) * .25;
        drawCircle(0, 0, e.r * .34, '#fff', null);
        ctx.globalAlpha = 1;
        for (let i = 0; i < 3; i++) {
          const a = time * 1.5 + i * Math.PI * 2 / 3;
          drawCircle(Math.cos(a) * (e.r + 18), Math.sin(a) * (e.r * .42), 4, '#c084fc', null);
        }
      }
      if (e.shieldT > 0) {
        ctx.globalAlpha = .55 + Math.sin(time * 8) * .2;
        drawCircle(0, 0, e.r + 20, null, '#bfefff', 3);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    } else if (e.type === 'saboteur') {
      ctx.save(); ctx.rotate(e.angle || 0);
      ctx.fillStyle = '#a85f24';
      ctx.strokeStyle = '#5a2f0e'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(e.r + 2, 0); ctx.lineTo(-e.r * .75, e.r); ctx.lineTo(-e.r * .35, 0); ctx.lineTo(-e.r * .75, -e.r);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffb347';
      drawCircle(-e.r * .35, 0, e.r * .55, '#ffb347', '#ffe0a8', 1.5);
      ctx.strokeStyle = 'rgba(255,215,140,.8)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(-e.r * .35, 0, e.r * .8, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      // نشانه هدف‌گیری برج‌ها
      ctx.save();
      ctx.strokeStyle = 'rgba(255,90,90,.85)'; ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.arc(0, 0, e.r + 7, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff5a5a'; ctx.font = 'bold 12px ' + UI_FONT; ctx.textAlign = 'center';
      ctx.fillText('!', 0, -e.r - 12);
      ctx.restore();
    } else if (e.type === 'brute') {
      ctx.save(); ctx.rotate((e.angle || 0) * 0.12);
      ctx.fillStyle = '#7666c9'; ctx.strokeStyle = '#2f246b'; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + Math.PI / 6;
        i === 0 ? ctx.moveTo(Math.cos(a) * e.r, Math.sin(a) * e.r) : ctx.lineTo(Math.cos(a) * e.r, Math.sin(a) * e.r);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#a496ff';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + Math.PI / 6;
        i === 0 ? ctx.moveTo(Math.cos(a) * e.r * .62, Math.sin(a) * e.r * .62) : ctx.lineTo(Math.cos(a) * e.r * .62, Math.sin(a) * e.r * .62);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a2c72';
      ctx.beginPath(); ctx.moveTo(-e.r * .7, -e.r * .45); ctx.lineTo(-e.r * 1.05, -e.r * 1.05); ctx.lineTo(-e.r * .3, -e.r * .65); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(e.r * .7, -e.r * .45); ctx.lineTo(e.r * 1.05, -e.r * 1.05); ctx.lineTo(e.r * .3, -e.r * .65); ctx.closePath(); ctx.fill();
      drawCircle(0, 0, e.r * .18, '#ffd24a', null);
      ctx.restore();
    } else if (e.type === 'swarm') {
      ctx.save(); ctx.rotate(e.angle || 0);
      ctx.fillStyle = e.color; ctx.strokeStyle = '#7a5c10'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(e.r + 2, 0); ctx.lineTo(-e.r * .8, e.r * .8); ctx.lineTo(-e.r * .4, 0); ctx.lineTo(-e.r * .8, -e.r * .8); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,245,190,.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-e.r * .3, 0); ctx.lineTo(-e.r * 1.5, -e.r * .7); ctx.moveTo(-e.r * .3, 0); ctx.lineTo(-e.r * 1.5, e.r * .7); ctx.stroke();
      ctx.restore();
    } else if (e.type === 'blinker') {
      ctx.save(); ctx.rotate(time * 1.8);
      ctx.strokeStyle = 'rgba(99,230,255,.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(0, 0, e.r + 6, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]); ctx.restore();
      ctx.save(); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#24768c'; ctx.strokeStyle = '#bff7ff'; ctx.lineWidth = 2;
      ctx.fillRect(-e.r * .68, -e.r * .68, e.r * 1.36, e.r * 1.36);
      ctx.strokeRect(-e.r * .68, -e.r * .68, e.r * 1.36, e.r * 1.36);
      ctx.restore();
      drawCircle(0, 0, e.r * .3, '#e5ffff', null);
    } else if (e.type === 'jammer') {
      ctx.save();
      drawCircle(0, 0, e.r, '#3b2456', '#c084fc', 2);
      ctx.strokeStyle = '#e9d5ff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -e.r); ctx.lineTo(0, -e.r - 9); ctx.stroke();
      ctx.fillStyle = '#c084fc'; drawCircle(0, -e.r - 12, 4, '#c084fc', '#f3e8ff', 1);
      ctx.strokeStyle = 'rgba(233,213,255,.9)';
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        let px = 0, py = -e.r - 12;
        ctx.moveTo(px, py);
        for (let i = 0; i < 3; i++) { px += (i % 2 ? 1 : -1) * (5 + k * 2); py += 5; ctx.lineTo(px, py); }
        ctx.stroke();
      }
      drawCircle(0, 0, e.r * .3, '#c084fc', null);
      ctx.restore();
    } else if (e.type === 'warden') {
      ctx.save();
      ctx.fillStyle = '#806316'; ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -e.r); ctx.lineTo(e.r * .85, -e.r * .55); ctx.lineTo(e.r * .62, e.r * .5);
      ctx.lineTo(0, e.r * 1.02); ctx.lineTo(-e.r * .62, e.r * .5); ctx.lineTo(-e.r * .85, -e.r * .55);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd24a';
      ctx.beginPath();
      ctx.moveTo(0, -e.r * .62); ctx.lineTo(e.r * .45, -e.r * .3); ctx.lineTo(e.r * .32, e.r * .32);
      ctx.lineTo(0, e.r * .65); ctx.lineTo(-e.r * .32, e.r * .32); ctx.lineTo(-e.r * .45, -e.r * .3);
      ctx.closePath(); ctx.fill();
      drawCircle(0, 0, e.r * .18, '#3b2a08', null);
      ctx.restore();
    } else {
      if (e.type === 'grunt') drawCircle(0, 0, e.r, e.color, '#7a1e2a', 2);
      else if (e.type === 'fast') {
        ctx.rotate(e.seed * 2);
        ctx.beginPath();
        ctx.moveTo(e.r, 0); ctx.lineTo(-e.r * 0.8, e.r * 0.7); ctx.lineTo(-e.r * 0.8, -e.r * 0.7);
        ctx.closePath();
        ctx.fillStyle = e.color; ctx.fill(); ctx.strokeStyle = '#7a5c10'; ctx.lineWidth = 2; ctx.stroke();
      }
      else if (e.type === 'tank') {
        ctx.fillStyle = e.color;
        ctx.fillRect(-e.r, -e.r, e.r * 2, e.r * 2);
        ctx.strokeStyle = '#4a1e6a'; ctx.lineWidth = 2; ctx.strokeRect(-e.r, -e.r, e.r * 2, e.r * 2);
      }
      else if (e.type === 'spitter') {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = i / 4 * Math.PI * 2 + Math.PI / 4;
          const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = e.color; ctx.fill(); ctx.strokeStyle = '#1e5a2a'; ctx.lineWidth = 2; ctx.stroke();
      }
      else if (e.type === 'mini') drawCircle(0, 0, e.r, e.color, '#2a5a1e', 1.5);
      else if (e.type === 'splitter') {
        drawCircle(0, 0, e.r, e.color, '#2a5a1e', 2);
        drawCircle(-e.r * 0.6, -e.r * 0.5, e.r * 0.4, e.color, null);
        drawCircle(e.r * 0.6, -e.r * 0.3, e.r * 0.35, e.color, null);
        drawCircle(0, e.r * 0.6, e.r * 0.35, e.color, null);
      }
      else if (e.type === 'bomber') {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2;
          const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = e.color; ctx.fill(); ctx.strokeStyle = '#7a3a10'; ctx.lineWidth = 2; ctx.stroke();
        drawCircle(0, 0, e.r * 0.4, '#ffd24a', null);
        ctx.fillStyle = '#7a3a10';
        ctx.fillRect(-1, -e.r - 5, 2, 7);
      }
      else if (e.type === 'charger') {
        ctx.beginPath();
        ctx.moveTo(e.r, 0); ctx.lineTo(-e.r * 0.7, e.r * 0.8); ctx.lineTo(-e.r * 0.4, 0); ctx.lineTo(-e.r * 0.7, -e.r * 0.8);
        ctx.closePath();
        ctx.fillStyle = e.color; ctx.fill(); ctx.strokeStyle = '#7a1e4a'; ctx.lineWidth = 2; ctx.stroke();
      }
      else if (e.type === 'healer') {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = i / 4 * Math.PI * 2 + Math.PI / 4;
          const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = e.color; ctx.fill(); ctx.strokeStyle = '#1e5a4a'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#0d1120';
        ctx.fillRect(-2, -e.r * 0.6, 4, e.r * 1.2);
        ctx.fillRect(-e.r * 0.6, -2, e.r * 1.2, 4);
      }
      // چشم‌ها
      if (!['brute', 'swarm', 'blinker', 'jammer', 'warden'].includes(e.type)) {
        ctx.fillStyle = '#fff';
        drawCircle(-e.r * 0.35, -e.r * 0.3, Math.max(2, e.r * 0.2), '#fff', null);
        drawCircle(e.r * 0.35, -e.r * 0.3, Math.max(2, e.r * 0.2), '#fff', null);
      }
    }
    if (e.elite) {
      ctx.shadowColor = '#ffd24a'; ctx.shadowBlur = 10;
      drawCircle(0, 0, e.r + 4, null, 'rgba(255,210,74,0.9)', 2);
      ctx.shadowBlur = 0;
    }
    if (e.armor > 0) drawCircle(0, 0, e.r + 7, null, 'rgba(160,180,255,0.7)', 1.5);
    if (e.slow > 0) drawCircle(0, 0, e.r + 3, null, 'rgba(120,200,255,0.7)', 2);
    if (e.freeze > 0) drawCircle(0, 0, e.r + 5, 'rgba(180,245,255,0.18)', 'rgba(220,255,255,0.9)', 2);
    if (e.wardT > 0) drawCircle(0, 0, e.r + 6, null, 'rgba(255,210,74,0.8)', 2);
    if (e.burn) drawCircle(0, 0, e.r + 3, null, e.burn.poison ? 'rgba(125,255,90,0.7)' : 'rgba(255,140,60,0.7)', 1.5);
    if (e.hitFlash > 0) drawCircle(0, 0, e.r, 'rgba(255,255,255,' + (e.hitFlash * 6) + ')', null);
    ctx.restore();
    // نوار جان دشمن
    if (e.hp < e.maxHp && e.type !== 'boss') {
      const w = e.r * 2.2, f = e.hp / e.maxHp;
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(e.x - w / 2, e.y - e.r - 8, w, 4);
      ctx.fillStyle = e.elite ? '#ffd24a' : (f > 0.5 ? '#5aff8a' : (f > 0.25 ? '#ffd24a' : '#ff5a5a'));
      ctx.fillRect(e.x - w / 2, e.y - e.r - 8, w * f, 4);
    }
  }
  // بازیکن‌ها
  for (const p of players) {
    if (!p.alive) {
      if (mode >= 2 && p.respawnT > 0) {
        ctx.globalAlpha = 0.35;
        drawCircle(p.x, p.y, p.r, p.color, null);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#aab6d0'; ctx.font = 'bold 13px "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center';
        ctx.fillText('بازگشت تا ' + Math.ceil(p.respawnT), p.x, p.y - 24);
      }
      continue;
    }
    if (p.inv > 0 && Math.floor(time * 15) % 2 === 0) ctx.globalAlpha = 0.45;
    drawCircle(p.x, p.y, p.r, p.color, '#0d1120', 2);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.aim);
    ctx.fillStyle = '#e8ecf5';
    ctx.fillRect(2, -3.5, p.r + 8, 7);
    ctx.restore();
    drawCircle(p.x, p.y, p.r * 0.55, 'rgba(255,255,255,0.25)', null);
    if (p.hurtFlash > 0) drawCircle(p.x, p.y, p.r + 3, null, 'rgba(255,60,60,' + (p.hurtFlash * 2) + ')', 3);
    // پهپادهای جنگی
    for (let i = 0; i < bufDroneLv; i++) {
      const da = time * 2.2 + i / Math.max(1, bufDroneLv) * Math.PI * 2;
      const dx = p.x + Math.cos(da) * 36, dy = p.y + Math.sin(da) * 36;
      ctx.save(); ctx.translate(dx, dy); ctx.rotate(da + Math.PI / 2);
      ctx.fillStyle = '#7dffa0';
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2a5a3a'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }
    if (bufShieldLv > 0) {
      ctx.globalAlpha = p.shieldCd <= 0 ? 0.55 + 0.2 * Math.sin(time * 6) : 0.18;
      drawCircle(p.x, p.y, p.r + 6, null, '#7dfcff', 2);
    }
    ctx.globalAlpha = 1;
  }
  // گلوله‌ها
  for (const b of bullets) {
    ctx.save();
    ctx.shadowColor = b.color; ctx.shadowBlur = 8;
    drawCircle(b.x, b.y, b.r, b.color, null);
    ctx.restore();
  }
  for (const b of ebullets) {
    ctx.save();
    ctx.shadowColor = b.color; ctx.shadowBlur = 6;
    drawCircle(b.x, b.y, b.r, b.color, 'rgba(255,255,255,0.6)', 1);
    ctx.restore();
  }
  // لیزر و حلقه‌های انفجار
  for (const b of beams) {
    const a = clamp(b.life / 0.22, 0, 1);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,60,120,' + a + ')';
    ctx.lineWidth = 4; ctx.shadowColor = '#ff5a7a'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5; ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.restore();
  }
  for (const r of rings) {
    ctx.globalAlpha = clamp(r.life / r.maxLife, 0, 1);
    drawCircle(r.x, r.y, r.r, null, r.color, 3);
    ctx.globalAlpha = 1;
  }
  // ذرات
  for (const pa of particles) {
    ctx.globalAlpha = clamp(pa.life / pa.maxLife, 0, 1);
    drawCircle(pa.x, pa.y, pa.r, pa.color, null);
  }
  ctx.globalAlpha = 1;
  // متن‌های خسارت
  ctx.font = 'bold 13px "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center';
  for (const t of dmgTexts) {
    ctx.globalAlpha = clamp(t.life / 0.7, 0, 1);
    ctx.fillStyle = t.color;
    ctx.fillText(t.txt, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  // پیش‌نمایش ساخت برج (روی دسکتاپ؛ در موبایل با لمس مستقیم ساخته می‌شود)
  if (placing && state === MODE_PLAY && !paused && !document.body.classList.contains('touch')) {
    const t = TOWER_TYPES[placing];
    let ok = mouse.x > 30 && mouse.x < W - 30 && mouse.y > 30 && mouse.y < H - 30 && towers.length < towerCap && coins >= t.cost;
    for (const e of enemies) if (dist2(mouse.x, mouse.y, e.x, e.y) < 50 * 50) ok = false;
    for (const tw of towers) if (dist2(mouse.x, mouse.y, tw.x, tw.y) < 55 * 55) ok = false;
    ctx.globalAlpha = 0.35;
    if (t.range > 0) drawCircle(mouse.x, mouse.y, t.range, ok ? 'rgba(120,255,150,0.25)' : 'rgba(255,80,80,0.25)', ok ? '#5aff8a' : '#ff5a5a', 2);
    ctx.globalAlpha = ok ? 0.7 : 0.35;
    paintTowerArt(ctx, placing, mouse.x, mouse.y, 0, 1, time);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // ===== HUD =====
  const compactHUD = vw < 1100 || vh < 560;
  if (compactHUD) {
    ctx.setTransform(vdpr, 0, 0, vdpr, 0, 0);
    drawMobileHUD(f);
  } else {
    drawDesktopHUD();
  }

  // ===== پیام بزرگ و شمارش معکوس =====
  ctx.setTransform(f.s * vdpr, 0, 0, f.s * vdpr, f.ox * vdpr, f.oy * vdpr);
  ctx.textBaseline = 'middle';
  const txtBoost = compactHUD ? clamp(0.72 / f.s, 1, 1.85) : 1;
  if (bannerT > 0) {
    const a = clamp(bannerT / 0.4, 0, 1);
    const sc = 1 + Math.max(0, bannerT - 1.9) * 0.4;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(W / 2, H * 0.3); ctx.scale(sc, sc);
    ctx.font = (46 * txtBoost) + 'px Lalezar, "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd24a';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 14;
    ctx.fillText(bannerTxt, 0, 0);
    if (bannerSub) {
      ctx.font = 'bold ' + (17 * txtBoost) + 'px "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
      ctx.fillStyle = '#e8ecf5';
      ctx.fillText(bannerSub, 0, 58 * txtBoost);
    }
    ctx.restore();
  }
  if (phase === 'inter' && !paused && state === MODE_PLAY) {
    ctx.font = (24 * txtBoost) + 'px Lalezar, "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#aab6d0';
    ctx.fillText('⏳ ' + Math.ceil(interT), W / 2, H * 0.55);
  }
}

/* ===================== HUD دسکتاپ ===================== */
function drawDesktopHUD() {
  ctx.textBaseline = 'middle';

  // سکه / کشته‌ها / کمبو
  const cy = 24;
  const coinTxt = fa(coins);
  ctx.font = '700 15px ' + NUM_FONT;
  const coinW = 34 + ctx.measureText(coinTxt).width;
  const killTxt = '💀 ' + fa(kills);
  ctx.font = '700 11.5px ' + UI_FONT;
  const killW = ctx.measureText(killTxt).width + 20;
  const hasCombo = combo > 1;
  const comboTxt = '🔥×' + fa(combo);
  ctx.font = '700 12.5px ' + NUM_FONT;
  const comboW = hasCombo ? ctx.measureText(comboTxt).width + 18 : 0;
  const totalW = coinW + 5 + killW + (hasCombo ? 5 + comboW : 0);
  let x = W / 2 - totalW / 2;

  roundRect(x, cy - 13, coinW, 26, 13, 'rgba(7,11,22,.72)', 'rgba(255,210,74,.32)', 1);
  drawCircle(x + 15, cy, 6.5, '#ffd24a', '#a87400', 1.4);
  drawCircle(x + 13, cy - 2, 2, 'rgba(255,255,255,.8)', null);
  ctx.fillStyle = '#ffd24a'; ctx.textAlign = 'left'; ctx.font = '700 15px ' + NUM_FONT;
  drawNum(coinTxt, x + 26, cy + 0.5);
  x += coinW + 5;

  roundRect(x, cy - 13, killW, 26, 13, 'rgba(7,11,22,.62)', 'rgba(130,165,255,.16)', 1);
  ctx.fillStyle = '#a7b5d2'; ctx.textAlign = 'center'; ctx.font = '700 11.5px ' + UI_FONT;
  drawNum(killTxt, x + killW / 2, cy + 0.5);
  x += killW + 5;

  if (hasCombo) {
    roundRect(x, cy - 13, comboW, 26, 13, 'rgba(45,30,8,.78)', 'rgba(255,210,74,.55)', 1);
    ctx.fillStyle = '#ffd24a'; ctx.textAlign = 'center'; ctx.font = '700 12.5px ' + NUM_FONT;
    drawNum(comboTxt, x + comboW / 2, cy - 1.5);
    const cf = clamp(comboT / 3, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.fillRect(x + 7, cy + 9, comboW - 14, 2.5);
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(x + 7, cy + 9, (comboW - 14) * cf, 2.5);
  }

  // فصل / مرحله / موج
  const bossInfo = bossOfChapter();
  let waveTxt = '';
  if (bossActive) {
    waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' · باس';
  } else if (phase === 'wave') {
    const wm = WAVE_MODS.find(w => w.id === waveMod);
    waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' · موج ' + fa(currentWave) + '/' + fa(wavesTotal) +
      (wm && waveMod !== 'normal' ? ' · ' + wm.icon + ' ' + wm.name : '');
  } else if (stage === 8 && phase === 'inter') {
    waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ۸ · باس در راه…';
  } else if (phase === 'inter') {
    waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' · آماده باش…';
  } else if (phase === 'clear') {
    waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' · پاک شد!';
  }
  if (waveTxt) {
    ctx.font = '700 12px ' + UI_FONT;
    const tw = ctx.measureText(waveTxt).width + 26;
    roundRect(W / 2 - tw / 2, 43, tw, 21, 10.5, 'rgba(7,11,22,.55)', 'rgba(130,165,255,.13)', 1);
    ctx.fillStyle = '#aebbd7'; ctx.textAlign = 'center';
    ctx.fillText(waveTxt, W / 2, 54);
  }

  // نوار جان بازیکن‌ها
  const barW = 156, barH = 15;
  for (const p of players) {
    const isRight = p.id === 1;
    const bx = isRight ? W - 14 - barW : 14;
    const by = 15;
    ctx.font = '700 11px ' + UI_FONT;
    ctx.textAlign = isRight ? 'right' : 'left';
    ctx.fillStyle = p.color;
    ctx.fillText(p.name + (p.alive ? '' : ' · افتاده'), isRight ? bx + barW : bx, by - 1);
    roundRect(bx, by + 7, barW, barH, 7.5, 'rgba(6,10,20,.62)', 'rgba(0,0,0,.55)', 1);
    const fhp = clamp(p.hp / p.maxHp, 0, 1);
    const col = !p.alive ? '#3a4356' : (fhp > 0.5 ? '#5aff8a' : (fhp > 0.25 ? '#ffd24a' : '#ff5a5a'));
    roundRect(bx + 2, by + 9, (barW - 4) * fhp, barH - 4, 5.5, col, null);
    ctx.font = '700 9px ' + NUM_FONT;
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(3,8,14,.82)';
    drawNum(en(Math.ceil(p.hp)) + ' / ' + en(p.maxHp), bx + barW / 2, by + 15);
  }

  // نوار باس
  if (bossActive && bossRef) {
    const B = bossOfChapter();
    const bw = 430, bh = 17, bx = (W - bw) / 2, by = 69;
    roundRect(bx, by, bw, bh, 8.5, 'rgba(5,8,16,.76)', 'rgba(255,255,255,.22)', 1);
    const bf = clamp(bossRef.hp / bossRef.maxHp, 0, 1);
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, B.color); g.addColorStop(1, '#ffffff');
    roundRect(bx + 2, by + 2, (bw - 4) * bf, bh - 4, 6.5, g, null);
    ctx.font = '700 10.5px ' + UI_FONT; ctx.textAlign = 'center';
    const btxt = B.icon + ' ' + B.name;
    const bnw = ctx.measureText(btxt).width + 18;
    roundRect(W / 2 - bnw / 2, by + 2, bnw, bh - 4, 6, 'rgba(5,8,16,.55)', null);
    ctx.fillStyle = '#fff';
    ctx.fillText(btxt, W / 2, by + bh / 2 + 0.5);
    const rt = '🛡 مقاوم به ' + resistText(B.resist);
    ctx.font = '700 9px ' + UI_FONT;
    const rw = ctx.measureText(rt).width + 20;
    roundRect(W / 2 - rw / 2, by + bh + 4, rw, 16, 8, 'rgba(7,11,22,.52)', 'rgba(190,170,255,.16)', 1);
    ctx.fillStyle = '#cbb7ff';
    ctx.fillText(rt, W / 2, by + bh + 12.5);
  }

  // XP و سطح
  const xbw = 224, xbh = 14, xbx = 14, xby = H - 26;
  roundRect(xbx, xby, xbw, xbh, 7, 'rgba(5,8,16,.65)', 'rgba(80,70,140,.6)', 1);
  const xf = clamp(xp / xpNext, 0, 1);
  const xg = ctx.createLinearGradient(xbx, 0, xbx + xbw, 0);
  xg.addColorStop(0, '#7d5aff'); xg.addColorStop(1, '#c3a6ff');
  roundRect(xbx + 1.5, xby + 1.5, (xbw - 3) * xf, xbh - 3, 5.5, xg, null);
  ctx.font = '600 8px ' + NUM_FONT; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.88)';
  drawNum(en(xp) + ' / ' + en(xpNext), xbx + xbw / 2, xby + xbh / 2 + 0.5);
  ctx.font = '700 12px ' + UI_FONT; ctx.textAlign = 'left'; ctx.fillStyle = '#b99aff';
  ctx.fillText('سطح ' + fa(plv), xbx + xbw + 9, xby + xbh / 2 + 0.5);

  // چیپ باف‌ها
  const chip = 26, gap = 4;
  let chx = 14, chy = H - 60;
  for (const id in buffs) {
    const b = buffs[id], def = BUFFS[id], rar = RARITY[b.rar];
    if (!def) continue;
    if (chx > W - chip - 14) break;
    const col = rar.color === 'ace' ? 'hsl(' + (time * 300 % 360) + ',100%,65%)' : rar.color;
    roundRect(chx, chy, chip, chip, 7, 'rgba(8,12,24,.82)', col, 1.4);
    ctx.font = '13px ' + UI_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    ctx.fillText(def.icon, chx + chip / 2, chy + 11);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < b.lv ? col : 'rgba(255,255,255,.15)';
      ctx.beginPath(); ctx.arc(chx + 6 + i * 7, chy + 20.5, 1.9, 0, Math.PI * 2); ctx.fill();
    }
    if (mouse.x > chx && mouse.x < chx + chip && mouse.y > chy && mouse.y < chy + chip) {
      tooltipDraw(def.icon + ' ' + def.name + ' · ' + rar.name + ' · سطح ' + fa(b.lv), def.desc(b.lv, rar.mul), chx + chip / 2, chy - 8);
    }
    chx += chip + gap;
  }
}

/* ===================== HUD موبایل (خوانا و بدون تداخل) ===================== */
function drawMobileHUD(f) {
  const pad = 12;
  const touchUI = document.body.classList.contains('touch');
  ctx.textBaseline = 'middle';

  // نوار جان بازیکن‌ها — بالا-چپ و پشت‌سرهم
  const barW = Math.min(vw * 0.46, 214);
  let py = 10;
  for (const p of players.slice().sort((a, b) => a.id - b.id)) {
    const bh = 20;
    roundRect(pad, py, barW, bh, 10, 'rgba(5,9,18,.72)', 'rgba(130,165,255,.18)', 1);
    const fhp = clamp(p.hp / p.maxHp, 0, 1);
    const col = !p.alive ? '#3b4354' : (fhp > 0.5 ? '#5aff8a' : (fhp > 0.25 ? '#ffd24a' : '#ff5a5a'));
    roundRect(pad + 2, py + 2, (barW - 4) * fhp, bh - 4, 8, col, null);
    roundRect(pad + 2, py + 2, 4, bh - 4, 2, p.color, null);
    ctx.font = '700 10px ' + UI_FONT;
    ctx.textAlign = 'right'; ctx.fillStyle = p.alive ? '#e7edf9' : '#8f9ab0';
    ctx.fillText(p.name + (p.alive ? '' : ' · افتاده'), pad + barW - 7, py + bh / 2 + 0.5);
    ctx.font = '700 8.5px ' + NUM_FONT; ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(5,10,16,.85)';
    drawNum(en(Math.ceil(p.hp)) + '/' + en(p.maxHp), pad + 10, py + bh / 2 + 0.5);
    py += bh + 5;
  }

  // ردیف سکه / کشته / کمبو
  let ix = pad;
  const iy = py + 7;
  const coinTxt = fa(coins);
  ctx.font = '700 13px ' + NUM_FONT;
  const cw = 32 + ctx.measureText(coinTxt).width;
  roundRect(ix, iy, cw, 25, 12.5, 'rgba(5,9,18,.7)', 'rgba(255,210,74,.3)', 1);
  drawCircle(ix + 14, iy + 12.5, 6, '#ffd24a', '#a87400', 1.3);
  drawCircle(ix + 12, iy + 10.5, 1.8, 'rgba(255,255,255,.85)', null);
  ctx.fillStyle = '#ffd24a'; ctx.textAlign = 'left'; ctx.font = '700 13px ' + NUM_FONT;
  drawNum(coinTxt, ix + 25, iy + 13.5);
  ix += cw + 5;

  const kt = '💀 ' + fa(kills);
  ctx.font = '700 10.5px ' + UI_FONT;
  const kw = ctx.measureText(kt).width + 18;
  roundRect(ix, iy, kw, 25, 12.5, 'rgba(5,9,18,.64)', 'rgba(130,165,255,.14)', 1);
  ctx.fillStyle = '#a9b7d4'; ctx.textAlign = 'center';
  drawNum(kt, ix + kw / 2, iy + 13.5);
  ix += kw + 5;

  if (combo > 1) {
    const ct = '🔥×' + fa(combo);
    ctx.font = '700 11.5px ' + NUM_FONT;
    const ccw = ctx.measureText(ct).width + 18;
    if (ix + ccw < vw - 66) {
      roundRect(ix, iy, ccw, 25, 12.5, 'rgba(45,30,8,.8)', 'rgba(255,210,74,.5)', 1);
      ctx.fillStyle = '#ffd24a'; ctx.textAlign = 'center';
      drawNum(ct, ix + ccw / 2, iy + 13.5);
    }
  }

  // موج / مرحله
  let waveTxt = '';
  if (phase === 'wave' && !bossActive) {
    waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' · موج ' + fa(currentWave) + '/' + fa(wavesTotal);
  } else if (bossActive) waveTxt = f.oy > 130 ? ('فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' · باس') : '';
  else if (stage === 8 && phase === 'inter') waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ۸ · باس در راه…';
  else if (phase === 'inter') waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' · آماده باش…';
  else if (phase === 'clear') waveTxt = 'فصل ' + fa(chapter) + ' · مرحله ' + fa(stage) + ' · پاک شد!';
  if (waveTxt) {
    ctx.font = '700 10.5px ' + UI_FONT;
    ctx.textAlign = 'left'; ctx.fillStyle = '#8fa1c4';
    ctx.fillText(waveTxt, pad, iy + 38);
  }

  // چیپ باف‌ها — بالای نوار XP، راست‌چین
  const xbw = Math.min(vw * 0.5, 236), xbh = 13;
  const xbx = pad;
  const xby = touchUI ? vh - 178 : vh - 25;
  const chip = 26, gap = 4;
  const perRow = Math.max(4, Math.floor((vw - 2 * pad + gap) / (chip + gap)));
  let chx = vw - pad - chip, chy = xby - 34;
  let count = 0;
  for (const id in buffs) {
    const b = buffs[id], def = BUFFS[id], rar = RARITY[b.rar];
    if (!def) continue;
    if (count >= perRow * 2) break;
    if (count === perRow) { chx = vw - pad - chip; chy -= chip + gap; }
    const col = rar.color === 'ace' ? 'hsl(' + (time * 300 % 360) + ',100%,65%)' : rar.color;
    roundRect(chx, chy, chip, chip, 7, 'rgba(8,12,24,.85)', col, 1.4);
    ctx.font = '12px ' + UI_FONT; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText(def.icon, chx + chip / 2, chy + 11);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < b.lv ? col : 'rgba(255,255,255,.14)';
      ctx.beginPath(); ctx.arc(chx + 6 + i * 7, chy + 20.5, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    count++;
    chx -= chip + gap;
  }

  // نوار XP و سطح
  const xf = clamp(xp / xpNext, 0, 1);
  roundRect(xbx, xby, xbw, xbh, 6.5, 'rgba(4,8,15,.7)', 'rgba(90,80,150,.6)', 1);
  const xg = ctx.createLinearGradient(xbx, 0, xbx + xbw, 0);
  xg.addColorStop(0, '#7d5aff'); xg.addColorStop(1, '#c3a6ff');
  roundRect(xbx + 1.5, xby + 1.5, (xbw - 3) * xf, xbh - 3, 5, xg, null);
  ctx.font = '600 7.5px ' + NUM_FONT; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.9)';
  drawNum(en(xp) + ' / ' + en(xpNext), xbx + xbw / 2, xby + xbh / 2 + 0.5);
  ctx.font = '700 10.5px ' + UI_FONT; ctx.textAlign = 'left'; ctx.fillStyle = '#b99aff';
  ctx.fillText('سطح ' + fa(plv), xbx + xbw + 8, xby + xbh / 2 + 0.5);

  // نوار باس
  if (bossActive && bossRef) {
    const B = bossOfChapter();
    const bw = Math.min(vw - 24, 430), bh = 16;
    const bx = (vw - bw) / 2;
    const by = f.oy > 130 ? f.oy - 64 : 78;
    roundRect(bx, by, bw, bh, 8, 'rgba(5,8,16,.78)', 'rgba(255,255,255,.22)', 1);
    const bf = clamp(bossRef.hp / bossRef.maxHp, 0, 1);
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, B.color); g.addColorStop(1, '#ffffff');
    roundRect(bx + 2, by + 2, (bw - 4) * bf, bh - 4, 6, g, null);
    ctx.font = '700 10px ' + UI_FONT; ctx.textAlign = 'center';
    const btxt = B.icon + ' ' + B.name;
    const bnw = ctx.measureText(btxt).width + 14;
    roundRect(vw / 2 - bnw / 2, by + 2, bnw, bh - 4, 6, 'rgba(5,8,16,.56)', null);
    ctx.fillStyle = '#fff';
    ctx.fillText(btxt, vw / 2, by + bh / 2 + 0.5);
    const rt = '🛡 ' + resistText(B.resist);
    ctx.font = '700 9px ' + UI_FONT;
    const rw = ctx.measureText(rt).width + 16;
    roundRect(vw / 2 - rw / 2, by + bh + 4, rw, 16, 8, 'rgba(7,11,22,.55)', 'rgba(190,170,255,.16)', 1);
    ctx.fillStyle = '#cbb7ff';
    ctx.fillText(rt, vw / 2, by + bh + 12.5);
  }
}
