/** صدا: همه افکت‌ها و موسیقی با WebAudio تولید می‌شوند (بدون فایل صوتی) */

let AC = null, master = null;
let muted = false;

export function initAudio() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(AC.destination);
      startMusic();
    } catch (e) { /* بدون صدا ادامه بده */ }
  }
  if (AC && AC.state === 'suspended') AC.resume();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

function tone(f, d, type, vol, slide, when) {
  if (!AC || muted) return;
  const t = AC.currentTime + (when || 0);
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(Math.max(30, f), t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(vol || 0.15, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + d + 0.03);
}

function noiseBurst(d, vol) {
  if (!AC || muted) return;
  const t = AC.currentTime, len = (AC.sampleRate * d) | 0;
  const buf = AC.createBuffer(1, len, AC.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = AC.createBufferSource(); src.buffer = buf;
  const g = AC.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t);
}

let lastShotSfx = 0, lastHitSfx = 0;
const nowMs = () => performance.now();

export const SFX = {
  shoot(kind) {
    if (nowMs() - lastShotSfx < 90) return; lastShotSfx = nowMs();
    if (kind === 'tower') tone(700, 0.05, 'square', 0.05, -300);
    else tone(500, 0.06, 'square', 0.06, -250);
  },
  hit() { if (nowMs() - lastHitSfx < 50) return; lastHitSfx = nowMs(); tone(220, 0.05, 'triangle', 0.07, -120); },
  coin() { tone(900, 0.08, 'sine', 0.12, 500); },
  boom() { noiseBurst(0.35, 0.22); tone(90, 0.3, 'sine', 0.2, -50); },
  hurt() { tone(150, 0.15, 'sawtooth', 0.14, -80); },
  buy() { tone(600, 0.08, 'sine', 0.15, 300); tone(900, 0.1, 'sine', 0.12, 300, 0.08); },
  deny() { tone(180, 0.12, 'square', 0.12, -60); },
  boss() { tone(60, 0.6, 'sawtooth', 0.25, 30); noiseBurst(0.4, 0.15); },
  bossShot() { tone(300, 0.12, 'sawtooth', 0.08, -150); },
  bossDie() { noiseBurst(0.9, 0.3); tone(60, 0.8, 'sawtooth', 0.25, -40); },
  levelup() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.14, 0, i * 0.12)); },
  gameover() { [400, 300, 200, 120].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.12, 0, i * 0.25)); },
  respawn() { tone(400, 0.2, 'sine', 0.12, 400); },
  xp() { tone(660, 0.07, 'sine', 0.09, 220); },
  shield() { tone(520, 0.15, 'triangle', 0.12, 120); },
  ace() { [880, 1108, 1318].forEach((f, i) => tone(f, 0.16, 'triangle', 0.13, 0, i * 0.09)); }
};

/** موسیقی سبک پس‌زمینه (الگوی بیس + هت) */
let musicTimer = null, nextNote = 0, step = 0;
const BASS = [55, 0, 55, 0, 65.41, 0, 55, 0, 49, 0, 49, 0, 58.27, 0, 61.74, 0];

function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!AC || muted) return;
    if (nextNote < AC.currentTime - 0.6) nextNote = AC.currentTime;
    const spb = 60 / 116 / 2;
    while (nextNote < AC.currentTime + 0.25) {
      const n = BASS[step % 16];
      if (n) tone(n, 0.22, 'triangle', 0.05);
      if (step % 2 === 1) noiseBurst(0.02, 0.018);
      if (step % 8 === 4) tone(140, 0.1, 'sine', 0.05, -60);
      nextNote += spb; step++;
    }
  }, 120);
}
