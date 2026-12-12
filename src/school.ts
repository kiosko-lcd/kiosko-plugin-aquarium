/**
 * The school: which fish is where in the tank and doing what, in the
 * coordinates of the tank (462 high and `w` wide, from 560 to 1920: the
 * shape of the tile; the scene scales it).
 *
 * What a session does is what its fish does:
 *
 *   swim       working with a tool running: swims with energy about its spot
 *   think      working, no tool running (a prompt just in): slow turns
 *   permission blocked on a permission: pressed against the glass, facing
 *              you, a big tag with its project and how long it has waited
 *   question   waiting for your answer or input: the same, asking
 *   ready      finished its turn: up at the surface, waiting for food
 *              (the next task)
 *   fresh      just started, nothing asked yet: hovers at its spot
 *   ink        its last answer was an API error: a cloud of ink around it
 *   sleep      silent for half the source's zombie time, or three failed
 *              commands in a row: asleep on the bottom, by the cave
 *
 * The glass is on the right: the one waiting longest is the nearest, the
 * biggest and the furthest right; the others queue to its left. Every fish
 * keeps its spot in the water while there is room, so one going to the
 * glass or the surface leaves a gap and the others don't move; what
 * doesn't fit is a "+N".
 */
import { lookOf, typeOf, type Look } from './agents.ts';
import { hashString } from './hash.ts';
import { rankOf, type Rank } from './rank.ts';
import { subagentsOf, type SessionView } from './types.ts';

export const H = 462;
export const MIN_W = 560;
export const MAX_W = 1920;
/** The water's surface, and the top of the sand. */
export const SURFACE = 44;
export const SAND = 408;

export type Activity = 'swim' | 'think' | 'permission' | 'question' | 'ready' | 'fresh' | 'ink' | 'sleep';
export type Place = 'water' | 'glass' | 'surface' | 'bottom';

export const PLACE_OF: Record<Activity, Place> = {
  swim: 'water',
  think: 'water',
  fresh: 'water',
  ink: 'water',
  permission: 'glass',
  question: 'glass',
  ready: 'surface',
  sleep: 'bottom',
};

