/**
 * Paints the aquarium: the tank of the moment's light and weather (water,
 * sunbeams and caustics, sand, the cave, rocks and plants: composed once per
 * size and kept), then what changes: the fish, their fry and bubbles, the
 * cloud of ink of an API error, the chest, the anemone with you in it, the
 * tags of what waits at the glass, and the labels.
 *
 * Wide tiles (a bar) and medium ones see the whole tank, its width the
 * tile's shape; a small tile, a tall one or an e-ink screen, the fish that
 * waits longest as a card (see `paintCard`).
 *
 * No flashes (WCAG 2.3.1): nothing changes its brightness much from one
 * frame to the next; a fish at the glass taps it by moving, not by
 * blinking.
 */
import type { Canvas, Formatters, Graphics, Localized, PluralForms, Theme } from '@kiosko/sdk';
import type * as Kit from '@loksly/lcd-canvas-kit';
import { createCanvas } from './canvas.ts';
import { mix, rgba, shade } from './color.ts';
import { paintBubble, paintChest, paintFrontFish, paintFry, paintSideFish } from './fish.ts';
import { hashString } from './hash.ts';
import type { Light, Weather } from './light.ts';
import { H, SAND, SURFACE, tankWidth, type Activity, type Fish, type Place, type School } from './school.ts';
import { subagentsOf } from './types.ts';
import { ACTIVITY, AT_TOP, FED, MORE_WAITING, PEARLS, SWIMMING, WORDS } from './words.ts';

export type LabelMode = 'agent' | 'state' | 'none';

/** What moves, frame by frame, in an animation (none: the still picture). */
export type Motion =
  /** `loop`: seconds since a long run of swimming began (the demo video), so the loops go on without a jump. */
  | { kind: 'swim'; t: number; i: number; loop?: number }
  | { kind: 'move'; t: number; i: number; from: Record<string, { x: number; y: number; place: Place }>; gone: Gone[]; loop?: number }
  | { kind: 'chest'; t: number; i: number; loop?: number }
  | { kind: 'feed'; t: number; i: number; fps: number };

export interface Gone {
  id: string;
  x: number;
  y: number;
  look: Fish['look'];
  size: number;
}

export interface Summary {
  served: number;
  withPr: number;
  waitedMs: number;
}

export interface SceneInput {
  school: School;
  light: Light;
  weather: Weather;
  labels: LabelMode;
  youName: string;
  /** You (the fish of the anemone): shown, and on the phone. */
  you: boolean;
  onCall: boolean;
  /** The day so far (the end of feeding time). */
  summary?: Summary | null;
  now: number;
  theme: Theme;
  kit: typeof Kit;
  t: (text: Localized) => string;
  plural: (n: number, forms: Record<string, PluralForms>) => string;
  fmt: Formatters;
  motion?: Motion | undefined;
  view?: { id: string } | null;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** From the tank to the panel: `panel = o + tank * s`. */
export interface Transform {
  s: number;
  ox: number;
  oy: number;
  w: number;
}

/** Too small, or too tall, for the tank (a little screen, an ESP32's): the fish that waits longest, as a card. */
export function isSmall(box: Pick<Box, 'w' | 'h'>): boolean {
  return box.w < 300 || box.h < 170 || box.w / box.h < 1;
}

export function transformFor(box: Box): Transform {
  const w = tankWidth(box.w, box.h);
  const s = Math.min(box.w / w, box.h / H);
  return { s, w, ox: Math.round(box.x + (box.w - w * s) / 2), oy: Math.round(box.y + (box.h - H * s) / 2) };
}

/** The tank's width for a tile (the layout is made for it). */
export function widthFor(box: Pick<Box, 'w' | 'h'>): number {
  return tankWidth(box.w, box.h);
}

function roundRect(g: Graphics, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + k, y);
  g.arcTo(x + w, y, x + w, y + h, k);
  g.arcTo(x + w, y + h, x, y + h, k);
  g.arcTo(x, y + h, x, y, k);
  g.arcTo(x, y, x + w, y, k);
  g.closePath();
}

