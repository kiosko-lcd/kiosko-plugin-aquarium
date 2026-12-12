/**
 * The light in the tank by the real hour: dawn (warm, low), day (sunbeams
 * and caustics), dusk (golden, then violet) and night (the tank's own
 * bluish lamp); and, from the weather plugin if it is installed, a little
 * darker under clouds and rain, with drops on the surface while it rains.
 * Nothing is asked of the network here.
 */
export type Light = 'dawn' | 'day' | 'dusk' | 'night';

/** The light at this local hour (minutes after midnight). */
export function lightAt(minutes: number): Light {
  const h = minutes / 60;
  if (h >= 6.5 && h < 8.5) return 'dawn';
  if (h >= 8.5 && h < 18.5) return 'day';
  if (h >= 18.5 && h < 21) return 'dusk';
  return 'night';
}

export function lightOf(now: number): Light {
  const d = new Date(now);
  return lightAt(d.getHours() * 60 + d.getMinutes());
}

export interface Weather {
  /** How much darker the water is (0 to 0.3). */
  dim: number;
  /** Drops on the surface (0 to 1). */
  rain: number;
}

export const CLEAR: Weather = { dim: 0, rain: 0 };

/** What a WMO weather code does to the tank. */
export function weatherOfCode(code: number): Weather {
  if (code <= 1) return CLEAR;
  if (code === 2) return { dim: 0.05, rain: 0 };
  if (code === 3 || code === 45 || code === 48) return { dim: 0.12, rain: 0 };
  if (code >= 51 && code <= 57) return { dim: 0.16, rain: 0.3 };
  if (code === 61 || code === 80) return { dim: 0.18, rain: 0.5 };
  if (code === 63 || code === 66 || code === 81) return { dim: 0.22, rain: 0.7 };
  if (code === 65 || code === 67 || code === 82 || code >= 95) return { dim: 0.28, rain: 1 };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { dim: 0.14, rain: 0 };
  return { dim: 0.1, rain: 0 };
}

/** The weather plugin's reading, or none (not installed, nothing read yet). */
export function weatherOf(w: unknown): Weather {
  const code = (w as { code?: unknown } | null | undefined)?.code;
  return typeof code === 'number' && Number.isFinite(code) ? weatherOfCode(code) : CLEAR;
}
