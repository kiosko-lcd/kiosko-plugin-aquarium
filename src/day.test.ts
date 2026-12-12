import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asTally, tallyNext } from './day.ts';
import { lightAt, weatherOf } from './light.ts';
import { session } from './demo.ts';

const Z = 15 * 60_000;

test('the light by the clock, and the weather in the water', () => {
  assert.equal(lightAt(7 * 60), 'dawn');
  assert.equal(lightAt(13 * 60), 'day');
  assert.equal(lightAt(19 * 60 + 30), 'dusk');
  assert.equal(lightAt(23 * 60), 'night');
  assert.equal(lightAt(3 * 60), 'night');
  assert.deepEqual(weatherOf(undefined), { dim: 0, rain: 0 });
  assert.equal(weatherOf({ code: 0 }).dim, 0);
  assert.ok(weatherOf({ code: 65 }).dim > weatherOf({ code: 61 }).dim);
  assert.ok(weatherOf({ code: 61 }).rain > 0);
  assert.equal(weatherOf({ code: 3 }).rain, 0);
});

test('the day counts turns finished, pull requests and the time they waited for you', () => {
  const t0 = Date.parse('2026-12-09T13:00:00');
  let t = tallyNext(null, [session(t0, 'a', 'claude', 'a', 'permission', 0), session(t0, 'b', 'codex', 'b', 'active', 0)], t0, Z);
  assert.equal(t.served, 0);
  const t1 = t0 + 7 * 60_000;
  t = tallyNext(t, [session(t1, 'a', 'claude', 'a', 'active', 0), session(t1, 'b', 'codex', 'b', 'ready', 0, { pr: { url: 'https://example.com/p/1', number: 1, repo: 'x/y' } })], t1, Z);
  assert.equal(t.waitedMs, 7 * 60_000);
  assert.equal(t.served, 1);
  assert.equal(t.withPr, 1);
  // The same ready turn seen again is not another meal.
  t = tallyNext(t, [session(t1, 'b', 'codex', 'b', 'ready', 0)], t1 + 60_000, Z);
  assert.equal(t.served, 1);
  // A new day starts from zero.
  t = tallyNext(t, [], Date.parse('2026-12-10T09:00:00'), Z);
  assert.deepEqual([t.served, t.withPr, t.waitedMs], [0, 0, 0]);
  assert.deepEqual(asTally(JSON.parse(JSON.stringify(t))), t);
  assert.equal(asTally({ nonsense: true }), null);
});
