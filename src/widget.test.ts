import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { renderWidget, widgetState } from '@kiosko/sdk/testing';
import { createBaseContext, themeById } from '@kiosko/sdk';
import plugin, { feeding, feedingSkips, movePlan, schoolFor, tank } from './index.ts';
import { demoSessions, DEMO_WEATHER, session } from './demo.ts';
import { flakesOf, feedOrder, keptSizes } from './scene.ts';

const NOW = Date.parse('2026-12-09T13:40:00');
const sourcesOf = (sessions = demoSessions(NOW)) => ({ 'agents/sessions': { sessions, zombieMs: 15 * 60_000 }, 'weather/current': DEMO_WEATHER });
const defaults = (w: { options?: unknown }) => Object.fromEntries(Object.entries((w.options as { props: Record<string, { default?: unknown }> }).props).map(([k, f]) => [k, f.default]));

test('a bar, a medium panel, a small screen and a tall one, in five languages and every light', () => {
  for (const locale of ['en', 'es', 'de', 'zh-Hant', 'zh-Hans']) {
    for (const size of [{ w: 1920, h: 462 }, { w: 800, h: 480 }, { w: 320, h: 240 }, { w: 172, h: 320 }, { w: 480, h: 800 }]) {
      for (const light of ['day', 'dusk', 'night']) {
        const r = renderWidget(tank, { size, locale, now: NOW, sources: sourcesOf(), options: { light } });
        assert.equal(r.error, undefined, `${locale} ${size.w}×${size.h} ${light}`);
        assert.equal(r.outside, 0);
      }
    }
  }
});

test('the bar: big tags at the glass with the wait, the oldest in front', () => {
  const r = renderWidget(tank, { size: { w: 1920, h: 462 }, locale: 'es', now: NOW, sources: sourcesOf() });
  assert.ok(r.texts.includes('tide-app'), r.texts.join(' | '));
  assert.ok(r.texts.includes('coral-db'));
  assert.ok(r.texts.some((t) => /^7 min · Pide permiso/.test(t)), r.texts.join(' | '));
  assert.ok(r.texts.some((t) => /^3 min · Pregunta/.test(t)));
  // Working fish say their project and agent; the finished one, at the surface.
  assert.ok(r.texts.includes('kelp-api'));
  assert.ok(r.texts.some((t) => /pearl-docs · terminada/.test(t)));
  assert.ok(r.texts.includes('Error de API'));
});

test('labels off: no project names at all', () => {
  const r = renderWidget(tank, { size: { w: 1920, h: 462 }, locale: 'en', now: NOW, sources: sourcesOf(), options: { labels: 'none' } });
  assert.ok(!r.texts.some((t) => /tide-app|kelp-api|pearl-docs/.test(t)), r.texts.join(' | '));
  assert.ok(r.texts.some((t) => /Needs permission/.test(t)));
});

test('a small screen and e-ink: the fish waiting longest, as a card', () => {
  const small = renderWidget(tank, { size: { w: 172, h: 320 }, locale: 'en', now: NOW, sources: sourcesOf() });
  assert.ok(small.texts.some((t) => t.startsWith('tide-app')), small.texts.join(' | '));
  assert.ok(small.texts.some((t) => /Needs permission · 7 min/.test(t)));
  const ink = renderWidget(tank, { size: { w: 800, h: 480 }, theme: 'ink', locale: 'de', now: NOW, sources: sourcesOf() });
  assert.ok(ink.texts.some((t) => /Will Erlaubnis · 7 Min/i.test(t)), ink.texts.join(' | '));
  const empty = renderWidget(tank, { size: { w: 172, h: 320 }, locale: 'es', now: NOW, sources: sourcesOf([]) });
  assert.ok(empty.texts.includes('Nada te espera'));
  for (const locale of ['zh-Hant', 'zh-Hans']) {
    const r = renderWidget(tank, { size: { w: 172, h: 320 }, locale, now: NOW, sources: sourcesOf(demoSessions(NOW, locale)) });
    assert.ok(r.texts.some((t) => /需要你/.test(t)), r.texts.join(' | '));
  }
});

test('urgent while something waits at the glass; idle with nobody in', () => {
  assert.equal(widgetState(tank, 'urgent', { now: NOW, sources: sourcesOf() }), true);
  const working = [session(Date.now(), 'a', 'claude', 'a', 'active', 2)];
  assert.equal(widgetState(tank, 'urgent', { sources: sourcesOf(working) }), false);
  assert.equal(widgetState(tank, 'idle', { sources: sourcesOf([]) }), true);
  assert.equal(widgetState(tank, 'idle', { sources: sourcesOf(working) }), false);
});

