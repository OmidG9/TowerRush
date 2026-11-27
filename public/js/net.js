/**
 * لایه شبکه بازی آنلاین
 * اتصال WebSocket به سرور، ساخت/پیوستن به اتاق و ارسال پیام‌ها.
 * منطق پیام‌ها در main.js پیاده شده (روی onMessage ست می‌شود).
 */
export const net = {
  ws: null,
  role: null,      // 'host' | 'guest'
  code: null,
  connected: false,

  /** callbackها را main.js تنظیم می‌کند */
  onMessage: null, // (msg) => void
  onOpen: null,
  onClose: null,

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws.onopen = () => {
      this.connected = true;
      if (this.onOpen) this.onOpen();
    };
    this.ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (this.onMessage) this.onMessage(m);
    };
    this.ws.onclose = () => {
      this.connected = false;
      if (this.onClose) this.onClose();
    };
    this.ws.onerror = () => {};
  },

  send(o) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o));
  },

  create() { this.send({ type: 'create' }); },
  join(code) { this.send({ type: 'join', code }); },
  leave() {
    this.send({ type: 'leave' });
    if (this.ws) this.ws.close();
    this.role = null; this.code = null; this.connected = false;
  }
};
