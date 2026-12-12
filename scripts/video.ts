/**
 * The demo video: a minute in the aquarium with made-up sessions (made-up
 * projects, no real folders), through every state: fish arrive and swim,
 * one thinks in slow turns, fry follow a busy one, one comes to the glass
 * for a permission and another with a question (their tags count the
 * minutes), you answer and they swim back, one finishes and rises to the
 * surface, a pull request opens the chest, an API error clouds the water,
 * one falls asleep on the bottom, feeding time, and dusk into night with
 * you on the phone. Writes raw RGBA frames to stdout for ffmpeg (see
 * scripts/video.sh); the clock runs sixty times faster, so the waits on
 * the tags count up.
 *
 *   node scripts/video.ts [width] [height] [fps] [from s] [to s] | ffmpeg -f rawvideo …
 */
import { schoolFor } from '../src/index.ts';
import { session } from '../src/demo.ts';
import type { School } from '../src/school.ts';
import type { Gone, Motion } from '../src/scene.ts';
import type { SessionView } from '../src/types.ts';
import { DEFAULTS, paint, prepare } from './paint.ts';

const W = Number(process.argv[2] ?? 1920);
const H = Number(process.argv[3] ?? 462);
const FPS = Number(process.argv[4] ?? 12);
const FROM = Number(process.argv[5] ?? 0);
const TO = Number(process.argv[6] ?? 60);
const START = Date.parse('2026-12-09T13:05:00');
/** Seconds of the clock for each second of video. */
const SPEED = 60;
const FEED = [41, 53] as const;
const PR = { url: 'https://example.com/acme/pearl-docs/pull/17', number: 17, repo: 'acme/pearl-docs' };

/** The sessions at second `T` of the video. */
function sessionsAt(T: number): SessionView[] {
  const now = START + T * SPEED * 1000;
  // A session that started at video second `at`, in state `state` since video second `since`.
  const s = (id: string, provider: string, project: string, at: number, state: SessionView['state'], since: number, extra: Partial<SessionView> = {}): SessionView => ({
    ...session(now, `demo-${id}`, provider, project, state, 0, extra),
    started: START + at * SPEED * 1000,
    since: START + since * SPEED * 1000,
    updated: now - 5_000,
  });
  const out: SessionView[] = [];
  if (T >= 2) {
    const ask = T >= 12 && T < 21;
    out.push(s('tide', 'claude', 'tide-app', 2, ask ? 'permission' : T < 4 ? 'idle' : 'active', ask ? 12 : T >= 21 ? 21 : 4, { model: 'claude-opus-5-5', detail: ask ? 'Bash: npm publish' : 'Edit: src/tide.ts', event: ask ? 'PermissionRequest' : 'PreToolUse', tokens: 300_000 + T * 60_000, cost: T * 0.15 }));
  }
  if (T >= 3) out.push(s('kelp', 'claude', 'kelp-api', 3, T < 5 ? 'idle' : 'active', 5, { model: 'claude-sonnet-5-5', detail: 'Edit: src/kelp.ts', ...(T >= 8 && T < 40 ? { subagents: T < 14 ? 1 : 3 } : {}), tokens: 200_000 + T * 40_000 }));
  if (T >= 4) {
    const q = T >= 16 && T < 23;
    out.push(s('shell', 'codex', 'shells', 4, q ? 'waiting' : T < 6 ? 'idle' : 'active', q ? 16 : 6, { model: 'gpt-5-codex', detail: q ? 'Which test runner?' : 'shell: npm test', event: T >= 6 && T < 11 ? 'UserPromptSubmit' : 'PreToolUse', tokens: 100_000 + T * 20_000 }));
  }
  if (T >= 6) out.push(s('reef', 'gemini', 'reef-site', 6, T >= 25 ? 'ready' : 'active', T >= 25 ? 25 : 6, { model: 'gemini-3-pro', detail: T >= 25 ? 'Done' : 'Edit: index.html', event: T >= 25 ? 'Stop' : 'PreToolUse' }));
  if (T >= 9 && T < 56) out.push(s('pearl', 'opencode', 'pearl-docs', 9, T >= 28 ? 'ready' : 'active', T >= 28 ? 28 : 9, { detail: 'Done', event: T >= 28 ? 'Stop' : 'PreToolUse', ...(T >= 28 ? { pr: PR } : {}) }));
  if (T >= 30) {
    const err = T >= 31 && T < 37;
    out.push(s('wave', 'kimi', 'wave-chat', 30, err ? 'waiting' : 'active', err ? 31 : 37, { model: 'kimi-k2', ...(err ? { apiError: 'overloaded', event: 'Stop', detail: 'API Error: overloaded' } : {}) }));
  }
  if (T >= 33) out.push(s('sand', 'qwen', 'sandbox', 33, 'active', 33, { model: 'qwen2.5-coder:7b', ...(T >= 37 ? { failStreak: 3 } : {}) }));
  return out;
}

