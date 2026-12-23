/**
 * The pictures of the README and the store (docs/), with the sample tank
 * (made-up sessions): the bar of 1920×462 by day, at dusk and at night, and
 * the smaller screens (800×480, 320×240, an ESP32's 172×320 and an e-ink
 * panel's 400×300).
 *
 *   node scripts/screenshots.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { demoSessions, DEMO_WEATHER } from '../src/demo.ts';
import { paint, prepare } from './paint.ts';

prepare();
const out = new URL('../docs/', import.meta.url);
mkdirSync(out, { recursive: true });
const NOW = Date.parse('2026-12-09T13:40:00');
const sources = (locale: string, call = false) => ({ 'agents/sessions': { sessions: demoSessions(NOW, locale), zombieMs: 15 * 60_000 }, 'weather/current': DEMO_WEATHER, ...(call ? { 'calls/active': { active: true } } : {}) });
const save = (name: string, c: { toBuffer(t: 'image/png'): Buffer }) => writeFileSync(new URL(name, out), c.toBuffer('image/png'));
const swim = { kind: 'swim', t: 0.3, i: 5 } as const;

// docs/<widget>.png is the widget's picture in the store.
save('tank.png', paint({ width: 1920, height: 462, now: NOW, sources: sources('en'), locale: 'en', options: { light: 'day' }, motion: swim }));
save('aquarium-es-dusk.png', paint({ width: 1920, height: 462, now: NOW, sources: sources('es', true), locale: 'es', options: { light: 'dusk' }, motion: swim }));
save('aquarium-night.png', paint({ width: 1920, height: 462, now: NOW, sources: sources('de'), locale: 'de', options: { light: 'night' } }));
// The smaller screens side by side.
const shots = [[800, 480, 'midnight', 'en'], [320, 240, 'midnight', 'es'], [172, 320, 'midnight', 'zh-Hant'], [400, 300, 'ink', 'de']] as const;
const W = shots.reduce((a, [w]) => a + w + 16, 16);
const sheet = createCanvas(W, 512);
const g = sheet.getContext('2d');
g.fillStyle = '#20242c';
g.fillRect(0, 0, W, 512);
let x = 16;
for (const [w, h, theme, locale] of shots) {
  g.drawImage(paint({ width: w, height: h, now: NOW, sources: sources(locale), theme, locale, options: { light: 'day' } }), x, 16);
  x += w + 16;
}
save('screens.png', sheet);
console.log('docs: tank.png, aquarium-es-dusk.png, aquarium-night.png, screens.png');
