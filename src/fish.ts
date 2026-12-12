/**
 * Fish, fry, bubbles and the chest, drawn by the code: an illustrated style
 * of flat shapes with a soft gradient and a thin dark edge, so they read on
 * a small panel from across the room. No pictures.
 *
 * Side view (swimming, at the surface, asleep) and front view (pressed
 * against the glass, looking at you).
 */
import type { Graphics } from '@kiosko/sdk';
import type { Look, Species } from './agents.ts';
import { rgba, shade } from './color.ts';
import type { Rank } from './rank.ts';

interface Build {
  /** Body length and height, as parts of the fish's length. */
  bl: number;
  h: number;
  tail: 'fork' | 'fan' | 'veil' | 'round';
  tl: number;
  /** Fin above and below, as parts of the length. */
  dorsal: number;
  anal: number;
  eye: number;
}

const BUILD: Record<Species, Build> = {
  veil: { bl: 0.62, h: 0.34, tail: 'veil', tl: 0.38, dorsal: 0.16, anal: 0.16, eye: 0.15 },
  disc: { bl: 0.56, h: 0.52, tail: 'fan', tl: 0.26, dorsal: 0.34, anal: 0.3, eye: 0.13 },
  oval: { bl: 0.72, h: 0.46, tail: 'fork', tl: 0.24, dorsal: 0.08, anal: 0.06, eye: 0.12 },
  dart: { bl: 0.76, h: 0.26, tail: 'fork', tl: 0.22, dorsal: 0.08, anal: 0.06, eye: 0.17 },
  puff: { bl: 0.62, h: 0.52, tail: 'fan', tl: 0.2, dorsal: 0.05, anal: 0.04, eye: 0.2 },
  spotted: { bl: 0.72, h: 0.36, tail: 'round', tl: 0.24, dorsal: 0.1, anal: 0.07, eye: 0.13 },
};

const EDGE = 'rgba(8,18,32,0.5)';
const GOLD = '#ffd66b';

export interface SideFish {
  x: number;
  y: number;
  /** Length in pixels (nose to tail tip). */
  size: number;
  look: Look;
  rank: Rank;
  /** Facing right (1) or left (-1); in between while it turns (narrower). */
  dir: number;
  /** White bands (you, the fish of the anemone). */
  bands?: boolean;
  /** The tail's swing, -1 to 1. */
  tail: number;
  /** How open the mouth is, 0 to 1. */
  mouth: number;
  asleep?: boolean;
  /** Nose up (negative) or down, radians. */
  tilt?: number;
  alpha?: number;
}

function bodyPath(g: Graphics, b: Build, L: number): void {
  const bl = b.bl * L, h = b.h * L;
  const nx = bl / 2, tx = -bl / 2;
  const round = b.h > 0.45;
  g.beginPath();
  g.moveTo(nx, h * 0.04);
  g.bezierCurveTo(nx, -h * (round ? 0.6 : 0.5), tx + bl * 0.35, -h * 0.62, tx, -h * 0.13);
  g.lineTo(tx, h * 0.13);
  g.bezierCurveTo(tx + bl * 0.35, h * 0.6, nx, h * (round ? 0.62 : 0.5), nx, h * 0.04);
  g.closePath();
}

