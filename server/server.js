/**
 * جنگ برج‌ها — سرور بازی آنلاین
 * مسئولیت‌ها:
 *  1. سرو فایل‌های استاتیک پوشه public/
 *  2. مدیریت اتاق‌های دونفره (ساخت / پیوستن با کد ۴ حرفی)
 *  3. رله پیام‌ها بین میزبان و میهمان (ورودی، اکشن، اسنپ‌شات)
 *
 * معماری: میزبان (بازیکنی که اتاق را ساخت) شبیه‌سازی بازی را اجرا می‌کند و
 * اسنپ‌شات وضعیت را می‌فرستد؛ میهمان فقط ورودی و اکشن می‌فرستد و رندر می‌کند.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, '..', 'public');
// پورت: آرگومان -p/--port یا متغیر محیطی PORT یا 3000
const argIdx = process.argv.findIndex(a => a === '-p' || a === '--port');
const argPort = argIdx > 0 ? Number(process.argv[argIdx + 1]) : null;
const PORT = argPort || Number(process.env.PORT) || 3000;

/* ---------- سرو فایل‌های استاتیک ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const file = path.normalize(path.join(PUBLIC, urlPath));
  // جلوگیری از خروج از پوشه public (Path Traversal)
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 — پیدا نشد');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
});

/* ---------- اتاق‌های آنلاین ---------- */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // بدون کاراکترهای گیج‌کننده
const rooms = new Map(); // code -> {code, host, guest}

function genCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return rooms.has(c) ? genCode() : c;
}

const wss = new WebSocketServer({ server, path: '/ws' });
// جلوگیری از کرش هنگام خطای پورت/سرور
wss.on('error', () => {});

wss.on('connection', (ws) => {
  let room = null;
  let role = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }

    if (m.type === 'create') {
      if (room) return;
      const code = genCode();
      room = { code, host: ws, guest: null };
      role = 'host';
      rooms.set(code, room);
      ws.send(JSON.stringify({ type: 'created', code }));
      console.log(`اتاق ساخته شد: ${code}`);
    } else if (m.type === 'join') {
      const r = rooms.get(String(m.code || '').toUpperCase().trim());
      if (!r) { ws.send(JSON.stringify({ type: 'error', msg: 'اتاقی با این کد پیدا نشد' })); return; }
      if (r.guest) { ws.send(JSON.stringify({ type: 'error', msg: 'این اتاق پر است' })); return; }
      r.guest = ws;
      room = r;
      role = 'guest';
      ws.send(JSON.stringify({ type: 'joined', role: 'guest' }));
      r.host.send(JSON.stringify({ type: 'peer-joined' }));
      console.log(`بازیکن دوم به اتاق ${r.code} پیوست`);
    } else if (m.type === 'leave') {
      ws.close();
    } else if (room) {
      // رله هر پیام دیگری به هم‌تیمی
      const peer = role === 'host' ? room.guest : room.host;
      if (peer && peer.readyState === 1) peer.send(JSON.stringify(m));
    }
  });

  ws.on('close', () => {
    if (room) {
      const peer = role === 'host' ? room.guest : room.host;
      if (peer && peer.readyState === 1) {
        peer.send(JSON.stringify({ type: 'peer-left' }));
      }
      rooms.delete(room.code);
      console.log(`اتاق ${room.code} بسته شد`);
    }
  });

  ws.on('error', () => {});
});

// زنده‌نگه‌داشتن اتصال‌ها (Heartbeat هر ۳۰ ثانیه)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

// اجرای سرور: اگر پورت اشغال/رزرو بود، پورت‌های جایگزین را امتحان می‌کند
const CANDIDATES = [PORT, 8080, 8000, 5000, 4000, 3000, 8643].filter((v, i, a) => a.indexOf(v) === i);

function listen(i) {
  if (i >= CANDIDATES.length) {
    console.error('❌ هیچ پورت آزادی پیدا نشد! یکی از برنامه‌های در حال اجرا را ببند یا با PORT=... پورت دلخواه بده.');
    process.exit(1);
  }
  const p = CANDIDATES[i];
  const onError = (err) => {
    if (err.code === 'EACCES' || err.code === 'EADDRINUSE') {
      console.warn(`⚠️ پورت ${p} در دسترس نیست (${err.code}) — پورت بعدی را امتحان می‌کنم…`);
      server.removeListener('error', onError);
      listen(i + 1);
    } else throw err;
  };
  server.once('error', onError);
  server.listen(p, () => {
    server.removeListener('error', onError);
    console.log('🎮 جنگ برج‌ها روی آدرس زیر اجرا شد:');
    console.log(`   محلی:   http://localhost:${p}`);
    console.log('   برای بازی آنلاین، این آدرس را با دوستت به اشتراک بگذار');
  });
}
listen(0);
