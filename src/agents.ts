/**
 * Kinds of agent as kinds of fish. The `agents/sessions` source says which
 * CLI wrote each session in `provider`: `claude`, `gemini`, `codex`, `qwen`,
 * `kimi`… The known ones have a name, a species (the shape of the fish) and
 * colours; any other one its own id, a species and a colour made from it.
 * All of them are drawn by the code (see fish.ts): no picture of any real
 * fish, game or character.
 */
import { hashString } from './hash.ts';

/**
 * The shapes a fish can have:
 *   veil    a long body with flowing fins (a fighting-fish build)
 *   disc    tall and round, a high fin above and below (an angelfish build)
 *   oval    an oval with a stripe at the eye (a tang build)
 *   dart    slim and quick, a bright line along the side (a tetra build)
 *   puff    round, little fins, big eyes (a pufferfish build)
 *   spotted a stout body with spots (a grouper build)
 */
export type Species = 'veil' | 'disc' | 'oval' | 'dart' | 'puff' | 'spotted';
export const SPECIES: readonly Species[] = ['veil', 'disc', 'oval', 'dart', 'puff', 'spotted'];

export interface KnownAgent {
  id: string;
  name: string;
  species: Species;
  /** The body, and the fins and markings. */
  color: string;
  fin: string;
}

export const KNOWN_AGENTS: readonly KnownAgent[] = [
  { id: 'claude', name: 'Claude Code', species: 'veil', color: '#e2683f', fin: '#f2a06a' },
  { id: 'agy', name: 'Antigravity', species: 'dart', color: '#4c8df6', fin: '#9fd0ff' },
  { id: 'gemini', name: 'Gemini CLI', species: 'disc', color: '#9b7cf0', fin: '#dccbff' },
  { id: 'codex', name: 'Codex', species: 'oval', color: '#34b58a', fin: '#f4e27a' },
  { id: 'qwen', name: 'Qwen Code', species: 'puff', color: '#7b6cf6', fin: '#c9c2ff' },
  { id: 'kimi', name: 'Kimi', species: 'dart', color: '#3fb0d9', fin: '#ff8fa3' },
  { id: 'opencode', name: 'OpenCode', species: 'spotted', color: '#e0b341', fin: '#7a4a1c' },
  { id: 'iflow', name: 'iFlow', species: 'disc', color: '#e46aa5', fin: '#ffd1e6' },
  { id: 'cursor', name: 'Cursor', species: 'oval', color: '#b9c0cc', fin: '#5d6675' },
  { id: 'copilot', name: 'Copilot', species: 'spotted', color: '#8d9bb0', fin: '#2e3a4c' },
  { id: 'aider', name: 'Aider', species: 'puff', color: '#62c26b', fin: '#e8f2a0' },
];

/** A provider id as the aquarium compares it: trimmed, lower case; none is `unknown`. */
export function typeOf(provider: string | undefined): string {
  const t = (provider ?? '').trim().toLowerCase();
  return t || 'unknown';
}

export interface Look {
  name: string;
  species: Species;
  color: string;
  fin: string;
}

/** The name, species and colours of a kind of agent. */
export function lookOf(provider: string | undefined): Look {
  const type = typeOf(provider);
  const k = KNOWN_AGENTS.find((a) => a.id === type);
  if (k) return { name: k.name, species: k.species, color: k.color, fin: k.fin };
  const h = hashString(type);
  const hue = h % 360;
  return { name: type, species: SPECIES[(h >>> 9) % SPECIES.length]!, color: `hsl(${hue}, 55%, 60%)`, fin: `hsl(${(hue + 40) % 360}, 70%, 80%)` };
}