function tailPath(g: Graphics, b: Build, L: number, swing: number, finScale: number): void {
  const bl = b.bl * L, h = b.h * L;
  const tl = b.tl * L * finScale;
  g.save();
  g.translate(-bl / 2 + 1, 0);
  g.rotate(swing * 0.28);
  g.beginPath();
  const r = Math.max(1, h * 0.12);
  switch (b.tail) {
    case 'fork':
      g.moveTo(0, -r);
      g.quadraticCurveTo(-tl * 0.5, -tl * 0.25, -tl, -tl * 0.6);
      g.quadraticCurveTo(-tl * 0.7, -tl * 0.1, -tl * 0.62, 0);
      g.quadraticCurveTo(-tl * 0.7, tl * 0.1, -tl, tl * 0.6);
      g.quadraticCurveTo(-tl * 0.5, tl * 0.25, 0, r);
      break;
    case 'fan':
      g.moveTo(0, -r);
      g.quadraticCurveTo(-tl * 0.5, -tl * 0.7, -tl, -tl * 0.55);
      g.quadraticCurveTo(-tl * 0.8, 0, -tl, tl * 0.55);
      g.quadraticCurveTo(-tl * 0.5, tl * 0.7, 0, r);
      break;
    case 'round':
      g.moveTo(0, -r);
      g.bezierCurveTo(-tl * 0.4, -tl * 0.55, -tl * 1.05, -tl * 0.5, -tl, 0);
      g.bezierCurveTo(-tl * 1.05, tl * 0.5, -tl * 0.4, tl * 0.55, 0, r);
      break;
    case 'veil':
      g.moveTo(0, -r);
      g.bezierCurveTo(-tl * 0.3, -tl * 0.7, -tl * 0.95, -tl * 0.55, -tl * 1.05, -tl * 0.05);
      g.quadraticCurveTo(-tl * 0.9, tl * 0.2, -tl * 1.0, tl * 0.45);
      g.bezierCurveTo(-tl * 0.8, tl * 0.75, -tl * 0.3, tl * 0.7, 0, r);
      break;
  }
  g.closePath();
  g.restore();
}

function finPaint(g: Graphics, look: Look, rank: Rank, a: number): void {
  g.fillStyle = rgba(look.fin, 0.82 * a);
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = rank === 'senior' ? rgba(GOLD, 0.9 * a) : rgba('#08121f', 0.35 * a);
  g.stroke();
}