/** Events in which a tool is running: anything else while working is thinking. */
const TOOL_EVENTS = new Set(['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'BeforeTool', 'AfterTool']);
/** A permission prompt that is really a question for you. */
const QUESTION = /^(AskUserQuestion|ask_user|ask_followup_question|question)\b|elicitation/i;
/** Three failed commands in a row: to the bottom, whatever the clock says. */
export const STUCK_STREAK = 3;

/** What a session is doing, as the tank shows it. */
export function activityOf(s: Pick<SessionView, 'state' | 'detail' | 'event' | 'updated' | 'failStreak' | 'apiError'>, now: number, zombieMs: number): Activity {
  if (s.state === 'permission') return QUESTION.test(s.detail ?? '') ? 'question' : 'permission';
  if (typeof s.apiError === 'string' && s.apiError) return 'ink';
  switch (s.state) {
    case 'waiting':
      return 'question';
    case 'ready':
      return 'ready';
    case 'idle':
      return 'fresh';
    default:
      if (now - (s.updated ?? now) > zombieMs / 2 || (s.failStreak ?? 0) >= STUCK_STREAK) return 'sleep';
      return TOOL_EVENTS.has(s.event ?? '') ? 'swim' : 'think';
  }
}

/** Claims on you: at the glass. */
export function claims(a: Activity): boolean {
  return PLACE_OF[a] === 'glass';
}

/** What needs you, the longest waiting first. */
export function glassQueue<S extends SessionView>(sessions: readonly S[], now: number, zombieMs: number): { session: S; activity: Activity }[] {
  return sessions
    .map((session) => ({ session, activity: activityOf(session, now, zombieMs) }))
    .filter((q) => claims(q.activity))
    .sort((a, b) => a.session.since - b.session.since || a.session.session_id.localeCompare(b.session.session_id));
}

export type SizeBy = 'tokens' | 'cost' | 'none';

/** How much bigger a fish is for what its session has used: 0.85 (little) to 1.2 (a lot), on a log scale. */
export function growthOf(s: Pick<SessionView, 'tokens' | 'cost'>, by: SizeBy): number {
  const lerp = (v: number, lo: number, hi: number) => 0.85 + 0.35 * Math.max(0, Math.min(1, Math.log10(v / lo) / Math.log10(hi / lo)));
  if (by === 'tokens' && typeof s.tokens === 'number' && s.tokens > 0) return lerp(s.tokens, 50_000, 5_000_000);
  if (by === 'cost' && typeof s.cost === 'number' && s.cost > 0) return lerp(s.cost, 0.2, 20);
  return 1;
}

export const RANK_SCALE: Record<Rank, number> = { senior: 1.18, normal: 1, junior: 0.78 };

/** Length of a normal fish, in tank pixels. */
export const FISH = 124;
/** Most fry shown by a fish (then "+N"). */
export const MAX_FRY = 3;

export interface Fish {
  id: string;
  session: SessionView;
  activity: Activity;
  place: Place;
  /** Its spot (the middle of its body), and which of its place's spots that is. */
  x: number;
  y: number;
  slot: number;
  /** Its spot in the water, kept while it is elsewhere (the gap it leaves). */
  home: { x: number; y: number } | null;
  /** Facing right (1) or left (-1). */
  dir: 1 | -1;
  /** Body length, in tank pixels. */
  size: number;
  rank: Rank;
  type: string;
  look: Look;
  /** Subagents at work, shown as fry (up to MAX_FRY), and how many more. */
  fry: number;
  fryMore: number;
}

export interface School {
  w: number;
  fish: Fish[];
  overflow: Record<Place, number>;
  queue: { session: SessionView; activity: Activity }[];
  /** Sessions with a pull request: the chest is open. */
  pearls: number;
  geo: Geometry;
}

export interface SchoolOptions {
  now: number;
  zombieMs: number;
  /** The tank's width (the tile's shape at 462 high). */
  w: number;
  ranks: { senior: readonly string[]; junior: readonly string[] };
  sizeBy: SizeBy;
  fry: boolean;
}

/** Where things are in a tank of this width. */
export interface Geometry {
  w: number;
  /** Fish are smaller in a narrow tank. */
  fishScale: number;
  /** The swimming water (left to right), the glass (the right part). */
  water: { x0: number; x1: number; y0: number; y1: number };
  glass: { x0: number; x1: number };
  /** Spots: in the water, at the glass (the first is the nearest), at the surface, on the bottom. */
  cells: { x: number; y: number }[];
  front: { x: number; scale: number }[];
  top: number[];
  beds: number[];
  /** The cave, the chest and the anemone (you). */
  cave: { x: number; w: number };
  chest: { x: number };
  anemone: { x: number };
  overflowAt: Record<Place, { x: number; y: number }>;
}

export function tankWidth(boxW: number, boxH: number): number {
  return Math.max(MIN_W, Math.min(MAX_W, Math.round((H * boxW) / Math.max(1, boxH))));
}

export function geometryOf(w: number): Geometry {
  const wide = w >= 1200;
  const glassX0 = Math.round(wide ? w * 0.67 : w * 0.56);
  const glassX1 = w - 12;
  const caveW = Math.round(Math.min(300, w * 0.16));
  const x0 = Math.round(caveW + 30);
  const x1 = glassX0 - 40;
  const y0 = wide ? 185 : 175, y1 = 338;
  // The water: a staggered grid, two or three rows.
  const cols = Math.max(2, Math.floor((x1 - x0) / (wide ? 195 : 165)));
  const rows = wide ? 2 : 3;
  const cells: { x: number; y: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const stagger = r % 2 ? 0.5 : 0;
      const fx = Math.min(1, (c + 0.25 + stagger * 0.9) / cols);
      cells.push({ x: Math.round(x0 + (x1 - x0) * fx + 20), y: Math.round(y0 + ((y1 - y0) * r) / (rows - 1)) });
    }
  }
  // The glass: the nearest one on the right, bigger; the rest to its left, a little further back.
  const span = glassX1 - glassX0;
  const n = wide ? Math.max(1, Math.min(4, Math.floor(span / 205))) : span >= 300 ? 2 : 1;
  const slotW = span / n;
  const front = Array.from({ length: n }, (_, k) => ({ x: Math.round(glassX1 - slotW * (k + 0.55)), scale: k === 0 ? 1.12 : 0.92 }));
  // The surface: from past the cave to the glass.
  const top: number[] = [];
  for (let x = x0 + 60; x <= glassX0 - 80; x += 250) top.push(Math.round(x));
  const beds = [Math.round(caveW * 0.42), Math.round(caveW * 0.42 + 120), Math.round(caveW * 0.42 + 240)].filter((x) => x < x1 - 60);
  return {
    w,
    fishScale: wide ? 1 : 0.8,
    water: { x0, x1, y0, y1 },
    glass: { x0: glassX0, x1: glassX1 },
    cells,
    front,
    top,
    beds,
    cave: { x: 0, w: caveW },
    chest: { x: Math.round(x0 + (x1 - x0) * 0.62) },
    anemone: { x: Math.round(glassX0 - 6) },
    overflowAt: {
      water: { x: x1 - 10, y: y0 - 70 },
      glass: { x: front[n - 1]!.x, y: SAND + 26 },
      surface: { x: glassX0 - 50, y: SURFACE + 42 },
      bottom: { x: x0 + 40, y: SAND - 40 },
    },
  };
}

/**
 * Who goes where in the water: its own pick of the cells (by its id), or
 * the next free one. The earliest sessions choose first, so a fish keeps
 * its spot while the school changes around it.
 */
export function castCells(ids: readonly string[], cells: number): Map<string, number> {
  const out = new Map<string, number>();
  const taken = new Set<number>();
  for (const id of ids) {
    if (taken.size >= cells) break;
    let p = hashString(id) % cells;
    for (let k = 0; k < cells && taken.has(p); k++) p = (p + 1) % cells;
    taken.add(p);
    out.set(id, p);
  }
  return out;
}

/** The whole school for these sessions. */
export function layoutSchool(sessions: readonly SessionView[], o: SchoolOptions): School {
  const geo = geometryOf(o.w);
  const byArrival = [...sessions].sort((a, b) => (a.started ?? a.since) - (b.started ?? b.since) || a.session_id.localeCompare(b.session_id));
  const queue = glassQueue(byArrival, o.now, o.zombieMs);
  const inQueue = new Map(queue.map((q, i) => [q.session.session_id, i]));
  const acts = new Map(byArrival.map((s) => [s.session_id, activityOf(s, o.now, o.zombieMs)]));
  // Cells in the water: everyone keeps one while there is room; else the ones in the water first.
  const wants = byArrival.length <= geo.cells.length ? byArrival : byArrival.filter((s) => PLACE_OF[acts.get(s.session_id)!] === 'water');
  const cast = castCells(wants.map((s) => s.session_id), geo.cells.length);
  const fish: Fish[] = [];
  const overflow: Record<Place, number> = { water: 0, glass: 0, surface: 0, bottom: 0 };
  let up = 0, down = 0;
  for (const s of byArrival) {
    const id = s.session_id;
    const activity = acts.get(id)!;
    const place = PLACE_OF[activity];
    const cell = cast.get(id);
    const home = cell === undefined ? null : geo.cells[cell]!;
    let at: { x: number; y: number } | null = null;
    let slot = 0;
    const h = hashString(id);
    if (place === 'glass') {
      slot = inQueue.get(id)!;
      const f = geo.front[slot];
      at = f ? { x: f.x, y: 262 } : null;
    } else if (place === 'surface') {
      slot = up++;
      const x = geo.top[slot];
      at = x === undefined ? null : { x, y: SURFACE + 30 + (h % 3) * 4 };
    } else if (place === 'bottom') {
      slot = down++;
      const x = geo.beds[slot];
      at = x === undefined ? null : { x, y: SAND - 4 };
    } else if (home) {
      at = home;
      slot = cell!;
    }
    if (!at) {
      overflow[place]++;
      continue;
    }
    const rank = rankOf(s, o.ranks);
    const size = Math.round(FISH * geo.fishScale * RANK_SCALE[rank] * growthOf(s, o.sizeBy));
    const n = o.fry && (place === 'water') ? subagentsOf(s) : 0;
    fish.push({
      id,
      session: s,
      activity,
      place,
      x: at.x,
      y: at.y,
      slot,
      home,
      dir: place === 'bottom' ? 1 : h % 2 ? 1 : -1,
      size,
      rank,
      type: typeOf(s.provider),
      look: lookOf(s.provider),
      fry: Math.min(n, MAX_FRY),
      fryMore: Math.max(0, n - MAX_FRY),
    });
  }
  return { w: o.w, fish, overflow, queue, pearls: byArrival.filter((s) => s.pr).length, geo };
}
