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
  _outbox: [],

  /** callbackها را main.js تنظیم می‌کند */
  onMessage: null, // (msg) => void
  onOpen: null,
  onClose: null,

  connect() {
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.connected = true;
      const q = this._outbox.splice(0);
      for (const o of q) ws.send(JSON.stringify(o));
      if (this.onOpen) this.onOpen();
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (this.onMessage) this.onMessage(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.connected = false;
      this._outbox.length = 0;
      if (this.onClose) this.onClose();
    };
    ws.onerror = () => {};
  },

  send(o) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o));
    else if (this.ws && this.ws.readyState === 0) this._outbox.push(o);
  },

  create() { this.send({ type: 'create' }); },
  join(code) { this.send({ type: 'join', code }); },
  leave() {
    this.send({ type: 'leave' });
    if (this.ws) this.ws.close();
    this.role = null; this.code = null; this.connected = false; this._outbox.length = 0;
  }
};
