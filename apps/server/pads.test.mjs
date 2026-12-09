// Unit tests for phone-controller routing (node --test, no extra dependencies).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPadHub } from './pads.mjs';

function setup() {
  const sent = [];
  const hub = createPadHub((ws, msg) => sent.push({ to: ws.name, ...msg }));
  const mk = (name) => ({ name });
  const last = (name) => [...sent].reverse().find((m) => m.to === name);
  return { hub, sent, mk, last };
}

test('phone input reaches the game that registered the code', () => {
  const { hub, mk, last } = setup();
  const game = mk('game');
  const phone = mk('phone');
  hub.handle(game, { t: 'pad-host', s: 'abc123' });
  hub.handle(phone, { t: 'pad-join', s: 'ABC123' });
  assert.equal(last('phone').t, 'pad-ok');
  assert.deepEqual(last('game'), { to: 'game', t: 'pad-status', connected: true });
  hub.handle(phone, { t: 'pad-input', b: 5 });
  assert.deepEqual(last('game'), { to: 'game', t: 'pad-input', b: 5 });
});

test('unknown code is refused', () => {
  const { hub, mk, last } = setup();
  const phone = mk('phone');
  hub.handle(phone, { t: 'pad-join', s: 'NOPE' });
  assert.equal(last('phone').t, 'pad-error');
  hub.handle(phone, { t: 'pad-input', b: 1 });
  assert.equal(last('phone').t, 'pad-error');
});

test('a second phone takes over and the first is kicked', () => {
  const { hub, sent, mk, last } = setup();
  const game = mk('game');
  const p1 = mk('p1');
  const p2 = mk('p2');
  hub.handle(game, { t: 'pad-host', s: 'S1' });
  hub.handle(p1, { t: 'pad-join', s: 'S1' });
  hub.handle(p2, { t: 'pad-join', s: 'S1' });
  assert.equal(last('p1').t, 'pad-kicked');
  const before = sent.length;
  hub.handle(p1, { t: 'pad-input', b: 9 }); // ignored: no longer bound
  assert.equal(sent.length, before);
  hub.handle(p2, { t: 'pad-input', b: 2 });
  assert.deepEqual(last('game'), { to: 'game', t: 'pad-input', b: 2 });
  hub.close(p1); // the kicked phone closing must not disconnect the new one
  assert.equal(last('game').t, 'pad-input');
});

test('disconnects are reported both ways', () => {
  const { hub, mk, last } = setup();
  const game = mk('game');
  const phone = mk('phone');
  hub.handle(game, { t: 'pad-host', s: 'S2' });
  hub.handle(phone, { t: 'pad-join', s: 'S2' });
  hub.close(phone);
  assert.deepEqual(last('game'), { to: 'game', t: 'pad-status', connected: false });
  hub.handle(phone, { t: 'pad-join', s: 'S2' });
  hub.close(game);
  assert.equal(last('phone').t, 'pad-error');
  assert.equal(hub.sessions.has('S2'), false);
});

test('non-pad messages are left to the room server', () => {
  const { hub, mk } = setup();
  assert.equal(hub.handle(mk('x'), { t: 'create' }), false);
});