/** A number in [0, 1) from a seed: the same everywhere. */
export function noise(seed: number): number {
  let t = (seed + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const smooth = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

/** Label text size at a scale (bars: 14 px at 462 high). */
export function labelSize(s: number): number {
  return Math.max(9, Math.round(14 * Math.min(1.6, Math.max(0.6, s))));
}

const frameOf = (m: Motion | undefined): number => (m && m.t > 0 && m.t < 1 ? m.i : -1);

// ---------- The water ----------

const WATER: Record<Light, [string, string, string]> = {
  dawn: ['#9cc3cf', '#3f84a3', '#183f5a'],
  day: ['#5ec0df', '#1f82ab', '#0c4767'],
  dusk: ['#8a8fba', '#3e5a8c', '#1a2750'],
  night: ['#1f5791', '#0f2f5a', '#06142a'],
};
/** The lamp of the tank's lid: warm by day, blue at night. */
const LAMP: Record<Light, string> = { dawn: '#ffd9b0', day: '#fff6dc', dusk: '#ffc48a', night: '#7fb4ff' };

/** The colour of the water at a height (labels and the card use it too). */
export function waterAt(light: Light, k: number): string {
  const [a, b, c] = WATER[light];
  return k < 0.5 ? mix(a, b, k * 2) : mix(b, c, (k - 0.5) * 2);
}

interface Kept {
  key: string;
  canvas: Canvas;
}
const bases = new Map<string, Kept>();
const MAX_BASES = 2;

/** The sizes composed and kept now (tests). */
export function keptSizes(): string[] {
  return [...bases.keys()];
}

export function forgetKept(): void {
  bases.clear();
}

/** The tank of this light and weather at this tile's size: composed once, kept on the same canvas. */
function baseFor(input: SceneInput, box: Box, tr: Transform): Canvas {
  const w = Math.max(1, Math.round(box.w)), h = Math.max(1, Math.round(box.h));
  const size = `${w}x${h}`;
  const key = `${input.light}|${Math.round(input.weather.dim * 50)}|${tr.w}|${tr.s.toFixed(4)}`;
  const kept = bases.get(size);
  if (kept) {
    bases.delete(size);
    bases.set(size, kept);
    if (kept.key === key) return kept.canvas;
  }
  let k = kept;
  if (!k) {
    k = { key: '', canvas: createCanvas(w, h) };
    bases.set(size, k);
    while (bases.size > MAX_BASES) bases.delete(bases.keys().next().value!);
  }
  const g = k.canvas.getContext('2d') as unknown as Graphics;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  // Above and below the tank (a tile of another shape): the deep water.
  g.fillStyle = WATER[input.light][2];
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(tr.ox - box.x, tr.oy - box.y);
  g.scale(tr.s, tr.s);
  g.beginPath();
  g.rect(0, 0, tr.w, H);
  g.clip();
  paintTank(g, tr.w, input.light, input.weather, input.school);
  g.restore();
  k.key = key;
  return k.canvas;
}

/** The tank without anyone in it, in tank coordinates. */
function paintTank(g: Graphics, W: number, light: Light, weather: Weather, school: School): void {
  const geo = school.geo;
  // The water.
  const [top, mid, deep] = WATER[light];
  const wg = g.createLinearGradient(0, SURFACE - 10, 0, H);
  wg.addColorStop(0, top);
  wg.addColorStop(0.45, mid);
  wg.addColorStop(1, deep);
  g.fillStyle = wg;
  g.fillRect(0, 0, W, H);
  // Far away: hills of rock and the shadows of plants, in the water's blue.
  g.fillStyle = rgba(shade(deep, -0.1), 0.45);
  g.beginPath();
  g.moveTo(0, SAND);
  for (let x = 0; x <= W; x += 40) g.lineTo(x, SAND - 40 - 50 * noise(x * 7 + 1) - 30 * Math.sin(x / 180));
  g.lineTo(W, SAND);
  g.closePath();
  g.fill();
  g.strokeStyle = rgba(shade(deep, 0.08), 0.5);
  g.lineWidth = 5;
  for (let x = 30; x < W; x += 70 + 60 * noise(x)) {
    const hh = 60 + 90 * noise(x + 3);
    g.beginPath();
    g.moveTo(x, SAND);
    g.bezierCurveTo(x - 10, SAND - hh * 0.4, x + 14, SAND - hh * 0.7, x + 4, SAND - hh);
    g.stroke();
  }
  // Light from above: sunbeams by day, the lamp's cone at night.
  const lamp = LAMP[light];
  const beams = light === 'night' ? 2 : light === 'day' ? 7 : 5;
  const strength = light === 'day' ? 0.11 : light === 'night' ? 0.07 : 0.08;
  for (let k = 0; k < beams; k++) {
    const x = W * (0.08 + (0.84 * (k + 0.5)) / beams) + 40 * (noise(k + 11) - 0.5);
    const wTop = 30 + 40 * noise(k + 5), slant = 120 + 60 * noise(k + 9);
    const bg = g.createLinearGradient(0, SURFACE, 0, SAND);
    bg.addColorStop(0, rgba(lamp, strength * (1 - weather.dim * 2)));
    bg.addColorStop(1, rgba(lamp, 0));
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(x, SURFACE);
    g.lineTo(x + wTop, SURFACE);
    g.lineTo(x + wTop + slant + 60, SAND);
    g.lineTo(x + slant - 20, SAND);
    g.closePath();
    g.fill();
  }
  // Caustics: a net of light under the surface (by day) and on the sand.
  if (light !== 'night') paintCaustics(g, W, SURFACE + 4, 110, light === 'day' ? 0.12 : 0.07, 0);
  // The sand.
  const sg = g.createLinearGradient(0, SAND - 8, 0, H);
  sg.addColorStop(0, '#d8c08c');
  sg.addColorStop(1, '#a88a58');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(0, SAND);
  for (let x = 0; x <= W; x += 30) g.lineTo(x, SAND - 6 * Math.sin(x / 130) - 4 * noise(x));
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.closePath();
  g.fill();
  for (let k = 0; k < W / 9; k++) {
    const x = noise(k * 3 + 1) * W, y = SAND + 6 + noise(k * 3 + 2) * (H - SAND - 8);
    g.fillStyle = ['#8c7a62', '#c9b28a', '#6f6a66', '#e9dcbc'][k % 4]!;
    g.beginPath();
    g.ellipse(x, y, 2 + 4 * noise(k), 1.5 + 2.5 * noise(k + 7), 0, 0, Math.PI * 2);
    g.fill();
  }
  if (light !== 'night') paintCaustics(g, W, SAND + 4, H - SAND - 6, light === 'day' ? 0.16 : 0.08, 77);
  // The cave on the left.
  const cw = geo.cave.w;
  const rock = g.createLinearGradient(0, 160, 0, SAND);
  rock.addColorStop(0, '#6b7480');
  rock.addColorStop(1, '#3a414c');
  g.fillStyle = rock;
  g.beginPath();
  g.moveTo(-10, SAND + 10);
  g.lineTo(-10, 150);
  g.bezierCurveTo(cw * 0.3, 120, cw * 0.75, 170, cw * 0.95, 260);
  g.bezierCurveTo(cw * 1.1, 320, cw * 1.05, 380, cw * 1.12, SAND + 10);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(8,18,32,0.45)';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.08)';
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    g.ellipse(cw * (0.1 + 0.11 * k), 190 + 28 * (k % 3) + 10 * noise(k), 14, 7, -0.3, 0, Math.PI * 2);
    g.fill();
  }
  // Its mouth: dark inside.
  const cave = g.createRadialGradient(cw * 0.55, SAND - 30, 8, cw * 0.55, SAND - 30, cw * 0.4);
  cave.addColorStop(0, '#05080d');
  cave.addColorStop(1, '#1d232c');
  g.fillStyle = cave;
  g.beginPath();
  g.ellipse(cw * 0.58, SAND - 8, cw * 0.32, 62, 0, Math.PI, 0);
  g.closePath();
  g.fill();
  // Rocks on the sand.
  for (const [x, r] of [[geo.chest.x - 150, 34], [geo.chest.x + 120, 22], [geo.glass.x0 + 70, 40], [W - 60, 30]] as const) {
    if (x < cw || x > W) continue;
    const rg = g.createLinearGradient(0, SAND - r, 0, SAND + 6);
    rg.addColorStop(0, '#7d8794');
    rg.addColorStop(1, '#424a56');
    g.fillStyle = rg;
    g.beginPath();
    g.ellipse(x, SAND + 2, r * 1.5, r, 0, Math.PI, 0);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(8,18,32,0.4)';
    g.lineWidth = 2;
    g.stroke();
  }
  // Plants: tall ribbons, in clumps.
  const clumps = [cw + 8, geo.chest.x - 230, geo.chest.x + 190, geo.glass.x0 + 20, W - 24].filter((x, k, a) => x > cw - 20 && x < W + 10 && a.indexOf(x) === k);
  clumps.forEach((x, c) => paintPlant(g, x, 150 + 110 * noise(c + 31), c));
  // A pink coral fan by the glass.
  paintCoral(g, geo.glass.x0 + 150, SAND + 2);
  // The surface: the light of the lid above it, a bright wavy line.
  const lid = g.createLinearGradient(0, 0, 0, SURFACE);
  lid.addColorStop(0, '#0a0f16');
  lid.addColorStop(0.7, '#18222e');
  lid.addColorStop(1, rgba(lamp, 0.55));
  g.fillStyle = lid;
  g.fillRect(0, 0, W, SURFACE - 2);
  g.strokeStyle = rgba(lamp, 0.75);
  g.lineWidth = 2;
  g.beginPath();
  for (let x = 0; x <= W; x += 12) g.lineTo(x, SURFACE - 2 + 2.5 * Math.sin(x / 23) + 1.5 * Math.sin(x / 7));
  g.stroke();
  // The glass: two faint reflections.
  g.fillStyle = 'rgba(255,255,255,0.045)';
  for (const [x, ww] of [[W * 0.78, 60], [W * 0.86, 22]] as const) {
    g.beginPath();
    g.moveTo(x, SURFACE);
    g.lineTo(x + ww, SURFACE);
    g.lineTo(x + ww - 140, H);
    g.lineTo(x - 140, H);
    g.closePath();
    g.fill();
  }
  // Night and the weather: darker.
  if (light === 'night') {
    g.fillStyle = 'rgba(4,10,30,0.34)';
    g.fillRect(0, SURFACE, W, H);
  }
  if (weather.dim > 0) {
    g.fillStyle = `rgba(10,18,30,${weather.dim.toFixed(3)})`;
    g.fillRect(0, 0, W, H);
  }
}

function paintCaustics(g: Graphics, W: number, y0: number, hh: number, a: number, seed: number, shift = 0): void {
  g.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
  g.lineWidth = 1.6;
  const cell = 46;
  for (let y = y0; y < y0 + hh; y += cell * 0.6) {
    const fade = 1 - (y - y0) / hh;
    g.globalAlpha = Math.max(0, fade);
    for (let x = -cell; x < W + cell; x += cell) {
      const n = noise(Math.round(x * 13 + y * 7) + seed);
      const dx = Math.sin((x + y) / 60 + shift) * 8;
      g.beginPath();
      g.moveTo(x + dx, y + n * 10);
      g.bezierCurveTo(x + cell * 0.3 + dx, y - 8 + n * 6, x + cell * 0.6 + dx, y + 14 - n * 6, x + cell + dx, y + noise(Math.round(x * 13 + y * 7) + seed + 1) * 10);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}

function paintPlant(g: Graphics, x: number, tall: number, seed: number): void {
  const blades = 5 + (seed % 3);
  for (let k = 0; k < blades; k++) {
    const bx = x + (k - blades / 2) * 9;
    const h = tall * (0.55 + 0.45 * noise(seed * 17 + k));
    const lean = (noise(seed * 5 + k) - 0.5) * 50;
    const col = k % 2 ? '#2f8f5a' : '#46a96a';
    const grad = g.createLinearGradient(0, SAND, 0, SAND - h);
    grad.addColorStop(0, shade(col, -0.35));
    grad.addColorStop(1, shade(col, 0.2));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(bx - 5, SAND + 4);
    g.bezierCurveTo(bx - 14 + lean * 0.3, SAND - h * 0.4, bx + lean - 8, SAND - h * 0.7, bx + lean, SAND - h);
    g.bezierCurveTo(bx + lean + 8, SAND - h * 0.7, bx + 14 + lean * 0.3, SAND - h * 0.4, bx + 5, SAND + 4);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(8,30,20,0.35)';
    g.lineWidth = 1.2;
    g.stroke();
  }
}

function paintCoral(g: Graphics, x: number, y: number): void {
  g.strokeStyle = '#e0708f';
  g.lineCap = 'round';
  const branch = (bx: number, by: number, ang: number, len: number, depth: number): void => {
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    g.lineWidth = Math.max(2, depth * 2.6);
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(ex, ey);
    g.stroke();
    if (depth > 1) {
      branch(ex, ey, ang - 0.42, len * 0.72, depth - 1);
      branch(ex, ey, ang + 0.38, len * 0.7, depth - 1);
    }
  };
  branch(x, y, -Math.PI / 2, 34, 4);
  g.lineCap = 'butt';
}

// ---------- Where each fish is in this frame ----------

export interface Placed {
  fish: Fish;
  x: number;
  y: number;
  /** Facing (and turning): -1 to 1. */
  dir: number;
  tail: number;
  mouth: number;
  tilt: number;
  /** For the glass: how far forward it leans (a tap on the glass). */
  lean: number;
  alpha: number;
}

const SPEED: Record<Activity, number> = { swim: 1.8, think: 0.55, fresh: 0.3, ink: 0.25, permission: 0, question: 0, ready: 0, sleep: 0 };
const ORBIT: Record<Activity, [number, number]> = { swim: [46, 16], think: [26, 22], fresh: [14, 6], ink: [10, 5], permission: [0, 0], question: [0, 0], ready: [14, 0], sleep: [0, 0] };

/** Where a fish in the water swims at this phase of its loop: an ellipse about its spot. */
function orbit(f: Fish, phase: number): { x: number; y: number; dir: number } {
  const [rx, ry] = ORBIT[f.activity];
  const x = f.x + rx * Math.cos(phase), y = f.y + ry * Math.sin(phase * (f.activity === 'think' ? 1 : 2)) * 0.8;
  // Moving right when -sin > 0; turning (narrower) near the ends.
  const v = -Math.sin(phase);
  const dir = rx ? Math.max(-1, Math.min(1, v / 0.35)) : f.dir;
  return { x, y, dir: Math.abs(dir) < 0.15 ? (dir < 0 ? -0.15 : 0.15) : dir };
}

/** The fish of the school as this frame shows them. */
export function placeFish(input: Pick<SceneInput, 'school' | 'motion' | 'now'>): Placed[] {
  const m = input.motion;
  const i = frameOf(m);
  const loop = m && 'loop' in m ? m.loop : undefined;
  const t = m && m.t > 0 && m.t < 1 ? m.t : 0;
  // A little different every minute: the loops move on with the clock (in the demo video, with its own clock).
  const minute = loop !== undefined ? 0 : Math.floor(input.now / 60_000);
  const swimT = loop !== undefined ? loop / 3 : t;
  const out: Placed[] = [];
  for (const f of input.school.fish) {
    const seed = hashString(f.id);
    const p0 = (seed % 628) / 100 + minute * 0.9;
    let x = f.x, y = f.y, dir: number = f.dir, tail = Math.sin(seed) * 0.3, mouth = 0, tilt = 0, lean = 0;
    if (f.place === 'water') {
      const moving = m?.kind === 'swim' || m?.kind === 'move' || m?.kind === 'chest';
      const o = orbit(f, p0 + (moving ? swimT * SPEED[f.activity] * 2.2 : 0));
      x = o.x;
      y = o.y;
      // Turning (narrower) only while moving; a still picture faces one way.
      dir = moving ? o.dir : o.dir >= 0 ? 1 : -1;
      if (i >= 0) tail = Math.sin(i * (f.activity === 'swim' ? 2.1 : 1.1) + seed) * (f.activity === 'swim' ? 1 : 0.45);
      if (f.activity === 'think') tilt = 0.12 * Math.sin(p0 + swimT * 3);
    } else if (f.place === 'surface') {
      tilt = -0.42;
      x = f.x + ORBIT.ready[0] * Math.sin(p0 + (i >= 0 ? swimT * 2 : 0));
      mouth = i >= 0 ? 0.5 + 0.5 * Math.sin(i * 1.3 + seed) : 0.6;
      if (i >= 0) tail = Math.sin(i * 0.9 + seed) * 0.4;
    } else if (f.place === 'bottom') {
      tilt = 0.1;
      tail = 0;
    } else if (f.place === 'glass') {
      // Taps on the glass now and then: leaning forward, mouth open (no flashes).
      if (m?.kind === 'swim' && i >= 0) {
        const k = Math.max(0, Math.sin((swimT * 3 + (f.slot ? 0.4 : 0)) * Math.PI * 2));
        lean = k * k;
        mouth = lean;
        tail = Math.sin(i * 1.4 + seed);
      } else mouth = 0.3;
    }
    let alpha = 1;
    if (m?.kind === 'move') {
      const from = m.from[f.id];
      const k = smooth(m.t);
      if (from) {
        // What is left of the way from its old spot (a fish that stays keeps swimming its loop).
        x += (from.x - f.x) * (1 - k);
        y += (from.y - f.y) * (1 - k);
        if (Math.abs(from.x - f.x) > 2 && f.place !== 'glass') dir = f.x > from.x ? 1 : -1;
      } else alpha = Math.min(1, m.t * 2.5);
    }
    if (m?.kind === 'feed') ({ x, y, dir, tilt, mouth, tail } = feedPose(input.school, f, { x, y, dir, tilt, mouth, tail }, m.t, i, seed));
    out.push({ fish: f, x, y, dir, tail, mouth, tilt, lean, alpha });
  }
  return out;
}

// ---------- Feeding time ----------

/** When each fish comes up to eat (0..1 of feeding time): the finished ones first, the sleepers last. */
export function feedOrder(school: School): Map<string, number> {
  const order = [...school.fish].sort((a, b) => rankFeed(a) - rankFeed(b) || a.x - b.x);
  return new Map(order.map((f, k) => [f.id, rankFeed(f) * 0.08 + k * 0.012]));
}

function rankFeed(f: Fish): number {
  return f.place === 'surface' ? 0 : f.place === 'water' ? 1 : 2;
}

/** The flakes of food: where each falls and when it starts. */
export function flakesOf(school: School): { x: number; at: number; who: string | null }[] {
  const W = school.w;
  const eaters = [...school.fish].filter((f) => f.place !== 'glass').sort((a, b) => rankFeed(a) - rankFeed(b) || a.x - b.x);
  const n = Math.max(20, eaters.length * 4);
  return Array.from({ length: n }, (_, j) => ({
    x: Math.round(W * 0.14 + (school.geo.glass.x0 - W * 0.14) * noise(j * 5 + 3)),
    at: 0.06 + 0.42 * (j / n) + 0.04 * noise(j + 1),
    who: eaters.length ? eaters[j % eaters.length]!.id : null,
  }));
}

const FEED_UP = 0.16;
const FEED_DOWN = 0.76;

function feedPose(school: School, f: Fish, p: { x: number; y: number; dir: number; tilt: number; mouth: number; tail: number }, t: number, i: number, seed: number) {
  if (f.place === 'glass') return p;
  const delay = feedOrder(school).get(f.id) ?? 0;
  const flakes = flakesOf(school).filter((k) => k.who === f.id);
  const target = flakes[0]?.x ?? f.x;
  const up = smooth((t - 0.06 - delay) / FEED_UP);
  const down = smooth((t - FEED_DOWN) / 0.14);
  const k = up * (1 - down);
  const chase = target + 40 * Math.sin(t * 9 + seed);
  const ty = SURFACE + 46 + (seed % 3) * 14;
  const x = p.x + (chase - p.x) * k;
  const y = p.y + (ty - p.y) * k;
  const dir = k > 0.05 && k < 0.95 ? (chase > p.x ? 1 : -1) : Math.cos(t * 9 + seed) > 0 ? 1 : -1;
  return {
    x,
    y,
    dir: k > 0 ? dir : p.dir,
    tilt: k * -0.3,
    mouth: k > 0.8 && i >= 0 ? 0.5 + 0.5 * Math.sin(i * 1.7 + seed) : p.mouth,
    tail: i >= 0 ? Math.sin(i * 2.3 + seed) : p.tail,
  };
}

function paintFlakes(g: Graphics, tr: Transform, school: School, t: number): void {
  const s = tr.s;
  const order = feedOrder(school);
  for (const [j, f] of flakesOf(school).entries()) {
    if (t < f.at) continue;
    // Eaten once its fish is up there.
    const arrive = (f.who ? (order.get(f.who) ?? 0) : 1) + 0.06 + FEED_UP + 0.03 * (j % 3);
    if (f.who && t > Math.max(arrive, f.at + 0.05)) continue;
    const y = SURFACE + 4 + (t - f.at) * 700;
    if (y > SAND) continue;
    const x = f.x + 8 * Math.sin((t - f.at) * 30 + j);
    g.fillStyle = ['#f2b25c', '#e8785a', '#f5d68a'][j % 3]!;
    g.save();
    g.translate(tr.ox + x * s, tr.oy + y * s);
    g.rotate(j + t * 6);
    g.fillRect(-6 * s, -4 * s, 12 * s, 8 * s);
    g.restore();
  }
}

// ---------- Labels and tags ----------

function pill(g: Graphics, input: Pick<SceneInput, 'theme' | 'kit'>, text: string, cx: number, cy: number, size: number, color: string): void {
  const { theme, kit } = input;
  const f = { size, family: theme.fonts.sansBold, color };
  const w = kit.measureTracked(g, text, f);
  const padX = Math.round(size * 0.45), padY = Math.round(size * 0.28);
  g.fillStyle = rgba(theme.colors.surface, 0.86);
  roundRect(g, Math.round(cx - w / 2 - padX), Math.round(cy - size / 2 - padY), Math.round(w + padX * 2), Math.round(size + padY * 2), Math.round(size * 0.4));
  g.fill();
  kit.drawTracked(g, text, Math.round(cx - w / 2), Math.round(cy + size * 0.36), f);
}

function nameOf(f: Fish, labels: LabelMode): string {
  return labels === 'none' ? f.look.name : f.session.project || f.look.name;
}

/** The second line of a fish's label. */
export function subLabelOf(f: Pick<Fish, 'session' | 'activity' | 'look'>, input: Pick<SceneInput, 'labels' | 't' | 'fmt' | 'now'>): string {
  const state = input.t(ACTIVITY[f.activity]);
  if (f.activity === 'permission' || f.activity === 'question') return `${state} · ${input.fmt.duration(Math.max(0, input.now - f.session.since))}`;
  // An API error always says so.
  if (input.labels === 'agent' && f.activity !== 'ink') return f.look.name;
  return state;
}

/** How much bigger a fish looks at the glass (nearer). */
const FRONT = 1.55;

/** The half height of a fish as drawn from the front, to hang its tag above it. */
function frontTop(size: number): number {
  return size * FRONT * 0.34;
}

function paintLabels(g: Graphics, input: SceneInput, tr: Transform, box: Box, placed: Placed[]): void {
  const { theme, kit } = input;
  const L = labelSize(tr.s);
  const shown = placed.filter((p) => p.fish.place !== 'glass' && p.alpha >= 1).sort((a, b) => a.x - b.x);
  shown.forEach((p, k) => {
    if (input.labels === 'none') return;
    const f = p.fish;
    const maxW = Math.max(40, 150 * tr.s);
    const cx = Math.max(box.x + maxW / 2, Math.min(box.x + box.w - maxW / 2, tr.ox + p.x * tr.s));
    const above = f.size * 0.34;
    // Every other one in the lower row a line higher: neighbours' labels don't overlap.
    const lift = k % 2 && f.place === 'water' && f.y > 250 ? L * 2.4 : 0;
    const top = tr.oy + (p.y - above) * tr.s - lift;
    const under = f.place === 'bottom';
    const cy = under ? tr.oy + (p.y + f.size * 0.3) * tr.s + L : Math.max(box.y + L * 2.2, top - L * 0.4);
    const f1 = { size: L, family: theme.fonts.sansBold };
    const color = f.activity === 'ink' ? theme.colors.alert : f.activity === 'ready' ? theme.colors.ok : theme.colors.inkDim;
    if (f.place === 'surface') {
      // In the dark strip of the lid above it: one line, project and "done".
      const text = kit.truncate(g, `${nameOf(f, input.labels)} · ${input.t(WORDS.done)}`, Math.max(60, 236 * tr.s), f1);
      pill(g, input, text, cx, tr.oy + (SURFACE / 2 - 2) * tr.s, Math.max(9, Math.round(Math.min(L, (SURFACE - 14) * tr.s))), theme.colors.ok);
      return;
    }
    const name = kit.truncate(g, nameOf(f, input.labels), maxW, f1);
    // Small tiles: the project only.
    if (tr.s < 0.62) {
      pill(g, input, name, cx, under ? Math.min(box.y + box.h - L, cy) : cy - L * 0.5, L, theme.colors.ink);
      return;
    }
    const sub = kit.truncate(g, subLabelOf(f, input), maxW, { ...f1, size: Math.round(L * 0.88) });
    if (under) {
      pill(g, input, name, cx, Math.min(box.y + box.h - L * 2.6, cy), L, theme.colors.ink);
      pill(g, input, sub, cx, Math.min(box.y + box.h - L * 0.9, cy + L * 1.25), Math.round(L * 0.88), color);
    } else {
      pill(g, input, name, cx, cy - L * 1.25, L, theme.colors.ink);
      pill(g, input, sub, cx, cy, Math.round(L * 0.88), color);
    }
  });
}

/** The big tag of a fish at the glass: its project, what it wants and for how long; it hangs above it. */
function paintTag(g: Graphics, input: SceneInput, tr: Transform, box: Box, p: Placed, slotW: number): void {
  const { theme, kit, t, fmt, now } = input;
  const f = p.fish;
  const s = tr.s;
  const first = f.slot === 0;
  const big = Math.max(12, Math.round((first ? 30 : 24) * s));
  const small = Math.max(10, Math.round((first ? 22 : 18) * s));
  const w = Math.min(slotW * s * (first ? 1.25 : 0.96), box.w - 8);
  const pad = Math.round(big * 0.4);
  const h = big + small + pad * 3;
  const cx = tr.ox + p.x * s;
  const bottom = tr.oy + (p.y - frontTop(f.size) * (first ? 1.12 : 0.92) - 30) * s;
  const x = Math.max(box.x + 4, Math.min(box.x + box.w - w - 4, cx - w / 2));
  const y = Math.max(box.y + 4, bottom - h);
  // The string it hangs from.
  g.strokeStyle = rgba(theme.colors.ink, 0.5);
  g.lineWidth = Math.max(1, 1.5 * s);
  g.beginPath();
  g.moveTo(cx, y + h);
  g.lineTo(cx, Math.min(tr.oy + (p.y - frontTop(f.size)) * s, y + h + 22 * s));
  g.stroke();
  g.fillStyle = rgba(theme.colors.surface, 0.94);
  roundRect(g, x, y, w, h, Math.round(big * 0.35));
  g.fill();
  g.fillStyle = theme.colors.warn;
  roundRect(g, x, y, Math.max(4, Math.round(6 * s)), h, 2);
  g.fill();
  const f1 = { size: big, family: theme.fonts.sansBold, color: theme.colors.ink };
  const name = nameOf(f, input.labels);
  const size1 = kit.fitSize(g, name, w - pad * 2 - 6 * s, f1, Math.max(10, Math.round(big * 0.6)));
  kit.drawTracked(g, kit.truncate(g, name, w - pad * 2 - 6 * s, { ...f1, size: size1 }), x + pad + 6 * s, y + pad + big * 0.85, { ...f1, size: size1 });
  // The time first: if it doesn't fit, what is cut is the words.
  const line = `${fmt.duration(Math.max(0, now - f.session.since))} · ${t(ACTIVITY[f.activity])}`;
  const f2 = { size: small, family: theme.fonts.sansBold, color: theme.colors.warn };
  f2.size = kit.fitSize(g, line, w - pad * 2 - 6 * s, f2, Math.max(9, Math.round(small * 0.7)));
  kit.drawTracked(g, kit.truncate(g, line, w - pad * 2 - 6 * s, f2), x + pad + 6 * s, y + pad * 2 + big + small * 0.8, f2);
}

// ---------- The card a tap opens ----------

function paintDetail(g: Graphics, input: SceneInput, tr: Transform, box: Box, p: Placed): void {
  const { theme, kit, t, fmt, now } = input;
  const f = p.fish;
  const s = Math.max(0.6, Math.min(1.4, tr.s));
  const L = Math.round(14 * s);
  const lines: [string, string][] = [];
  lines.push([nameOf(f, input.labels), theme.colors.ink]);
  lines.push([`${f.look.name}${f.session.model ? ` · ${f.session.model}` : ''}`, theme.colors.inkDim]);
  lines.push([`${t(ACTIVITY[f.activity])} · ${fmt.duration(Math.max(0, now - f.session.since))}`, f.place === 'glass' ? theme.colors.warn : theme.colors.ink]);
  if (f.activity === 'ink' && f.session.apiError) lines.push([f.session.apiError, theme.colors.alert]);
  const extra: string[] = [];
  if (typeof f.session.tokens === 'number') extra.push(`${Math.round(f.session.tokens / 1000).toLocaleString('en')}k tok`);
  if (typeof f.session.cost === 'number') extra.push(`$${f.session.cost.toFixed(2)}`);
  const n = subagentsOf(f.session);
  if (n) extra.push(`+${n}`);
  if (f.session.pr) extra.push(`PR #${f.session.pr.number}`);
  if (extra.length) lines.push([extra.join(' · '), theme.colors.inkDim]);
  const w = Math.min(box.w - 8, 300 * s);
  const h = lines.length * L * 1.45 + L;
  const fx = tr.ox + p.x * tr.s, fy = tr.oy + (p.y - f.size * 0.4) * tr.s;
  const x = Math.max(box.x + 4, Math.min(box.x + box.w - w - 4, fx - w / 2));
  const y = Math.max(box.y + 4, Math.min(box.y + box.h - h - 4, fy - h - 6));
  g.fillStyle = rgba(theme.colors.surface, 0.95);
  roundRect(g, x, y, w, h, 8 * s);
  g.fill();
  g.fillStyle = f.look.color;
  g.fillRect(x, y + 6 * s, 4 * s, h - 12 * s);
  lines.forEach(([text, color], k) => {
    const font = { size: k === 0 ? Math.round(L * 1.1) : L, family: k === 0 ? theme.fonts.sansBold : theme.fonts.sans, color };
    kit.drawTracked(g, kit.truncate(g, text, w - 20 * s, font), x + 12 * s, y + L * 1.2 + k * L * 1.45, font);
  });
}

// ---------- The small view: a card ----------

/** The fish that waits longest, as a card: for little screens, tall tiles and e-ink. */
export function paintCard(g: Graphics, box: Box, input: SceneInput): void {
  const { theme, kit, t, fmt, now, plural } = input;
  const ink = theme.id.startsWith('ink');
  g.save();
  g.beginPath();
  g.rect(box.x, box.y, box.w, box.h);
  g.clip();
  if (ink) {
    g.fillStyle = theme.colors.bg;
    g.fillRect(box.x, box.y, box.w, box.h);
  } else {
    const wg = g.createLinearGradient(0, box.y, 0, box.y + box.h);
    wg.addColorStop(0, WATER[input.light][1]);
    wg.addColorStop(1, WATER[input.light][2]);
    g.fillStyle = wg;
    g.fillRect(box.x, box.y, box.w, box.h);
  }
  const text = ink ? theme.colors.ink : '#f4fbff';
  const dim = ink ? theme.colors.inkDim : '#bcd8e6';
  const warn = ink ? theme.colors.ink : '#ffc95c';
  const m = Math.max(4, Math.round(Math.min(box.w, box.h) * 0.05));
  const x = box.x + m, w = box.w - m * 2;
  let y = box.y + m;
  const bottom = box.y + box.h - m;
  const q = input.school.queue;
  const first = q[0];
  const firstFish = first ? input.school.fish.find((f) => f.id === first.session.session_id) : undefined;
  const head = Math.max(10, Math.round(Math.min(box.h * 0.1, box.w * 0.1)));
  const hf = { size: head, family: theme.fonts.sansBold, color: first ? warn : dim };
  const title = first ? t(WORDS.needsYou) : t(WORDS.nothing);
  hf.size = kit.fitSize(g, title, w, hf, Math.max(8, Math.round(head * 0.5)));
  y += hf.size;
  kit.drawTracked(g, kit.truncate(g, title, w, hf), x, y, hf);
  y += Math.round(hf.size * 0.5);
  // The counts at the foot.
  const c = input.school.fish;
  const working = c.filter((k) => k.place === 'water').length;
  const done = c.filter((k) => k.place === 'surface').length;
  const counts = [working ? plural(working, SWIMMING) : '', done ? plural(done, AT_TOP) : ''].filter(Boolean).join(' · ');
  const foot = Math.max(9, Math.round(box.h * 0.075));
  const ff = { size: foot, family: theme.fonts.sans, color: dim };
  if (counts) ff.size = kit.fitSize(g, counts, w, ff, 8);
  const end = counts ? bottom - ff.size * 1.4 : bottom;
  if (counts) kit.drawTracked(g, kit.truncate(g, counts, w, ff), x, bottom - 2, ff);
  const look = firstFish?.look ?? c[0]?.look;
  // The fish, looking at you, if there is room.
  const room = end - y;
  const fishH = Math.round(Math.min(room * 0.42, w * 0.55));
  if (look && fishH >= 30) {
    const size = fishH * 1.6;
    if (ink) {
      g.strokeStyle = theme.colors.ink;
      g.lineWidth = Math.max(2, size * 0.02);
      g.beginPath();
      g.ellipse(x + w / 2, y + fishH / 2 + 4, size * 0.28, fishH * 0.42, 0, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = theme.colors.ink;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.arc(x + w / 2 + side * size * 0.11, y + fishH * 0.42, Math.max(2, size * 0.035), 0, Math.PI * 2);
        g.fill();
      }
    } else {
      paintFrontFish(g, { x: x + w / 2, y: y + fishH / 2 + 4, size, look, rank: firstFish?.rank ?? 'normal', mouth: first ? 0.6 : 0.2, flap: 0 });
    }
    y += fishH + 8;
  }
  if (first) {
    const name = input.labels === 'none' ? (firstFish?.look.name ?? '') : first.session.project || firstFish?.look.name || '';
    const nf = { size: Math.max(10, Math.round((end - y) * 0.34)), family: theme.fonts.sansBold, color: text };
    const ns = kit.fitSize(g, name, w, nf, Math.max(9, Math.round(nf.size * 0.5)));
    y += ns;
    kit.drawTracked(g, kit.truncate(g, name, w, { ...nf, size: ns }), x, y, { ...nf, size: ns });
    const line = `${t(ACTIVITY[first.activity])} · ${fmt.duration(Math.max(0, now - first.session.since))}`;
    const tf = { size: Math.max(9, Math.round(ns * 0.7)), family: theme.fonts.sansBold, color: warn };
    const ts = kit.fitSize(g, line, w, tf, 8);
    y += Math.round(ts * 1.3);
    if (y <= end) kit.drawTracked(g, kit.truncate(g, line, w, { ...tf, size: ts }), x, y, { ...tf, size: ts });
    if (q.length > 1) {
      const mf = { size: Math.max(8, Math.round(ts * 0.85)), family: theme.fonts.sans, color: dim };
      y += Math.round(mf.size * 1.4);
      if (y <= end) kit.drawTracked(g, kit.truncate(g, plural(q.length - 1, MORE_WAITING), w, mf), x, y, mf);
    }
  } else if (!c.length) {
    const mf = { size: Math.max(9, Math.round(foot * 1.1)), family: theme.fonts.sans, color: dim };
    kit.drawTracked(g, kit.truncate(g, t(WORDS.emptyTank), w, mf), x, Math.min(end, y + mf.size * 1.3), mf);
  }
  g.restore();
}

// ---------- The whole scene ----------

/** Where the fish are in this frame, for taps. */
export function hitRects(input: Pick<SceneInput, 'school' | 'now'>, box: Box): { id: string; rect: { x: number; y: number; w: number; h: number } }[] {
  const tr = transformFor(box);
  return placeFish({ school: input.school, now: input.now }).map((p) => {
    const front = p.fish.place === 'glass';
    const hw = p.fish.size * (front ? 0.45 : 0.5), hh = p.fish.size * (front ? 0.5 : 0.3);
    return { id: p.fish.id, rect: { x: tr.ox + (p.x - hw) * tr.s, y: tr.oy + (p.y - hh) * tr.s, w: hw * 2 * tr.s, h: hh * 2 * tr.s } };
  });
}

function paintInk(g: Graphics, tr: Transform, p: Placed, t: number): void {
  const s = tr.s;
  const seed = hashString(p.fish.id);
  // Turbid water around it, then the ink.
  const cx0 = tr.ox + p.x * s, cy0 = tr.oy + p.y * s, R = p.fish.size * 1.05 * s;
  const murk = g.createRadialGradient(cx0, cy0, R * 0.2, cx0, cy0, R);
  murk.addColorStop(0, 'rgba(96,104,84,0.42)');
  murk.addColorStop(1, 'rgba(96,104,84,0)');
  g.fillStyle = murk;
  g.beginPath();
  g.ellipse(cx0, cy0, R, R * 0.7, 0, 0, Math.PI * 2);
  g.fill();
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + seed;
    const r = p.fish.size * (0.35 + 0.25 * noise(seed + k)) * (1 + t * 0.25);
    const cx = tr.ox + (p.x + Math.cos(a) * r * 0.8) * s, cy = tr.oy + (p.y + Math.sin(a) * r * 0.45) * s;
    const rr = p.fish.size * (0.28 + 0.12 * noise(seed + k + 9)) * s;
    const ig = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
    ig.addColorStop(0, 'rgba(22,14,36,0.72)');
    ig.addColorStop(1, 'rgba(22,14,36,0)');
    g.fillStyle = ig;
    g.beginPath();
    g.arc(cx, cy, rr, 0, Math.PI * 2);
    g.fill();
  }
}

function paintAnemone(g: Graphics, input: SceneInput, tr: Transform, box: Box, i: number): void {
  const s = tr.s;
  const ax = input.school.geo.anemone.x;
  const base = SAND + 4;
  for (let k = 0; k < 15; k++) {
    const a = -Math.PI / 2 + (k - 7) * 0.17;
    const len = 46 + 14 * noise(k + 3);
    const sway = i >= 0 ? Math.sin(i * 0.5 + k) * 0.12 : Math.sin(k) * 0.08;
    const ex = ax + Math.cos(a + sway) * len, ey = base + Math.sin(a + sway) * len;
    g.strokeStyle = k % 2 ? '#e86aa0' : '#f58bb5';
    g.lineWidth = 7 * s;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(tr.ox + (ax + (k - 7) * 3) * s, tr.oy + base * s);
    g.quadraticCurveTo(tr.ox + (ax + Math.cos(a) * len * 0.5 + sway * 30) * s, tr.oy + (base + Math.sin(a) * len * 0.6) * s, tr.ox + ex * s, tr.oy + ey * s);
    g.stroke();
    g.fillStyle = '#ffd0e2';
    g.beginPath();
    g.arc(tr.ox + ex * s, tr.oy + ey * s, 4 * s, 0, Math.PI * 2);
    g.fill();
  }
  g.lineCap = 'butt';
  // You: a small banded fish in it.
  const yx = ax + (i >= 0 ? 8 * Math.sin(i * 0.4) : 0), yy = base - 52;
  paintSideFish(g, { x: tr.ox + yx * s, y: tr.oy + yy * s, size: 62 * s, look: { name: '', species: 'oval', color: '#f07f2a', fin: '#f07f2a' }, rank: 'junior', dir: -1, bands: true, tail: i >= 0 ? Math.sin(i * 1.5) * 0.6 : 0.2, mouth: input.onCall ? 0.5 : 0 });
  if (input.onCall) {
    const L = labelSize(s);
    const name = input.youName.trim() || input.t(WORDS.you);
    const text = `${name} · ${input.t(WORDS.onCall)}`;
    const cx = Math.max(box.x + 80 * s, Math.min(box.x + box.w - 80 * s, tr.ox + yx * s));
    pill(g, input, input.kit.truncate(g, text, Math.max(60, 220 * s), { size: L, family: input.theme.fonts.sansBold }), cx, tr.oy + (yy - 34) * s - L, L, input.theme.colors.ink);
    // A little handset by it.
    g.save();
    g.translate(tr.ox + (yx - 34) * s, tr.oy + (yy - 6) * s);
    g.rotate(-0.5);
    g.fillStyle = '#20262e';
    roundRect(g, -4 * s, -12 * s, 8 * s, 24 * s, 3 * s);
    g.fill();
    g.restore();
  }
}

function paintSummary(g: Graphics, input: SceneInput, box: Box, sum: Summary, k: number): void {
  const { theme, kit, t, plural, fmt } = input;
  const L = Math.max(12, Math.round(Math.min(box.h * 0.075, box.w * 0.03)));
  const lines: [string, number, string][] = [
    [t(WORDS.summary), Math.round(L * 1.3), theme.colors.ink],
    [plural(sum.served, FED), L, theme.colors.ink],
    ...(sum.withPr ? ([[plural(sum.withPr, PEARLS), L, theme.colors.inkDim]] as [string, number, string][]) : []),
    [sum.waitedMs >= 60_000 ? t(WORDS.youWaited).replace('{t}', fmt.duration(sum.waitedMs)) : t(WORDS.nobodyWaited), L, sum.waitedMs >= 60_000 ? theme.colors.warn : theme.colors.ok],
  ];
  const w = Math.min(box.w * 0.7, Math.max(...lines.map(([s, size]) => kit.measureTracked(g, s, { size, family: theme.fonts.sansBold }))) + L * 3);
  const h = lines.reduce((a, [, size]) => a + size * 1.5, 0) + L;
  const x = box.x + (box.w - w) / 2, y = box.y + box.h * 0.22;
  g.save();
  g.globalAlpha = k;
  g.fillStyle = rgba(theme.colors.surface, 0.93);
  roundRect(g, x, y, w, h, L * 0.6);
  g.fill();
  let yy = y + L * 0.5;
  for (const [s, size, color] of lines) {
    yy += size * 1.5;
    const f = { size, family: theme.fonts.sansBold, color };
    const tt = kit.truncate(g, s, w - L * 2, f);
    kit.drawTracked(g, tt, x + w / 2 - kit.measureTracked(g, tt, f) / 2, yy - size * 0.35, f);
  }
  g.restore();
}

/** Paints the tank (or, on a small tile or e-ink, the card) into `box`. */
export function paintScene(g: Graphics, box: Box, input: SceneInput): void {
  if (isSmall(box) || input.theme.id.startsWith('ink')) {
    paintCard(g, box, input);
    return;
  }
  const tr = transformFor(box);
  const s = tr.s;
  const { theme } = input;
  g.save();
  g.beginPath();
  g.rect(box.x, box.y, box.w, box.h);
  g.clip();
  g.drawImage(baseFor(input, box, tr), box.x, box.y);
  const m = input.motion;
  const i = frameOf(m);
  const t = m && m.t > 0 && m.t < 1 ? m.t : 0;
  // The loops of the swimmers (bubbles, z's): on and on in the demo video.
  const tl = m && 'loop' in m && m.loop !== undefined ? m.loop / 3 : t;
  const feed = m?.kind === 'feed';
  const school = input.school;
  const geo = school.geo;
  const L = labelSize(s);
  const X = (x: number) => tr.ox + x * s, Y = (y: number) => tr.oy + y * s;
  // Feeding: the caustics dance.
  if (feed && input.light !== 'night') {
    g.save();
    g.translate(tr.ox, tr.oy);
    g.scale(s, s);
    paintCaustics(g, tr.w, SURFACE + 4, 90, 0.08, 5, i * 0.35);
    g.restore();
  }
  // Rain on the surface: rings, still or spreading.
  if (input.weather.rain > 0) {
    const n = Math.round(4 + 10 * input.weather.rain);
    for (let k = 0; k < n; k++) {
      const seed = k * 31 + (i >= 0 ? Math.floor(i / 4) * 7 : Math.floor(input.now / 60_000));
      const phase = i >= 0 ? ((i % 4) + 1) / 4 : 0.5;
      const rx = noise(seed) * tr.w;
      g.strokeStyle = `rgba(230,245,255,${(0.45 * (1 - phase * 0.6)).toFixed(3)})`;
      g.lineWidth = Math.max(1, s);
      g.beginPath();
      g.ellipse(X(rx), Y(SURFACE + 2), (4 + 14 * phase) * s, (1.5 + 3 * phase) * s, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // The chest: open while a session has a pull request; opening, with bubbles, when one just did.
  const chestOpen = m?.kind === 'chest' ? smooth(t * 2.5) : school.pearls > 0 ? 1 : 0;
  paintChest(g, X(geo.chest.x), Y(SAND + 6), s, chestOpen, school.pearls);
  if ((m?.kind === 'chest' || (feed && school.pearls > 0)) && i >= 0) {
    for (let k = 0; k < 8; k++) {
      const p = (t * 3 + k / 8) % 1;
      paintBubble(g, X(geo.chest.x + 20 * Math.sin(k * 2 + p * 6)), Y(SAND - 50 - p * 300), (3 + 4 * noise(k)) * s, 1 - p * 0.6);
    }
  }
  const placed = placeFish(input);
  // Sleepers first (on the bottom), then the anemone, ink clouds, the rest, the glass last (nearest).
  const order = (p: Placed) => (p.fish.place === 'bottom' ? 0 : p.fish.place === 'glass' ? 3 + (4 - p.fish.slot) : p.fish.place === 'surface' ? 2 : 1);
  const sorted = [...placed].sort((a, b) => order(a) - order(b) || a.fish.size - b.fish.size);
  if (input.you) paintAnemone(g, input, tr, box, i);
  for (const p of sorted) if (p.fish.activity === 'ink' && !feed) paintInk(g, tr, p, t);
  // Fish leaving (the session ended): fading out where they were.
  if (m?.kind === 'move') {
    for (const gone of m.gone) {
      paintSideFish(g, { x: X(gone.x - 60 * m.t), y: Y(gone.y), size: gone.size * s, look: gone.look, rank: 'normal', dir: -1, tail: Math.sin(i), mouth: 0, alpha: Math.max(0, 1 - m.t * 1.4) });
    }
  }
  for (const p of sorted) {
    const f = p.fish;
    g.save();
    g.globalAlpha = p.alpha;
    if (f.place === 'glass' && !feed) {
      const grow = (f.slot === 0 ? 1.12 : 0.92) * (1 + 0.06 * p.lean);
      paintFrontFish(g, { x: X(p.x), y: Y(p.y - 10 * p.lean), size: f.size * grow * s * FRONT, look: f.look, rank: f.rank, mouth: p.mouth, flap: p.tail });
      // A tap on the glass: a few short lines by the mouth while it leans in.
      if (p.lean > 0.6) {
        g.strokeStyle = 'rgba(235,248,255,0.6)';
        g.lineWidth = Math.max(1, 2 * s);
        for (const a of [-0.9, -0.3, 0.3, 0.9]) {
          const r0 = f.size * 0.42 * s, r1 = r0 + 14 * s;
          const cx = X(p.x), cy = Y(p.y + f.size * 0.3);
          g.beginPath();
          g.moveTo(cx + Math.sin(a) * r0, cy + Math.cos(a) * r0 * 0.4);
          g.lineTo(cx + Math.sin(a) * r1, cy + Math.cos(a) * r1 * 0.4);
          g.stroke();
        }
      }
    } else {
      paintSideFish(g, { x: X(p.x), y: Y(p.y), size: f.size * s, look: f.look, rank: f.rank, dir: p.dir, tail: p.tail, mouth: p.mouth, asleep: f.activity === 'sleep' && (!feed || p.y > SAND - 30), tilt: p.tilt });
    }
    // Fry, behind their fish.
    if (f.fry && f.place === 'water') {
      const back = p.dir >= 0 ? -1 : 1;
      for (let k = 0; k < f.fry; k++) {
        const wob = i >= 0 ? Math.sin(i * 1.2 + k * 2) * 6 : Math.sin(k * 2) * 4;
        paintFry(g, X(p.x + back * (f.size * 0.62 + k * 24)), Y(p.y + (k - (f.fry - 1) / 2) * 20 + wob), 26 * s, f.look.color, p.dir >= 0 ? 1 : -1, i >= 0 ? Math.sin(i * 2 + k) : 0);
      }
      if (f.fryMore) pill(g, input, `+${f.fryMore}`, X(p.x + back * (f.size * 0.62 + f.fry * 24 + 10)), Y(p.y + 30), Math.max(9, Math.round(L * 0.8)), theme.colors.ink);
    }
    g.restore();
    // Bubbles as they breathe; z's for the sleepers; ripples over the ones at the surface.
    const seed = hashString(f.id);
    if (f.place === 'water' && f.activity !== 'ink') {
      const n = f.activity === 'swim' ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const rise = i >= 0 ? ((tl * (f.activity === 'swim' ? 2.5 : 1) + k / n + noise(seed + k)) % 1) : (k + 0.5) / (n + 1);
        const bx = p.x + (p.dir >= 0 ? 1 : -1) * f.size * 0.32 + 5 * Math.sin(rise * 9 + k), by = p.y - f.size * 0.12 - rise * 90;
        paintBubble(g, X(bx), Y(by), (2.5 + 2 * noise(seed + k)) * s, 1 - rise * 0.5);
      }
    } else if (f.activity === 'sleep' && !feed) {
      const rise = i >= 0 ? (tl * 0.8) % 1 : 0.4;
      g.fillStyle = rgba('#e8f4ff', 0.75 - rise * 0.4);
      g.font = `bold ${Math.round((12 + rise * 6) * s)}px ${theme.fonts.sansBold}`;
      g.fillText('z', X(p.x + 30 + rise * 10), Y(p.y - 26 - rise * 40));
      g.fillText('z', X(p.x + 44 + rise * 14), Y(p.y - 44 - rise * 40));
    } else if (f.place === 'surface') {
      g.strokeStyle = 'rgba(240,250,255,0.55)';
      g.lineWidth = Math.max(1, 1.5 * s);
      const r = 10 + (i >= 0 ? ((i % 6) / 6) * 16 : 8);
      g.beginPath();
      g.ellipse(X(p.x + (p.dir >= 0 ? 1 : -1) * f.size * 0.3), Y(SURFACE + 1), r * s, r * 0.25 * s, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // Night: the fish in the same dim light as the water.
  if (input.light === 'night') {
    g.fillStyle = 'rgba(6,14,40,0.2)';
    g.fillRect(box.x, box.y, box.w, box.h);
  }
  if (feed) paintFlakes(g, tr, school, t);
  // Labels: small ones in the water, big tags at the glass.
  if (!feed) {
    paintLabels(g, input, tr, box, placed);
    const slotW = geo.front.length > 1 ? Math.abs(geo.front[0]!.x - geo.front[1]!.x) : geo.glass.x1 - geo.glass.x0;
    for (const p of [...placed].filter((q) => q.fish.place === 'glass').sort((a, b) => b.fish.slot - a.fish.slot)) paintTag(g, input, tr, box, p, slotW);
    for (const place of ['water', 'glass', 'surface', 'bottom'] as const) {
      const n = school.overflow[place];
      if (n > 0) pill(g, input, input.t(WORDS.more).replace('{n}', String(n)), X(geo.overflowAt[place].x), Y(geo.overflowAt[place].y), L, place === 'glass' ? theme.colors.warn : theme.colors.ink);
    }
  } else if (i >= 0) {
    // "Yum!" over the first to eat.
    const firstUp = [...feedOrder(school)].sort((a, b) => a[1] - b[1])[0];
    const p = firstUp && placed.find((q) => q.fish.id === firstUp[0]);
    if (p && t > 0.25 && t < 0.45) pill(g, input, input.t(WORDS.yum), X(p.x), Math.max(Y(SURFACE + 24), Y(p.y - p.fish.size * 0.45) - L), Math.round(L * 1.3), theme.colors.ok);
  }
  if (feed && m) {
    if (m.t < 0.14) {
      const k = m.t < 0.1 ? 1 : (0.14 - m.t) / 0.04;
      g.save();
      g.globalAlpha = k;
      pill(g, input, input.t(WORDS.feeding), box.x + box.w / 2, box.y + Math.max(L * 2.5, box.h * 0.3), Math.round(L * 2.6), theme.colors.ok);
      g.restore();
    }
    const end = Math.max(0, (m.t - 0.82) / 0.18);
    if (end > 0 && input.summary) paintSummary(g, input, box, input.summary, Math.min(1, end * 3));
  }
  const chosen = input.view ? placed.find((p) => p.fish.id === input.view!.id) : undefined;
  if (chosen) paintDetail(g, input, tr, box, chosen);
  g.restore();
}