/** A fish seen from the side, at (x, y) the middle of its body. */
export function paintSideFish(g: Graphics, f: SideFish): void {
  const b = BUILD[f.look.species];
  const L = f.size;
  const a = f.alpha ?? 1;
  const fins = f.rank === 'senior' ? 1.4 : f.rank === 'junior' ? 0.8 : 1;
  const bl = b.bl * L, h = b.h * L;
  g.save();
  g.translate(f.x, f.y);
  if (f.tilt) g.rotate(f.tilt * Math.sign(f.dir || 1));
  g.scale(Math.sign(f.dir || 1) * Math.max(0.15, Math.min(1, Math.abs(f.dir))), 1);
  g.globalAlpha = a;
  // Behind the body: the tail, the fins above and below.
  tailPath(g, b, L, f.tail, fins);
  finPaint(g, f.look, f.rank, 1);
  const d = b.dorsal * L * fins, an = b.anal * L * fins;
  const sweep = b.tail === 'veil' ? 0.55 : b.h > 0.45 ? 0.45 : 0.25;
  g.beginPath();
  g.moveTo(bl * 0.18, -h * 0.42);
  g.quadraticCurveTo(-bl * 0.05, -h * 0.5 - d * 1.1, -bl * sweep, -h * 0.45 - d);
  g.quadraticCurveTo(-bl * 0.3, -h * 0.4, -bl * 0.4, -h * 0.25);
  g.closePath();
  finPaint(g, f.look, f.rank, 1);
  g.beginPath();
  g.moveTo(bl * 0.05, h * 0.42);
  g.quadraticCurveTo(-bl * 0.1, h * 0.5 + an * 1.1, -bl * sweep, h * 0.42 + an);
  g.quadraticCurveTo(-bl * 0.32, h * 0.36, -bl * 0.42, h * 0.2);
  g.closePath();
  finPaint(g, f.look, f.rank, 1);
  // The body.
  const grad = g.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, shade(f.look.color, -0.25));
  grad.addColorStop(0.45, f.look.color);
  grad.addColorStop(1, shade(f.look.color, 0.45));
  bodyPath(g, b, L);
  g.fillStyle = grad;
  g.fill();
  // Markings, inside the body.
  g.save();
  bodyPath(g, b, L);
  g.clip();
  marking(g, f.look, f.rank, b, L);
  if (f.bands) {
    for (const fx of [0.26, -0.02, -0.34]) {
      g.fillStyle = '#1b1410';
      g.fillRect(bl * fx - 3, -h, bl * 0.1 + 6, h * 2);
      g.fillStyle = '#fbfbf6';
      g.fillRect(bl * fx, -h, bl * 0.1, h * 2);
    }
  }
  g.restore();
  bodyPath(g, b, L);
  g.lineWidth = Math.max(1, L * 0.014);
  g.strokeStyle = EDGE;
  g.stroke();
  // Gill and side fin.
  g.beginPath();
  g.arc(bl * 0.22, 0, h * 0.32, Math.PI * 0.62, Math.PI * 1.38);
  g.lineWidth = Math.max(1, L * 0.01);
  g.strokeStyle = rgba('#08121f', 0.3);
  g.stroke();
  g.save();
  g.translate(bl * 0.12, h * 0.12);
  g.rotate(0.5 + f.tail * 0.25);
  g.beginPath();
  g.ellipse(-h * 0.16, 0, h * 0.2 * fins, h * 0.09, 0, 0, Math.PI * 2);
  finPaint(g, f.look, f.rank, 1);
  g.restore();
  // The eye.
  const er = Math.max(1.6, L * b.eye * 0.2);
  const ex = bl * 0.32, ey = -h * 0.1;
  if (f.asleep) {
    g.beginPath();
    g.arc(ex, ey, er, 0.15 * Math.PI, 0.85 * Math.PI);
    g.lineWidth = Math.max(1, er * 0.35);
    g.strokeStyle = '#13202e';
    g.stroke();
  } else {
    g.beginPath();
    g.arc(ex, ey, er, 0, Math.PI * 2);
    g.fillStyle = '#f7fbff';
    g.fill();
    g.beginPath();
    g.arc(ex + er * 0.2, ey, er * 0.58, 0, Math.PI * 2);
    g.fillStyle = '#0e1622';
    g.fill();
    g.beginPath();
    g.arc(ex + er * 0.38, ey - er * 0.25, er * 0.2, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
  }
  // The mouth.
  if (f.mouth > 0.05) {
    g.beginPath();
    g.ellipse(bl / 2 - 1, h * 0.06, Math.max(1, h * 0.06), Math.max(1, h * 0.1 * f.mouth), 0, 0, Math.PI * 2);
    g.fillStyle = '#3a1820';
    g.fill();
  } else {
    g.beginPath();
    g.moveTo(bl / 2 - h * 0.12, h * 0.1);
    g.quadraticCurveTo(bl / 2 - h * 0.05, h * 0.14, bl / 2, h * 0.06);
    g.lineWidth = Math.max(1, L * 0.01);
    g.strokeStyle = rgba('#08121f', 0.55);
    g.stroke();
  }
  g.restore();
}

