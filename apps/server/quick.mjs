// QUICK MATCH: a public lobby where waiting players are paired at random.
// Pure logic (no sockets): the server passes in send() and startMatch(), and tests pass in
// their own rand() and now(). Each player keeps the life they picked; the stage is random.

export const QUICK_STAGES = [
  'show',
  'odyssey',
  'office',
  'stoop',
  'deathrace',
  'eternalatake',
  'letgo',
  'believers',
];
export const CHARS = ['standard', 'sidequest', 'pioneer'];

/**
 * @param {object} o
 * @param {(ws: unknown, msg: object) => void} o.send
 * @param {(a: object, b: object, stage: string) => void} o.startMatch
 * @param {() => number} [o.rand]
 * @param {() => number} [o.now]
 * @param {number} [o.rematchWaitMs] how long two players who just fought each other wait
 *   (for someone new) before they're paired again
 */
export function createQuickHub({
  send,
  startMatch,
  rand = Math.random,
  now = Date.now,
  rematchWaitMs = 5000,
}) {
  /** ws -> { id, ws, name, char, status: 'waiting'|'cpu'|'playing', since, last, opp } */
  const players = new Map();
  let nextId = 1;

  const list = () =>
    [...players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      char: p.char,
      status: p.status,
      vs: p.opp ? p.opp.name : null,
    }));

  function broadcast() {
    const ps = list();
    for (const p of players.values()) send(p.ws, { t: 'qlobby', you: p.id, players: ps });
  }

  function uniqueName(name, self) {
    const taken = (n) => [...players.values()].some((p) => p !== self && p.name === n);
    if (!taken(name)) return name;
    for (let i = 2; ; i++) {
      const n = `${name.slice(0, 8)} ${i}`;
      if (!taken(n)) return n;
    }
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** Pair everyone who can be paired. Returns the new matches as [a, b] pairs. */
  function pair() {
    const free = shuffle([...players.values()].filter((p) => p.status !== 'playing'));
    const matches = [];
    while (free.length >= 2) {
      const a = free.shift();
      // Prefer someone a didn't just fight; a rematch only once both have waited a while.
      let j = free.findIndex((b) => a.last !== b.id && b.last !== a.id);
      if (j < 0) {
        const t = now();
        j = free.findIndex((b) => t - a.since >= rematchWaitMs && t - b.since >= rematchWaitMs);
      }
      if (j < 0) continue;
      const [b] = free.splice(j, 1);
      for (const [p, q] of [
        [a, b],
        [b, a],
      ]) {
        p.status = 'playing';
        p.opp = q;
        p.last = q.id;
      }
      matches.push([a, b]);
      startMatch(a, b, QUICK_STAGES[Math.floor(rand() * QUICK_STAGES.length)]);
    }
    return matches;
  }

  const refresh = () => {
    pair();
    broadcast();
  };

  return {
    has: (ws) => players.has(ws),
    get: (ws) => players.get(ws),
    size: () => players.size,
    list,
    /** Enter the lobby (or update name/life if already in it). */
    join(ws, { name, char }) {
      let p = players.get(ws);
      if (!p) {
        p = {
          id: nextId++,
          ws,
          name: '',
          char: 'standard',
          status: 'waiting',
          since: now(),
          last: null,
          opp: null,
        };
        players.set(ws, p);
      }
      p.name = uniqueName(name, p);
      if (CHARS.includes(char)) p.char = char;
      refresh();
      return p;
    },
    /** Change life, or mark "fighting the CPU while waiting" (still pairable). */
    update(ws, { char, cpu }) {
      const p = players.get(ws);
      if (!p || p.status === 'playing') return;
      if (CHARS.includes(char)) p.char = char;
      if (typeof cpu === 'boolean') p.status = cpu ? 'cpu' : 'waiting';
      refresh();
    },
    /** Match over: back in the queue. */
    back(ws) {
      const p = players.get(ws);
      if (!p) return;
      if (p.opp && p.opp.opp === p) p.opp.opp = null;
      p.opp = null;
      p.status = 'waiting';
      p.since = now();
      refresh();
    },
    /** Left the lobby or disconnected. Returns the opponent if they were mid-match. */
    leave(ws) {
      const p = players.get(ws);
      if (!p) return null;
      players.delete(ws);
      const opp = p.opp && p.opp.opp === p ? p.opp : null;
      if (opp) opp.opp = null;
      refresh();
      return opp;
    },
    /** Called every second so waiting rematch pairs get matched once their wait is up. */
    tick() {
      if (pair().length) broadcast();
    },
  };
}
