// THREE LIVES online server. Rooms with a 4-letter join code; the server only relays
// lobby state and per-frame inputs. Both clients run the same deterministic engine
// (lockstep with input delay), so the server never simulates the fight.
/* global process, console, setInterval, URL */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createPadHub } from './pads.mjs';

const PORT = Number(process.env.PORT ?? 8787);
const CHARS = ['standard', 'sidequest', 'pioneer'];
const STAGES = ['show', 'odyssey', 'office', 'stoop', 'deathrace'];
const rooms = new Map();

const send = (ws, msg) => ws && ws.readyState === 1 && ws.send(JSON.stringify(msg));
const pads = createPadHub(send);
const clean = (s, n = 10) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .trim()
    .slice(0, n) || 'PLAYER';

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (;;) {
    const c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('');
    if (!rooms.has(c)) return c;
  }
}

function lobby(room) {
  room.players.forEach(
    (p, slot) =>
      p &&
      send(p.ws, {
        t: 'lobby',
        code: room.code,
        you: slot,
        stage: room.stage,
        players: room.players.map((q) =>
          q ? { name: q.name, char: q.char, ready: q.ready } : null,
        ),
      }),
  );
}

function leave(ws) {
  const room = ws.room;
  if (!room) return;
  const slot = room.players.findIndex((p) => p && p.ws === ws);
  if (slot >= 0) room.players[slot] = null;
  ws.room = null;
  const other = room.players.find(Boolean);
  if (!other) return rooms.delete(room.code);
  if (room.playing) send(other.ws, { t: 'left' });
  room.playing = false;
  other.ready = false;
  // The remaining player becomes the host (slot 0).
  room.players = [other, null];
  lobby(room);
}

// Serves the built game too (apps/client/dist), so one deploy = game + online server.
const DIST = fileURLToPath(new URL('../client/dist/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain',
};
const http = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end(`three-lives server ok, ${rooms.size} rooms\n`);
  }
  // Phone controller page (the QR code points here).
  if (url.pathname === '/pad') url.pathname = '/pad.html';
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\.])+/, '');
  try {
    const body = await readFile(join(DIST, rel || 'index.html'));
    res.writeHead(200, {
      'content-type': TYPES[extname(rel || 'index.html')] ?? 'application/octet-stream',
      'cache-control': rel.startsWith('assets/index') ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  }
});
const wss = new WebSocketServer({ server: http });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));
  ws.on('message', (raw) => {
    let m;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (pads.handle(ws, m)) return;
    const room = ws.room;
    switch (m.t) {
      case 'create': {
        leave(ws);
        const code = newCode();
        const r = { code, stage: 'show', playing: false, players: [null, null] };
        r.players[0] = {
          ws,
          name: clean(m.name),
          char: CHARS.includes(m.char) ? m.char : 'standard',
          ready: false,
        };
        rooms.set(code, r);
        ws.room = r;
        lobby(r);
        break;
      }
      case 'join': {
        const r = rooms.get(clean(m.code, 4));
        if (!r) return send(ws, { t: 'error', msg: 'NO ROOM WITH THAT CODE' });
        if (r.players[1] && r.players[0]) return send(ws, { t: 'error', msg: 'ROOM IS FULL' });
        leave(ws);
        const slot = r.players[0] ? 1 : 0;
        r.players[slot] = {
          ws,
          name: clean(m.name),
          char: CHARS.includes(m.char) ? m.char : 'sidequest',
          ready: false,
        };
        ws.room = r;
        lobby(r);
        break;
      }
      case 'pick': {
        if (!room || room.playing) return;
        const me = room.players.find((p) => p && p.ws === ws);
        if (!me) return;
        if (CHARS.includes(m.char)) me.char = m.char;
        if (typeof m.ready === 'boolean') me.ready = m.ready;
        if (room.players[0] === me && STAGES.includes(m.stage)) room.stage = m.stage;
        if (room.players[0] && room.players[1] && room.players.every((p) => p.ready)) {
          room.playing = true;
          const seed = Math.floor(Math.random() * 2 ** 31);
          room.players.forEach((p, slot) =>
            send(p.ws, {
              t: 'start',
              you: slot,
              seed,
              stage: room.stage,
              chars: room.players.map((q) => q.char),
              names: room.players.map((q) => q.name),
            }),
          );
        } else lobby(room);
        break;
      }
      case 'in': {
        // Relay one frame's input to the other player.
        if (!room || !room.playing) return;
        const other = room.players.find((p) => p && p.ws !== ws);
        if (other) other.ws.send(JSON.stringify({ t: 'in', f: m.f, i: m.i }));
        break;
      }
      case 'back': {
        // Match over: back to the lobby (both pick again).
        if (!room) return;
        room.playing = false;
        room.players.forEach((p) => p && (p.ready = false));
        lobby(room);
        break;
      }
      case 'leave':
        leave(ws);
        break;
      case 'ping':
        send(ws, { t: 'pong', at: m.at });
        break;
    }
  });
  ws.on('close', () => {
    pads.close(ws);
    leave(ws);
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) ws.terminate();
    ws.isAlive = false;
    ws.ping();
  }
}, 15000);

http.listen(PORT, () => console.log(`three-lives server on :${PORT}`));
