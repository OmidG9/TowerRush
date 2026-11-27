/** ابزارهای مشترک همه ماژول‌ها */
export const W = 960, H = 600;

export const $ = s => document.querySelector(s);

export const rand = (a, b) => a + Math.random() * (b - a);

export const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));

export const fa = n => Math.round(n).toLocaleString('fa-IR');

export const fa1 = n => n.toLocaleString('fa-IR', { maximumFractionDigits: 1 });

export const en = n => Math.round(n).toLocaleString('en-US');

export const dist2 = (x1, y1, x2, y2) => {
  const dx = x2 - x1, dy = y2 - y1;
  return dx * dx + dy * dy;
};

/** موقعیت ماوس (main آن را پر می‌کند، render و game می‌خوانند) */
export const mouse = { x: W / 2, y: H / 2 };
