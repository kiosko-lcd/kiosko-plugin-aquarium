/**
 * The sample tank the gallery, the editor, the tests and the pictures in
 * docs/ show: made-up sessions of several kinds of agent (made-up projects,
 * no real folders), two at the glass, one in a cloud of ink, one finished
 * with a pull request, one asleep; fry, ranks, tokens and cost for some.
 */
import type { SessionView } from './types.ts';

const MIN = 60_000;

export function session(now: number, id: string, provider: string, project: string, state: SessionView['state'], sinceMin: number, extra: Partial<SessionView> = {}): SessionView {
  return {
    schemaVersion: 1,
    session_id: id,
    provider,
    state,
    detail: '',
    project,
    cwd: `/home/reef/src/${project}`,
    since: now - sinceMin * MIN,
    started: now - (sinceMin + 25) * MIN,
    updated: now - 15_000,
    event: 'PreToolUse',
    ...extra,
  };
}

/** Simplified Chinese reads mainland China, where Claude and Gemini are not offered: its sample uses agents offered there. */
const MAINLAND = /^zh-(hans|cn|sg)\b|^zh$/i;

export function demoSessions(now: number, locale = 'en'): SessionView[] {
  const cn = MAINLAND.test(locale);
  const a = (global: string, china: string) => (cn ? china : global);
  return [
    session(now, 'demo-tide-41c2', a('claude', 'qwen'), 'tide-app', 'permission', 7, { detail: 'Bash: npm publish', event: 'PermissionRequest', model: a('claude-opus-5-5', 'qwen3-coder-plus'), tokens: 2_400_000, cost: 6.1 }),
    session(now, 'demo-coral-7f3a', a('gemini', 'kimi'), 'coral-db', 'permission', 3, { detail: 'AskUserQuestion: Which index should it keep?', event: 'PermissionRequest', model: a('gemini-3-pro', 'kimi-k2') }),
    session(now, 'demo-kelp-1c9e', a('claude', 'kimi'), 'kelp-api', 'active', 18, { detail: 'Edit: src/kelp.ts', model: a('claude-sonnet-5-5', 'kimi-k2'), subagents: 2, tokens: 1_200_000, cost: 3.4 }),
    session(now, 'demo-shell-8c07', 'codex', 'shells', 'active', 11, { detail: 'shell: npm test', model: 'gpt-5-codex', tokens: 240_000, cost: 0.8 }),
    session(now, 'demo-reef-9d11', a('agy', 'opencode'), 'reef-site', 'active', 2, { detail: 'Rewrite the landing page', event: 'UserPromptSubmit' }),
    session(now, 'demo-sand-5e20', 'qwen', 'sandbox', 'active', 24, { detail: 'run_shell_command: ./gradlew test', updated: now - 9 * MIN, failStreak: 3, model: 'qwen2.5-coder:7b', tokens: 3_100_000, cost: 12 }),
    session(now, 'demo-wave-3b6f', a('claude', 'qwen'), 'wave-chat', 'waiting', 1, { detail: 'API Error: overloaded', event: 'Stop', apiError: 'overloaded', model: a('claude-haiku-5-5', 'qwen3-coder-flash') }),
    session(now, 'demo-pearl-0a44', 'opencode', 'pearl-docs', 'ready', 1, { detail: 'Done: the docs paginate', event: 'Stop', pr: { url: 'https://example.com/acme/pearl-docs/pull/17', number: 17, repo: 'acme/pearl-docs' }, tokens: 800_000, cost: 1.9 }),
    session(now, 'demo-current-2f11', a('claude', 'qwen'), 'currents', 'active', 6, { detail: 'Read: data/flows.csv', model: a('claude-haiku-5-5', 'qwen3-coder-flash'), subagents: 4, tokens: 60_000 }),
  ];
}

/** The tally of a sample day. */
export function demoTally(): { served: number; withPr: number; waitedMs: number } {
  return { served: 14, withPr: 5, waitedMs: 23 * MIN };
}

/** A sample weather reading (light rain). */
export const DEMO_WEATHER = { code: 61, temperature: 12 };