const callAt = (T: number) => T >= 55;
const sourcesAt = (T: number) => ({ 'agents/sessions': { sessions: sessionsAt(T), zombieMs: 15 * 60_000 }, 'weather/current': { code: T < 30 ? 2 : 61 }, ...(callAt(T) ? { 'calls/active': { active: true } } : {}) });
const optionsAt = (T: number) => ({ ...DEFAULTS, light: T >= 57 ? 'night' : T >= 53 ? 'dusk' : 'day' });
const nowAt = (T: number) => START + T * SPEED * 1000;

const spots = (b: School) => new Map(b.fish.map((f) => [f.id, f]));

prepare();
let move: { at: number; from: Record<string, { x: number; y: number; place: School['fish'][number]['place'] }>; gone: Gone[] } | null = null;
let chestAt = -1;
let prev: School | null = null;
const total = Math.round((TO - FROM) * FPS);
for (let f = 0; f < total; f++) {
  const T = FROM + f / FPS;
  const sources = sourcesAt(T);
  const options = optionsAt(T);
  const now = nowAt(T);
  const b = schoolFor(sources, options as never, now, Math.round((462 * W) / H));
  if (prev) {
    const was = spots(prev);
    const is = spots(b);
    const moved = [...is].some(([id, p]) => !was.has(id) || Math.hypot(was.get(id)!.x - p.x, was.get(id)!.y - p.y) > 1) || [...was.keys()].some((id) => !is.has(id));
    if (moved) move = { at: T, from: Object.fromEntries([...was].map(([id, p]) => [id, { x: p.x, y: p.y, place: p.place }])), gone: [...was].filter(([id]) => !is.has(id)).map(([id, p]) => ({ id, x: p.x, y: p.y, look: p.look, size: p.size })) };
    if (b.pearls > prev.pearls) chestAt = T;
  }
  prev = b;
  const i = Math.floor(T * 6);
  let motion: Motion;
  if (T >= FEED[0] && T < FEED[1]) motion = { kind: 'feed', t: Math.min(0.999, (T - FEED[0]) / (FEED[1] - FEED[0])), i, fps: 6 };
  else if (chestAt >= 0 && T - chestAt < 3) motion = { kind: 'chest', t: Math.max(0.01, (T - chestAt) / 3), i, loop: T };
  else if (move && T - move.at < 1.6) motion = { kind: 'move', t: Math.max(0.01, (T - move.at) / 1.6), i, from: move.from, gone: move.gone, loop: T };
  else motion = { kind: 'swim', t: 0.5, i, loop: T };
  const c = paint({ width: W, height: H, now, sources, options, locale: process.env.LOCALE ?? 'es', motion, summary: { served: 9, withPr: 3, waitedMs: 31 * 60_000 } });
  const data = c.data();
  if (!process.stdout.write(data)) await new Promise((r) => process.stdout.once('drain', r));
}
