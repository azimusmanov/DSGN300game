// Phone controllers. A game browser registers a session code (pad-host); a phone that scanned
// the QR joins it (pad-join) and streams its button state (pad-input, a bitmask). Only one
// phone per session: a newer phone takes over and the old one is told it was disconnected.

const clean = (s) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);

/** @param {(ws: unknown, msg: object) => void} send */
export function createPadHub(send) {
  /** code -> { host, pad } */
  const sessions = new Map();

  function handle(ws, m) {
    switch (m.t) {
      case 'pad-host': {
        const s = clean(m.s);
        if (!s) return true;
        const cur = sessions.get(s);
        if (cur && cur.host && cur.host !== ws) cur.host.padHost = null;
        sessions.set(s, { host: ws, pad: cur?.pad ?? null });
        ws.padHost = s;
        if (cur?.pad) send(ws, { t: 'pad-status', connected: true });
        return true;
      }
      case 'pad-join': {
        const s = clean(m.s);
        const sess = sessions.get(s);
        if (!sess || !sess.host) {
          send(ws, { t: 'pad-error', msg: 'NO GAME WITH THAT CODE' });
          return true;
        }
        if (sess.pad && sess.pad !== ws) {
          send(sess.pad, { t: 'pad-kicked' });
          sess.pad.padJoin = null;
        }
        sess.pad = ws;
        ws.padJoin = s;
        send(ws, { t: 'pad-ok', s });
        if (sess.info) send(ws, { t: 'pad-info', ...sess.info });
        send(sess.host, { t: 'pad-status', connected: true });
        return true;
      }
      case 'pad-info': {
        // Game -> phone: which life / move names to show on the buttons.
        const sess = ws.padHost ? sessions.get(ws.padHost) : null;
        if (!sess || sess.host !== ws) return true;
        sess.info = { s1: String(m.s1 ?? ''), s2: String(m.s2 ?? ''), name: String(m.name ?? '') };
        if (sess.pad) send(sess.pad, { t: 'pad-info', ...sess.info });
        return true;
      }
      case 'pad-input': {
        const sess = ws.padJoin ? sessions.get(ws.padJoin) : null;
        if (!sess || sess.pad !== ws) return true;
        send(sess.host, { t: 'pad-input', b: Number(m.b) | 0 });
        return true;
      }
    }
    return false;
  }

  function close(ws) {
    if (ws.padJoin) {
      const sess = sessions.get(ws.padJoin);
      if (sess && sess.pad === ws) {
        sess.pad = null;
        send(sess.host, { t: 'pad-status', connected: false });
      }
      ws.padJoin = null;
    }
    if (ws.padHost) {
      const sess = sessions.get(ws.padHost);
      if (sess && sess.host === ws) {
        if (sess.pad) send(sess.pad, { t: 'pad-error', msg: 'GAME CLOSED' });
        sessions.delete(ws.padHost);
      }
      ws.padHost = null;
    }
  }

  return { handle, close, sessions };
}
