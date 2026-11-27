/**
 * رندر: همه رسم روی Canvas. وضعیت را مستقیم از game.js می‌خواند
 * (با Live Binding ماژول‌های ES همیشه آخرین مقدار را می‌بیند).
 */
import { W, H, rand, clamp, fa, en, dist2, mouse } from './utils.js';
import {
  state, paused, mode, level, currentWave, wavesTotal, phase, interT, waveMod,
  bossActive, bossRef, coins, kills, combo, comboT, xp, xpNext, plv, buffs,
  placing, time, shake, bannerTxt, bannerSub, bannerT, diff,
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
  // برج‌ها
  for (const t of towers) {
    drawCircle(t.x, t.y, 16, '#182238', t.color, 2);
    ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.angle || 0);
    ctx.fillStyle = t.color;
    ctx.fillRect(0, -3.5, 18, 7);
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fillStyle = '#0d1120'; ctx.fill();
    ctx.restore();
  }
  // دشمن‌ها
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    ctx.save(); ctx.translate(e.x, e.y);
    if (e.type === 'boss') {
      ctx.rotate(e.angle * 0.3);
      ctx.fillStyle = e.color;
      const sp = 10;
      ctx.beginPath();
      for (let i = 0; i < sp * 2; i++) {
        const a = i / sp * Math.PI;
        const r = i % 2 === 0 ? e.r + 11 : e.r - 3;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.rotate(-e.angle * 0.3);
      drawCircle(0, 0, e.r, '#d42a4d', '#7a0e24', 3);
      ctx.fillStyle = '#fff';
      drawCircle(-12, -8, 6, '#fff', null); drawCircle(12, -8, 6, '#fff', null);
      drawCircle(-12, -8, 3, '#111', null); drawCircle(12, -8, 3, '#111', null);
      ctx.fillStyle = '#7a0e24';
      ctx.beginPath(); ctx.arc(0, 14, 6, 0, Math.PI); ctx.fill();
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
      ctx.fillStyle = '#fff';
      drawCircle(-e.r * 0.35, -e.r * 0.3, Math.max(2, e.r * 0.2), '#fff', null);
      drawCircle(e.r * 0.35, -e.r * 0.3, Math.max(2, e.r * 0.2), '#fff', null);
    }
    if (e.elite) {
      ctx.shadowColor = '#ffd24a'; ctx.shadowBlur = 10;
      drawCircle(0, 0, e.r + 4, null, 'rgba(255,210,74,0.9)', 2);
      ctx.shadowBlur = 0;
    }
    if (e.armor > 0) drawCircle(0, 0, e.r + 7, null, 'rgba(160,180,255,0.7)', 1.5);
    if (e.slow > 0) drawCircle(0, 0, e.r + 3, null, 'rgba(120,200,255,0.7)', 2);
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
  // پیش‌نمایش ساخت برج
  if (placing && state === MODE_PLAY && !paused) {
    const t = TOWER_TYPES[placing];
    let ok = mouse.x > 30 && mouse.x < W - 30 && mouse.y > 30 && mouse.y < H - 30 && towers.length < 10 && coins >= t.cost;
    for (const e of enemies) if (dist2(mouse.x, mouse.y, e.x, e.y) < 50 * 50) ok = false;
    for (const tw of towers) if (dist2(mouse.x, mouse.y, tw.x, tw.y) < 55 * 55) ok = false;
    ctx.globalAlpha = 0.35;
    drawCircle(mouse.x, mouse.y, t.range, ok ? 'rgba(120,255,150,0.25)' : 'rgba(255,80,80,0.25)', ok ? '#5aff8a' : '#ff5a5a', 2);
    drawCircle(mouse.x, mouse.y, 16, ok ? 'rgba(90,255,138,0.5)' : 'rgba(255,90,90,0.5)', null);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // ===== HUD (بدون لرزش) =====
  ctx.textBaseline = 'middle';
  // سکه وسط
  drawCircle(W / 2, 26, 10, '#ffd24a', '#b8860b', 2);
  ctx.font = '700 16px Fredoka, "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd24a';
  ctx.fillText(en(coins), W / 2 + 16, 27);
  // موج و مرحله
  ctx.font = 'bold 13px "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
  ctx.fillStyle = '#aab6d0';
  if (phase === 'wave' && !bossActive) {
    const wm = WAVE_MODS.find(w => w.id === waveMod);
    ctx.fillText('مرحله ' + fa(level) + ' · موج ' + fa(currentWave) + ' از ' + fa(wavesTotal) + (wm && waveMod !== 'normal' ? ' · ' + wm.icon + wm.name : ''), W / 2, 52);
  }
  else if (bossActive)
    ctx.fillText('مرحله ' + fa(level) + ' · باس!', W / 2, 52);
  ctx.fillStyle = '#7f8db0'; ctx.font = '600 11px Fredoka, "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
  ctx.fillText('💀 ' + en(kills), W / 2 + 56, 27);
  if (combo > 1) {
    ctx.fillStyle = '#ffd24a'; ctx.font = '700 13px Fredoka, "Baloo Bhaijaan 2", Vazirmatn, Tahoma';
    ctx.fillText('🔥×' + en(combo), W / 2 + 126, 27);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(W / 2 + 96, 32, 60, 4);
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(W / 2 + 96, 32, 60 * clamp(comboT / 3, 0, 1), 4);
  }
  // نوار جان بازیکن‌ها
  for (const p of players) {
    const right = p.id === 1;
    const bx = right ? W - 160 : 14, by = 14, bw = 146, bh = 14;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(bx, by, bw, bh);
    const f = clamp(p.hp / p.maxHp, 0, 1);
    ctx.fillStyle = p.alive ? (f > 0.5 ? '#5aff8a' : (f > 0.25 ? '#ffd24a' : '#ff5a5a')) : '#444';
    ctx.fillRect(bx + 2, by + 2, (bw - 4) * f, bh - 4);
    ctx.strokeStyle = p.color; ctx.lineWidth = 1.5; ctx.strokeRect(bx, by, bw, bh);
    ctx.font = 'bold 12px "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = right ? 'left' : 'right';
    ctx.fillStyle = p.color;
    ctx.fillText(p.name, right ? bx + bw + 8 : bx - 8, by + bh / 2);
  }
  // نوار باس
  if (bossActive && bossRef) {
    const bw = 420, bx = (W - bw) / 2, by = 62;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx, by, bw, 16);
    const f = clamp(bossRef.hp / bossRef.maxHp, 0, 1);
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, '#ff3b5c'); g.addColorStop(1, '#ff8a9a');
    ctx.fillStyle = g; ctx.fillRect(bx + 2, by + 2, (bw - 4) * f, 12);
    ctx.strokeStyle = '#7a0e24'; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, 16);
    ctx.font = 'bold 13px "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText('👑 باس مرحله ' + fa(level), W / 2, by - 10);
  }
  // نوار XP و سطح
  if (state !== MODE_MENU) {
    const xbw = 210, xbx = 14, xby = H - 22;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(xbx, xby, xbw, 12);
    const xf = clamp(xp / xpNext, 0, 1);
    const xg2 = ctx.createLinearGradient(xbx, 0, xbx + xbw, 0);
    xg2.addColorStop(0, '#7d5aff'); xg2.addColorStop(1, '#c3a6ff');
    ctx.fillStyle = xg2; ctx.fillRect(xbx + 1, xby + 1, (xbw - 2) * xf, 10);
    ctx.strokeStyle = '#4a3f7a'; ctx.lineWidth = 1.5; ctx.strokeRect(xbx, xby, xbw, 12);
    ctx.font = '500 9px Fredoka, "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(en(xp) + ' / ' + en(xpNext), xbx + xbw / 2, xby + 7);
    ctx.font = 'bold 12px "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'left'; ctx.fillStyle = '#b18cff';
    ctx.fillText('سطح ' + fa(plv), xbx + xbw + 8, xby + 7);
    // چیپ باف‌ها
    let chx = 14, chy = H - 52;
    for (const id in buffs) {
      const b = buffs[id], def = BUFFS[id], rar = RARITY[b.rar];
      const col = rar.color === 'ace' ? 'hsl(' + (time * 300 % 360) + ',100%,65%)' : rar.color;
      ctx.fillStyle = 'rgba(10,14,26,0.82)';
      ctx.fillRect(chx, chy, 24, 24);
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.strokeRect(chx, chy, 24, 24);
      ctx.font = '13px "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center';
      ctx.fillText(def.icon, chx + 12, chy + 13);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < b.lv ? col : 'rgba(255,255,255,0.15)';
        ctx.beginPath(); ctx.arc(chx + 5 + i * 7, chy + 20, 2, 0, Math.PI * 2); ctx.fill();
      }
      if (mouse.x > chx && mouse.x < chx + 24 && mouse.y > chy && mouse.y < chy + 24) {
        tooltipDraw(def.icon + ' ' + def.name + ' · ' + rar.name + ' · سطح ' + fa(b.lv), def.desc(b.lv, rar.mul), chx + 12, chy - 8);
      }
      chx += 28;
    }
  }
  // پیام بزرگ
  if (bannerT > 0) {
    const a = clamp(bannerT / 0.4, 0, 1);
    const sc = 1 + Math.max(0, bannerT - 1.9) * 0.4;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(W / 2, H * 0.3); ctx.scale(sc, sc);
    ctx.font = '46px Lalezar, "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd24a';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 14;
    ctx.fillText(bannerTxt, 0, 0);
    if (bannerSub) {
      ctx.font = 'bold 17px "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.fillStyle = '#e8ecf5';
      ctx.fillText(bannerSub, 0, 58);
    }
    ctx.restore();
  }
  // شمارش معکوس بین موج‌ها
  if (phase === 'inter' && !paused && state === MODE_PLAY) {
    ctx.font = '24px Lalezar, "Baloo Bhaijaan 2", Vazirmatn, Tahoma'; ctx.textAlign = 'center';
    ctx.fillStyle = '#aab6d0';
    ctx.fillText('⏳ ' + Math.ceil(interT), W / 2, H * 0.55);
  }
}