function dot(g: Graphics, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function marking(g: Graphics, look: Look, rank: Rank, b: Build, L: number): void {
  const bl = b.bl * L, h = b.h * L;
  switch (look.species) {
    case 'oval':
      g.fillStyle = rgba('#0d1b2a', 0.55);
      g.fillRect(bl * 0.14, -h, bl * 0.1, h * 2);
      g.fillStyle = rgba(look.fin, 0.9);
      g.fillRect(-bl / 2, -h, bl * 0.12, h * 2);
      break;
    case 'dart':
      g.fillStyle = rgba(look.fin, 0.95);
      g.fillRect(-bl / 2, -h * 0.12, bl * 0.85, h * 0.2);
      g.fillStyle = rgba('#ffffff', 0.35);
      g.fillRect(-bl / 2, h * 0.08, bl, h * 0.06);
      break;
    case 'disc':
      g.fillStyle = rgba('#0d1b2a', 0.28);
      for (const fx of [0.18, -0.06, -0.3]) g.fillRect(bl * fx, -h, bl * 0.06, h * 2);
      break;
    case 'spotted':
    case 'puff': {
      g.fillStyle = look.species === 'puff' ? rgba('#0d1b2a', 0.35) : rgba(look.fin, 0.85);
      const r = Math.max(1, L * 0.018);
      for (let k = 0; k < 9; k++) dot(g, -bl * 0.38 + ((k * 37) % 9) * bl * 0.07, -h * 0.3 + ((k * 23) % 5) * h * 0.11, r);
      break;
    }
    case 'veil':
      g.fillStyle = rgba(look.fin, 0.35);
      g.fillRect(-bl / 2, -h * 0.05, bl, h * 0.1);
      break;
  }
  if (rank === 'senior') {
    // Bright scales on the big models.
    g.strokeStyle = rgba('#ffffff', 0.28);
    g.lineWidth = 1;
    const s = Math.max(3, L * 0.045);
    for (let y = -h / 2; y < h / 2; y += s) {
      for (let x = -bl * 0.3 + ((y / s) % 2 ? s / 2 : 0); x < bl * 0.2; x += s) {
        g.beginPath();
        g.arc(x, y, s * 0.5, -Math.PI / 2, Math.PI / 2);
        g.stroke();
      }
    }
  }
}

export interface FrontFish {
  x: number;
  y: number;
  size: number;
  look: Look;
  rank: Rank;
  /** How open the mouth is (0 to 1), and the side fins' beat (-1 to 1). */
  mouth: number;
  flap: number;
}

/** A fish seen from the front, pressed against the glass, looking at you. */
export function paintFrontFish(g: Graphics, f: FrontFish): void {
  const b = BUILD[f.look.species];
  const L = f.size;
  const rw = L * Math.max(0.2, Math.min(0.32, b.h * 0.62));
  const rh = L * Math.max(0.2, b.h * 0.56);
  const fins = f.rank === 'senior' ? 1.4 : f.rank === 'junior' ? 0.8 : 1;
  g.save();
  g.translate(f.x, f.y);
  // The fin on top and the tail behind, peeking out.
  g.beginPath();
  g.moveTo(-rw * 0.25, -rh * 0.8);
  g.quadraticCurveTo(0, -rh - L * (0.08 + b.dorsal * 0.8) * fins, rw * 0.25, -rh * 0.8);
  g.closePath();
  finPaint(g, f.look, f.rank, 1);
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * rw * 0.5, rh * 0.55);
    g.quadraticCurveTo(side * rw * 0.9, rh * (1.05 + b.anal), side * rw * 0.2, rh * 0.95);
    g.closePath();
    finPaint(g, f.look, f.rank, 1);
  }
  // Side fins, beating.
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * rw * 0.92, rh * 0.15);
    g.rotate(side * (0.5 + f.flap * 0.3));
    g.beginPath();
    g.ellipse(side * rw * 0.25 * fins, 0, rw * 0.32 * fins, rh * 0.16, 0, 0, Math.PI * 2);
    finPaint(g, f.look, f.rank, 1);
    g.restore();
  }
  // The body, lit from above.
  const grad = g.createRadialGradient(-rw * 0.25, -rh * 0.4, rw * 0.1, 0, 0, Math.max(rw, rh) * 1.1);
  grad.addColorStop(0, shade(f.look.color, 0.4));
  grad.addColorStop(0.55, f.look.color);
  grad.addColorStop(1, shade(f.look.color, -0.35));
  g.beginPath();
  g.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
  g.fillStyle = grad;
  g.fill();
  g.save();
  g.beginPath();
  g.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
  g.clip();
  switch (f.look.species) {
    case 'oval':
      g.fillStyle = rgba('#0d1b2a', 0.5);
      g.fillRect(-rw, -rh * 0.05, rw * 0.28, rh * 2);
      g.fillRect(rw * 0.72, -rh * 0.05, rw * 0.28, rh * 2);
      break;
    case 'dart':
      g.fillStyle = rgba(f.look.fin, 0.9);
      g.fillRect(-rw, -rh * 0.02, rw * 2, rh * 0.16);
      break;
    case 'disc':
      g.fillStyle = rgba('#0d1b2a', 0.25);
      g.fillRect(-rw * 0.1, -rh, rw * 0.2, rh * 2);
      break;
    case 'spotted':
    case 'puff':
      g.fillStyle = f.look.species === 'puff' ? rgba('#0d1b2a', 0.3) : rgba(f.look.fin, 0.85);
      for (let k = 0; k < 8; k++) dot(g, -rw * 0.7 + ((k * 37) % 8) * rw * 0.2, rh * 0.15 + ((k * 23) % 4) * rh * 0.17, Math.max(1, L * 0.02));
      break;
    case 'veil':
      g.fillStyle = rgba(f.look.fin, 0.3);
      g.fillRect(-rw, rh * 0.35, rw * 2, rh);
      break;
  }
  g.restore();
  g.beginPath();
  g.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
  g.lineWidth = Math.max(1, L * 0.016);
  g.strokeStyle = EDGE;
  g.stroke();
  // Two big eyes, looking at you.
  const er = rw * 0.3;
  for (const side of [-1, 1]) {
    const ex = side * rw * 0.42, ey = -rh * 0.18;
    g.beginPath();
    g.arc(ex, ey, er, 0, Math.PI * 2);
    g.fillStyle = '#f7fbff';
    g.fill();
    g.lineWidth = Math.max(1, L * 0.008);
    g.strokeStyle = EDGE;
    g.stroke();
    g.beginPath();
    g.arc(ex - side * er * 0.12, ey + er * 0.1, er * 0.56, 0, Math.PI * 2);
    g.fillStyle = '#0e1622';
    g.fill();
    g.beginPath();
    g.arc(ex - side * er * 0.12 - er * 0.18, ey - er * 0.12, er * 0.2, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
  }
  // Cheeks and the mouth: an "o" against the glass.
  g.fillStyle = rgba('#ff7a8a', 0.28);
  for (const side of [-1, 1]) dot(g, side * rw * 0.6, rh * 0.25, rw * 0.14);
  const m = 0.35 + 0.65 * f.mouth;
  g.beginPath();
  g.ellipse(0, rh * 0.42, rw * 0.16, rh * 0.1 * m + 1, 0, 0, Math.PI * 2);
  g.fillStyle = '#3a1820';
  g.fill();
  g.lineWidth = Math.max(1, L * 0.012);
  g.strokeStyle = shade(f.look.color, -0.4);
  g.stroke();
  g.restore();
}

