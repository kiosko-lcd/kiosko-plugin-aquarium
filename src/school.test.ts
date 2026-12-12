import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookOf } from './agents.ts';
import { session } from './demo.ts';
import { activityOf, geometryOf, growthOf, layoutSchool, PLACE_OF, type SchoolOptions } from './school.ts';
import { DEFAULT_JUNIOR, DEFAULT_SENIOR, patternsOf } from './rank.ts';

const NOW = Date.parse('2026-12-09T13:40:00');
const Z = 15 * 60_000;
const O: SchoolOptions = { now: NOW, zombieMs: Z, w: 1920, ranks: { senior: patternsOf(DEFAULT_SENIOR), junior: patternsOf(DEFAULT_JUNIOR) }, sizeBy: 'tokens', fry: true };

test('each state is a place and a gesture', () => {
  const a = (state: Parameters<typeof session>[4], extra = {}) => activityOf(session(NOW, 'x', 'claude', 'p', state, 1, extra), NOW, Z);
  assert.equal(a('active'), 'swim');
  assert.equal(a('active', { event: 'UserPromptSubmit' }), 'think');
  assert.equal(a('permission', { detail: 'Bash: rm -rf build' }), 'permission');
  assert.equal(a('permission', { detail: 'AskUserQuestion: which one?' }), 'question');
  assert.equal(a('waiting'), 'question');
  assert.equal(a('ready'), 'ready');
  assert.equal(a('idle'), 'fresh');
  assert.equal(a('waiting', { apiError: 'overloaded' }), 'ink');
  assert.equal(a('active', { updated: NOW - 10 * 60_000 }), 'sleep');
  assert.equal(a('active', { failStreak: 3 }), 'sleep');
  assert.equal(PLACE_OF.permission, 'glass');
  assert.equal(PLACE_OF.ready, 'surface');
  assert.equal(PLACE_OF.sleep, 'bottom');
  assert.equal(PLACE_OF.ink, 'water');
});

test('the glass: the longest waiting nearest you (the right, the biggest), the rest to its left', () => {
  const s = [
    session(NOW, 'new', 'codex', 'new', 'permission', 2),
    session(NOW, 'old', 'claude', 'old', 'waiting', 9),
    session(NOW, 'mid', 'gemini', 'mid', 'permission', 5),
    session(NOW, 'w', 'claude', 'w', 'active', 5),
  ];
  const b = layoutSchool(s, O);
  assert.deepEqual(b.queue.map((q) => q.session.session_id), ['old', 'mid', 'new']);
  const at = (id: string) => b.fish.find((f) => f.id === id)!;
  assert.equal(at('old').slot, 0);
  assert.ok(at('old').x > at('mid').x && at('mid').x > at('new').x);
  assert.ok(at('old').x > b.geo.glass.x0);
  assert.ok(at('w').x < b.geo.glass.x0);
});

test('a fish keeps its spot in the water while others come and go', () => {
  const base = [session(NOW, 'a', 'claude', 'a', 'active', 5), session(NOW, 'b', 'codex', 'b', 'active', 5), session(NOW, 'c', 'kimi', 'c', 'active', 5)];
  const one = layoutSchool(base, O);
  const two = layoutSchool([{ ...base[0]!, state: 'permission' }, base[1]!, base[2]!, session(NOW, 'd', 'qwen', 'd', 'active', 1)], O);
  const xy = (b: typeof one, id: string) => b.fish.find((f) => f.id === id)!;
  for (const id of ['b', 'c']) assert.deepEqual([xy(one, id).x, xy(one, id).y], [xy(two, id).x, xy(two, id).y]);
  assert.equal(xy(two, 'a').place, 'glass');
  assert.ok(xy(two, 'a').home, 'its spot in the water is kept');
});

test('more fish than spots: a "+N"', () => {
  const many = Array.from({ length: 30 }, (_, k) => session(NOW, `s${k}`, 'claude', `p${k}`, 'active', k));
  const b = layoutSchool(many, O);
  assert.equal(b.fish.length + b.overflow.water, 30);
  assert.ok(b.overflow.water > 0);
  const waits = Array.from({ length: 7 }, (_, k) => session(NOW, `q${k}`, 'claude', `q${k}`, 'permission', k));
  const q = layoutSchool(waits, O);
  assert.equal(q.overflow.glass, 7 - geometryOf(1920).front.length);
});

test('size: by rank and by tokens or cost, within limits; species and colour by kind of agent', () => {
  const big = layoutSchool([session(NOW, 'o', 'claude', 'o', 'active', 1, { model: 'claude-opus-5-5', tokens: 50_000_000 })], O).fish[0]!;
  const small = layoutSchool([session(NOW, 'h', 'claude', 'h', 'active', 1, { model: 'claude-haiku-5-5', tokens: 1_000 })], O).fish[0]!;
  const plain = layoutSchool([session(NOW, 'n', 'claude', 'n', 'active', 1)], O).fish[0]!;
  assert.equal(big.rank, 'senior');
  assert.equal(small.rank, 'junior');
  assert.ok(big.size > plain.size && plain.size > small.size);
  assert.ok(big.size <= 124 * 1.18 * 1.2 + 1);
  assert.equal(growthOf({ tokens: 1e12 }, 'tokens'), 1.2);
  assert.equal(growthOf({ tokens: 1 }, 'tokens'), 0.85);
  assert.equal(growthOf({ cost: 20 }, 'cost'), 1.2);
  assert.equal(growthOf({ tokens: 1e9 }, 'none'), 1);
  assert.equal(lookOf('claude').species, 'veil');
  assert.equal(lookOf('codex').species, 'oval');
  assert.notEqual(lookOf('gemini').color, lookOf('claude').color);
  assert.deepEqual(lookOf('someday-cli'), lookOf('someday-cli'));
});

test('subagents are fry (three at most, then "+N"), only in the water', () => {
  const b = layoutSchool([session(NOW, 'a', 'claude', 'a', 'active', 1, { subagents: 5 }), session(NOW, 'b', 'claude', 'b', 'ready', 1, { subagents: 2 })], O);
  const a = b.fish.find((f) => f.id === 'a')!;
  assert.deepEqual([a.fry, a.fryMore], [3, 2]);
  assert.equal(b.fish.find((f) => f.id === 'b')!.fry, 0);
  assert.equal(layoutSchool([session(NOW, 'a', 'claude', 'a', 'active', 1, { subagents: 5 })], { ...O, fry: false }).fish[0]!.fry, 0);
});

test('the chest knows the pull requests', () => {
  const b = layoutSchool([session(NOW, 'a', 'claude', 'a', 'ready', 1, { pr: { url: 'https://example.com/x/1', number: 1, repo: 'x' } }), session(NOW, 'b', 'claude', 'b', 'active', 1)], O);
  assert.equal(b.pearls, 1);
});
