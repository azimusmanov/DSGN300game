// Unit tests for QUICK MATCH pairing (node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQuickHub } from './quick.mjs';

function setup(opts = {}) {
  let t = 0;
  const matches = [];
  const sent = [];
  const hub = createQuickHub({
    send: (ws, msg) => sent.push({ to: ws.name, ...msg }),
    startMatch: (a, b, stage) => matches.push({ a: a.name, b: b.name, stage }),
    rand: opts.rand ?? (() => 0.5),
    now: () => t,
    rematchWaitMs: 5000,
  });
  const ws = (name) => ({ name });
  return { hub, matches, sent, ws, advance: (ms) => (t += ms) };
}
const pairOf = (m) => [m.a, m.b].sort().join('+');

test('one player waits alone', () => {
  const { hub, matches, ws, sent } = setup();
  hub.join(ws('A'), { name: 'A', char: 'pioneer' });
  assert.equal(matches.length, 0);
  const last = sent.at(-1);
  assert.equal(last.t, 'qlobby');
  assert.deepEqual(
    last.players.map((p) => [p.name, p.char, p.status]),
    [['A', 'pioneer', 'waiting']],
  );
});

test('two players are paired at once, keeping their lives', () => {
  const { hub, matches, ws } = setup();
  const a = ws('A');
  const b = ws('B');
  hub.join(a, { name: 'A', char: 'pioneer' });
  hub.join(b, { name: 'B', char: 'sidequest' });
  assert.equal(matches.length, 1);
  assert.equal(pairOf(matches[0]), 'A+B');
  assert.equal(hub.get(a).status, 'playing');
  assert.equal(hub.get(a).char, 'pioneer');
  assert.equal(hub.get(b).char, 'sidequest');
  assert.ok(matches[0].stage);
});

test('odd count: three players make one match and one waits', () => {
  const { hub, matches, ws } = setup();
  const [a, b, c] = ['A', 'B', 'C'].map(ws);
  hub.join(a, { name: 'A' });
  hub.join(b, { name: 'B' });
  hub.join(c, { name: 'C' });
  assert.equal(matches.length, 1);
  assert.equal(hub.get(c).status, 'waiting');
  // Five players: two matches, one left over.
  const [d, e] = ['D', 'E'].map(ws);
  hub.join(d, { name: 'D' });
  assert.equal(matches.length, 2);
  hub.join(e, { name: 'E' });
  assert.equal(matches.length, 2);
  const waiting = hub.list().filter((p) => p.status !== 'playing');
  assert.equal(waiting.length, 1);
});

test('someone fighting the CPU while waiting can still be paired', () => {
  const { hub, matches, ws } = setup();
  const a = ws('A');
  hub.join(a, { name: 'A' });
  hub.update(a, { cpu: true });
  assert.equal(hub.get(a).status, 'cpu');
  hub.join(ws('B'), { name: 'B' });
  assert.equal(matches.length, 1);
});

test('disconnect mid-queue removes the player; nobody is paired with a ghost', () => {
  const { hub, matches, ws } = setup();
  const a = ws('A');
  hub.join(a, { name: 'A' });
  assert.equal(hub.leave(a), null);
  assert.equal(hub.size(), 0);
  hub.join(ws('B'), { name: 'B' });
  assert.equal(matches.length, 0);
});

test('disconnect mid-match frees the opponent, who re-queues with back()', () => {
  const { hub, matches, ws } = setup();
  const [a, b, c] = ['A', 'B', 'C'].map(ws);
  hub.join(a, { name: 'A' });
  hub.join(b, { name: 'B' });
  const opp = hub.leave(a);
  assert.equal(opp, hub.get(b));
  assert.equal(hub.get(b).opp, null);
  hub.join(c, { name: 'C' });
  assert.equal(matches.length, 1); // B is still on the result screen
  hub.back(b);
  assert.equal(matches.length, 2);
  assert.equal(pairOf(matches[1]), 'B+C');
});

test('re-pairing avoids an immediate rematch when someone else is waiting', () => {
  // Several orders of randomness: B must never be re-paired with A while C waits.
  for (const r of [0, 0.3, 0.6, 0.99]) {
    const { hub, matches, ws } = setup({ rand: () => r });
    const [a, b, c] = ['A', 'B', 'C'].map(ws);
    hub.join(a, { name: 'A' });
    hub.join(b, { name: 'B' });
    hub.join(c, { name: 'C' });
    assert.equal(pairOf(matches[0]), 'A+B');
    hub.back(a);
    assert.equal(matches.length, 2);
    assert.equal(pairOf(matches[1]), 'A+C');
    hub.back(b); // B waits: A and C are fighting
    assert.equal(matches.length, 2);
  }
});

test('two players alone get a rematch only after the wait', () => {
  const { hub, matches, ws, advance } = setup();
  const [a, b] = ['A', 'B'].map(ws);
  hub.join(a, { name: 'A' });
  hub.join(b, { name: 'B' });
  hub.back(a);
  hub.back(b);
  assert.equal(matches.length, 1);
  advance(3000);
  hub.tick();
  assert.equal(matches.length, 1);
  advance(2500);
  hub.tick();
  assert.equal(matches.length, 2);
  assert.equal(pairOf(matches[1]), 'A+B');
});

test('a newcomer is preferred over a rematch', () => {
  const { hub, matches, ws, advance } = setup();
  const [a, b, c] = ['A', 'B', 'C'].map(ws);
  hub.join(a, { name: 'A' });
  hub.join(b, { name: 'B' });
  hub.back(a);
  advance(1000);
  hub.join(c, { name: 'C' });
  assert.equal(pairOf(matches[1]), 'A+C');
});

test('duplicate names get a number', () => {
  const { hub, ws } = setup();
  hub.join(ws('1'), { name: 'AZAZ' });
  const p = hub.join(ws('2'), { name: 'AZAZ' });
  assert.equal(p.name, 'AZAZ 2');
});