test('at rest it paints once a minute and keeps the composed tank, a canvas per size', () => {
  renderWidget(tank, { size: { w: 1920, h: 462 }, now: NOW, sources: sourcesOf() });
  renderWidget(tank, { size: { w: 1920, h: 462 }, now: NOW + 60_000, sources: sourcesOf() });
  renderWidget(tank, { size: { w: 800, h: 480 }, now: NOW, sources: sourcesOf() });
  assert.ok(keptSizes().length <= 2);
  assert.equal((tank.redraw as () => unknown)(), 'minute');
  const box = { x: 0, y: 0, w: 1920, h: 462 };
  // Short gestures now and then; none when all sleep, or nobody is in.
  const ask = (sessions: ReturnType<typeof demoSessions>) => tank.animation!({ trigger: 'idle', options: defaults(tank), sources: sourcesOf(sessions), data: undefined, now: NOW, rnd: Math.random, box } as never);
  const plan = ask(demoSessions(NOW));
  assert.equal(plan?.id, 'swim');
  assert.ok(plan!.frames <= 3 * plan!.fps + 1);
  assert.equal(ask([]), null);
  assert.equal(ask([session(NOW, 'z', 'claude', 'z', 'active', 30, { failStreak: 3 })]), null);
});

test('a fish going to the glass swims there; a new pull request opens the chest', () => {
  const box = { x: 0, y: 0, w: 1920, h: 462 };
  const before = [session(NOW, 'a', 'claude', 'a', 'active', 5)];
  const after = [session(NOW, 'a', 'claude', 'a', 'permission', 0)];
  const plan = tank.animation!({ trigger: 'data', options: defaults(tank), sources: sourcesOf(after), prev: { sources: sourcesOf(before), data: undefined }, data: undefined, now: NOW, rnd: Math.random, box } as never);
  assert.equal(plan?.id, 'move');
  const pr = [session(NOW, 'a', 'claude', 'a', 'ready', 0, { pr: { url: 'https://example.com/a/1', number: 1, repo: 'a' } })];
  const chest = tank.animation!({ trigger: 'data', options: defaults(tank), sources: sourcesOf(pr), prev: { sources: sourcesOf(before), data: undefined }, data: undefined, now: NOW, rnd: Math.random, box } as never);
  assert.equal(chest?.id, 'chest');
  const o = defaults(tank) as never;
  assert.equal(movePlan(schoolFor(sourcesOf(before), o, NOW), schoolFor(sourcesOf(before), o, NOW)), null);
});

test('feeding time: the real tank of the moment, the finished ones eat first, never while something waits', async () => {
  const o = { ...defaults(feeding), labels: 'agent', light: 'clock', sizeBy: 'tokens', projects: [], agents: [], seconds: 34, showEmpty: false } as never;
  assert.equal(feedingSkips(sourcesOf(), o, NOW), true);
  const calm = demoSessions(NOW).filter((s) => s.state !== 'permission' && s.state !== 'waiting');
  assert.equal(feedingSkips(sourcesOf(calm), o, NOW), false);
  assert.equal(feedingSkips(sourcesOf([]), o, NOW), true);
  const school = schoolFor(sourcesOf(calm), o, NOW);
  const order = feedOrder(school);
  const ready = school.fish.find((f) => f.place === 'surface')!;
  const others = school.fish.filter((f) => f.place !== 'surface');
  assert.ok(others.every((f) => order.get(f.id)! > order.get(ready.id)!));
  const flakes = flakesOf(school);
  assert.ok(flakes.length >= 20);
  assert.equal(flakes[0]!.who, ready.id);
  const base = createBaseContext({ now: NOW, locale: 'es' });
  const api = { createCanvas: (w: number, h: number) => createCanvas(w, h), loadImage } as never;
  const player = await feeding.prepare({ ...base, options: o, width: 1920, height: 462, seed: 1, theme: themeById('midnight'), canvas: api, sources: { ...sourcesOf(calm), 'aquarium/day': { served: 3, withPr: 1, waitedMs: 600_000 } } } as never);
  assert.ok(player);
  assert.equal(player.frames, 34 * 6);
  const c = createCanvas(1920, 462);
  for (const i of [0, 60, 120, player.frames - 1]) await player.draw(c.getContext('2d') as never, i);
  const none = await feeding.prepare({ ...base, options: o, width: 1920, height: 462, seed: 1, theme: themeById('midnight'), canvas: api, sources: sourcesOf() } as never);
  assert.equal(none, null);
});

test('the plugin declares what it reads', () => {
  assert.deepEqual([...plugin.permissions!.sources!].sort(), ['agents/sessions', 'calls/active', 'weather/current']);
  assert.equal(plugin.version, JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
});
