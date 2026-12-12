/** Colours as the code mixes them: `#rrggbb`, `#rgb` or `hsl(h, s%, l%)`. */

export type RGB = [number, number, number];

export function rgbOf(color: string): RGB {
  const c = color.trim();
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) {
    const n = parseInt(m[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return [...m[1]!].map((d) => parseInt(d + d, 16)) as RGB;
  const h = /^hsla?\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i.exec(c);
  if (h) {
    const hh = Number(h[1]) / 360, s = Number(h[2]) / 100, l = Number(h[3]) / 100;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t: number) => {
      t = (t + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [Math.round(f(hh + 1 / 3) * 255), Math.round(f(hh) * 255), Math.round(f(hh - 1 / 3) * 255)];
  }
  return [128, 128, 128];
}

export function rgba(color: string | RGB, a: number): string {
  const [r, g, b] = typeof color === 'string' ? rgbOf(color) : color;
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

/** Towards white (k > 0) or black (k < 0), k from -1 to 1. */
export function shade(color: string, k: number): string {
  const [r, g, b] = rgbOf(color);
  const t = k >= 0 ? 255 : 0;
  const a = Math.abs(k);
  return `rgb(${Math.round(r + (t - r) * a)},${Math.round(g + (t - g) * a)},${Math.round(b + (t - b) * a)})`;
}

/** Between two colours, k from 0 (a) to 1 (b). */
export function mix(a: string, b: string, k: number): string {
  const x = rgbOf(a), y = rgbOf(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i]! - v) * k)).join(',')})`;
}