/** A fry: a tiny fish following its parent. */
export function paintFry(g: Graphics, x: number, y: number, size: number, color: string, dir: 1 | -1, swing: number): void {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.fillStyle = shade(color, 0.3);
  g.beginPath();
  g.moveTo(-size * 0.3, 0);
  g.lineTo(-size * 0.55, -size * 0.2 + swing * size * 0.08);
  g.lineTo(-size * 0.55, size * 0.2 + swing * size * 0.08);
  g.closePath();
  g.fill();
  g.beginPath();
  g.ellipse(0, 0, size * 0.36, size * 0.15, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = EDGE;
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = '#0e1622';
  dot(g, size * 0.2, -size * 0.03, Math.max(0.8, size * 0.05));
  g.restore();
}

/** A bubble. */
export function paintBubble(g: Graphics, x: number, y: number, r: number, a = 1): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = rgba('#dff6ff', 0.14 * a);
  g.fill();
  g.lineWidth = Math.max(1, r * 0.18);
  g.strokeStyle = rgba('#e9fbff', 0.7 * a);
  g.stroke();
  g.fillStyle = rgba('#ffffff', 0.85 * a);
  dot(g, x - r * 0.35, y - r * 0.35, Math.max(0.6, r * 0.22));
}

/** The treasure chest on the sand: closed, or open (0 to 1) with a pearl shining (no flashes). */
export function paintChest(g: Graphics, x: number, y: number, s: number, open: number, pearls: number): void {
  const w = 96 * s, h = 52 * s;
  g.save();
  g.translate(x, y);
  // The box.
  const wood = g.createLinearGradient(0, -h, 0, 0);
  wood.addColorStop(0, '#8a5a2b');
  wood.addColorStop(1, '#5a3618');
  // The lid: open (its inside seen, raised behind the box) or closed on it.
  const lidH = 26 * s;
  if (open > 0) {
    const up = lidH * 1.5 * Math.min(1, open);
    g.beginPath();
    g.moveTo(-w / 2, -h);
    g.lineTo(-w * 0.44, -h - up);
    g.lineTo(w * 0.44, -h - up);
    g.lineTo(w / 2, -h);
    g.closePath();
    g.fillStyle = '#4a2c12';
    g.fill();
    g.strokeStyle = EDGE;
    g.stroke();
    g.fillStyle = '#c9a24a';
    g.fillRect(-w * 0.45, -h - up, w * 0.9, 4 * s);
  }
  if (open > 0) {
    // Inside: gold coins and the pearls.
    g.fillStyle = '#2a170a';
    g.fillRect(-w / 2 + 4 * s, -h - 6 * s, w - 8 * s, 10 * s);
    g.fillStyle = '#e6b84a';
    for (let k = 0; k < 7; k++) dot(g, -w / 2 + 12 * s + k * 12 * s, -h - 2 * s + (k % 2) * 2 * s, 6 * s);
    const n = Math.max(1, Math.min(3, pearls));
    for (let k = 0; k < n; k++) {
      const px = (k - (n - 1) / 2) * 20 * s, py = -h - 8 * s;
      const glow = g.createRadialGradient(px, py, 0, px, py, 22 * s);
      glow.addColorStop(0, rgba('#fffbe8', 0.55 * open));
      glow.addColorStop(1, rgba('#fffbe8', 0));
      g.fillStyle = glow;
      dot(g, px, py, 22 * s);
      const pg = g.createRadialGradient(px - 3 * s, py - 3 * s, 1, px, py, 9 * s);
      pg.addColorStop(0, '#ffffff');
      pg.addColorStop(1, '#d9d3e8');
      g.fillStyle = pg;
      dot(g, px, py, 8 * s);
    }
  }
  g.fillStyle = wood;
  g.fillRect(-w / 2, -h, w, h);
  g.fillStyle = '#c9a24a';
  for (const fx of [-0.36, 0.3]) g.fillRect(w * fx, -h, 8 * s, h);
  g.fillRect(-w / 2, -h * 0.55, w, 5 * s);
  g.strokeStyle = EDGE;
  g.lineWidth = Math.max(1, 2 * s);
  g.strokeRect(-w / 2, -h, w, h);
  if (open <= 0) {
    g.beginPath();
    g.moveTo(-w / 2, -h);
    g.lineTo(-w / 2, -h - lidH * 0.5);
    g.quadraticCurveTo(0, -h - lidH * 1.4, w / 2, -h - lidH * 0.5);
    g.lineTo(w / 2, -h);
    g.closePath();
    g.fillStyle = '#7a4c22';
    g.fill();
    g.strokeStyle = EDGE;
    g.stroke();
    g.fillStyle = '#c9a24a';
    g.fillRect(-4 * s, -h - lidH * 0.9, 8 * s, lidH * 0.9);
  }
  g.restore();
}
