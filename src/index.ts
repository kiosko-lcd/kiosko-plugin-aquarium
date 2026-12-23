/**
 * The aquarium: every AI agent session is a fish in a big, calm tank for
 * the office screen. Working fish swim about their spot and breathe
 * bubbles; what needs you comes to the glass, faces you with a big tag
 * (its project, what it wants, for how long; the longest waiting in front)
 * and taps on it; a finished one rises to the surface for food (the next
 * task). A pull request opens the chest on the sand, an API error clouds
 * the water with ink, a stopped session sleeps on the bottom by the cave,
 * subagents are fry. Size by tokens or cost, species by kind of agent,
 * the big models bigger and showier. Light by the real hour and, from the
 * weather plugin, darker water when it rains. All drawn by the code.
 */
import { join } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { definePlugin, defineInterlude, defineSource, defineWidget, matchFilter, t, type AnimationPlan, type Box, type Formatters, type Localized, type PluralForms, type Theme } from '@kiosko/sdk';
import * as kit from '@loksly/lcd-canvas-kit';
import { typeOf } from './agents.ts';
import { useCanvas } from './canvas.ts';
import { asTally, tallyNext, type Tally } from './day.ts';
import { DEMO_WEATHER, demoSessions, demoTally } from './demo.ts';
import { CLEAR, lightOf, weatherOf, type Light } from './light.ts';
import { DEFAULT_JUNIOR, DEFAULT_SENIOR, patternsOf } from './rank.ts';
import { hitRects, isSmall, paintScene, widthFor, type Gone, type LabelMode, type Motion, type SceneInput, type Summary } from './scene.ts';
import { layoutSchool, MAX_W, type Place, type School, type SizeBy } from './school.ts';
import { CALLS, filterProjects, SESSIONS, sessionsOf, WEATHER, zombieMsOf, type SessionView } from './types.ts';
import { VERSION } from './version.ts';

const MIN = 60_000;
const L = (en: string, es: string, de: string, hant: string, hans: string): Localized => ({ en, es, de, 'zh-Hant': hant, 'zh-Hans': hans });

// ---------- Options ----------

const tankOptions = t.object({
  labels: t.enum(['agent', 'state', 'none'] as const, {
    label: L('Labels', 'Etiquetas', 'Etiketten', '標籤', '标签'),
    help: L(
      'The project by each fish, and under it the agent or what it is doing. A fish at the glass always says what it wants and for how long.',
      'El proyecto junto a cada pez y, debajo, el agente o lo que está haciendo. Un pez en el cristal siempre dice qué quiere y desde hace cuánto.',
      'Das Projekt bei jedem Fisch und darunter der Agent oder was er gerade tut. Ein Fisch an der Scheibe sagt immer, was er will und seit wann.',
      '每條魚旁顯示專案，下方是代理或正在做的事。貼在玻璃上的魚一定會顯示要什麼、等了多久。',
      '每条鱼旁显示项目，下方是智能体或正在做的事。贴在玻璃上的鱼一定会显示要什么、等了多久。',
    ),
    labels: {
      agent: L('Project and agent', 'Proyecto y agente', 'Projekt und Agent', '專案與代理', '项目与智能体'),
      state: L('Project and what it is doing', 'Proyecto y qué hace', 'Projekt und was er tut', '專案與正在做的事', '项目与正在做的事'),
      none: L('None (privacy)', 'Ninguna (privacidad)', 'Keine (Privatsphäre)', '不顯示（隱私）', '不显示（隐私）'),
    },
  }),
  light: t.enum(['clock', 'day', 'dusk', 'night'] as const, {
    label: L('Light', 'Luz', 'Licht', '光線', '光线'),
    help: L(
      'By the clock: dawn, day with sunbeams, dusk, and the tank’s blue lamp at night. Or always the same.',
      'Según la hora: amanecer, día con haces de luz, atardecer y, de noche, la luz azulada de la pecera. O siempre la misma.',
      'Nach der Uhr: Morgengrauen, Tag mit Lichtstrahlen, Abenddämmerung und nachts die bläuliche Lampe des Aquariums. Oder immer gleich.',
      '依時間：黎明、有光束的白天、黃昏，夜裡是魚缸的藍光。或固定同一種。',
      '按时间：黎明、有光束的白天、黄昏，夜里是鱼缸的蓝光。或固定同一种。',
    ),
    labels: {
      clock: L('By the clock', 'Según la hora', 'Nach der Uhr', '依時間', '按时间'),
      day: L('Always day', 'Siempre de día', 'Immer Tag', '永遠是白天', '永远是白天'),
      dusk: L('Always dusk', 'Siempre atardecer', 'Immer Abenddämmerung', '永遠是黃昏', '永远是黄昏'),
      night: L('Always night', 'Siempre de noche', 'Immer Nacht', '永遠是夜晚', '永远是夜晚'),
    },
  }),
  sizeBy: t.enum(['tokens', 'cost', 'none'] as const, {
    label: L('Fish size', 'Tamaño de los peces', 'Fischgröße', '魚的大小', '鱼的大小'),
    help: L(
      'Fish grow (within limits) with the tokens or the cost of their session, when the agents say it. The big models are bigger anyway.',
      'Los peces crecen (con un límite) con los tokens o el coste de su sesión, cuando los agentes lo dicen. Los modelos grandes, más grandes de todos modos.',
      'Fische wachsen (begrenzt) mit den Tokens oder Kosten ihrer Sitzung, wenn die Agenten sie angeben. Große Modelle sind ohnehin größer.',
      '魚會隨工作階段的 token 或花費變大（有上限），前提是代理有提供。大模型本來就比較大。',
      '鱼会随会话的 token 或花费变大（有上限），前提是智能体有提供。大模型本来就比较大。',
    ),
    labels: {
      tokens: L('By tokens', 'Por tokens', 'Nach Tokens', '依 token', '按 token'),
      cost: L('By cost', 'Por coste', 'Nach Kosten', '依花費', '按花费'),
      none: L('All alike', 'Todos iguales', 'Alle gleich', '全部一樣', '全部一样'),
    },
  }),
  you: t.string({
    placeholder: 'You',
    maxLength: 24,
    label: L('Your name', 'Tu nombre', 'Dein Name', '你的名字', '你的名字'),
    help: L('You are the little banded fish of the anemone. Empty: "You".', 'Tú eres el pececillo de rayas de la anémona. Vacío: «Tú».', 'Du bist der kleine gestreifte Fisch der Anemone. Leer: „Du“.', '你是海葵裡那條有條紋的小魚。留空：「你」。', '你是海葵里那条有条纹的小鱼。留空：“你”。'),
  }),
  showYou: t.boolean({
    default: true,
    label: L('You in the anemone', 'Tú en la anémona', 'Du in der Anemone', '海葵裡的你', '海葵里的你'),
    help: L(
      'The anemone by the glass with you in it, on the phone while you are in a call (from the Calls plugin, if it is installed).',
      'La anémona junto al cristal contigo dentro, al teléfono mientras estás en una llamada (del plugin Llamadas, si está instalado).',
      'Die Anemone an der Scheibe mit dir darin, am Telefon, solange du in einem Anruf bist (vom Anrufe-Plugin, falls installiert).',
      '玻璃旁的海葵和裡面的你；你通話時會拿著電話（取自「通話」外掛，若已安裝）。',
      '玻璃旁的海葵和里面的你；你通话时会拿着电话（取自“通话”插件，若已安装）。',
    ),
  }),
  showFry: t.boolean({
    default: true,
    label: L('Subagents as fry', 'Subagentes como alevines', 'Subagenten als Jungfische', '子代理當小魚苗', '子智能体当小鱼苗'),
    help: L(
      'Tiny fish following a session while its subagents work (three at most, then "+N"). Only if the sessions say how many they have.',
      'Pececillos que siguen a una sesión mientras trabajan sus subagentes (tres como mucho, luego «+N»). Solo si las sesiones dicen cuántos tienen.',
      'Winzige Fische, die einer Sitzung folgen, solange ihre Subagenten arbeiten (höchstens drei, dann „+N“). Nur wenn die Sitzungen sagen, wie viele sie haben.',
      '工作階段的子代理工作時，會有小魚苗跟著（最多三條，其餘顯示「+N」）。僅限工作階段有提供數量時。',
      '会话的子智能体工作时，会有小鱼苗跟着（最多三条，其余显示“+N”）。仅限会话提供了数量时。',
    ),
  }),
  showWeather: t.boolean({
    default: true,
    label: L('Weather', 'El tiempo', 'Wetter', '天氣', '天气'),
    help: L(
      'Darker water under clouds and rain, and drops on the surface, from the Weather plugin (if it is installed).',
      'El agua más oscura con nubes y lluvia, y gotas en la superficie, del plugin Tiempo (si está instalado).',
      'Dunkleres Wasser bei Wolken und Regen und Tropfen auf der Oberfläche, vom Wetter-Plugin (falls installiert).',
      '陰天和下雨時水色較暗，水面有雨滴，取自「天氣」外掛（若已安裝）。',
      '阴天和下雨时水色较暗，水面有雨滴，取自“天气”插件（若已安装）。',
    ),
  }),
  projects: t.filter({
    label: L('Projects', 'Proyectos', 'Projekte', '專案', '项目'),
    help: L(
      'Which sessions swim in the tank. Empty: all. Project, repository or folder names or patterns, comma-separated: * matches anything, a leading ! leaves out (web-app, acme-*, !scratch).',
      'Qué sesiones nadan en la pecera. Vacío: todas. Nombres o patrones de proyecto, repositorio o carpeta, separados por comas: * vale por cualquier cosa y un ! delante excluye (web-app, acme-*, !pruebas).',
      'Welche Sitzungen im Aquarium schwimmen. Leer: alle. Namen oder Muster von Projekten, Repositorys oder Ordnern, durch Kommas getrennt: * passt auf alles, ein ! davor schließt aus (web-app, acme-*, !test).',
      '哪些工作階段在魚缸裡游。留空：全部。填入專案、儲存庫或資料夾的名稱或模式，以逗號分隔：* 代表任意字元，開頭加 ! 則排除（web-app, acme-*, !scratch）。',
      '哪些会话在鱼缸里游。留空：全部。填写项目、仓库或文件夹的名称或模式，用逗号分隔：* 匹配任意内容，开头加 ! 表示排除（web-app, acme-*, !scratch）。',
    ),
  }),
  agents: t.filter({
    label: L('Kinds of agent', 'Tipos de agente', 'Agentenarten', '代理類型', '智能体类型'),
    help: L(
      'Which kinds of agent swim in the tank, by the agents plugin’s id: claude, codex, gemini, agy, qwen, kimi, opencode… Empty: all; a leading ! leaves out (!gemini).',
      'Qué tipos de agente nadan en la pecera, por el identificador del plugin de agentes: claude, codex, gemini, agy, qwen, kimi, opencode… Vacío: todos; un ! delante excluye (!gemini).',
      'Welche Agentenarten im Aquarium schwimmen, nach der ID des Agenten-Plugins: claude, codex, gemini, agy, qwen, kimi, opencode… Leer: alle; ein ! davor schließt aus (!gemini).',
      '哪些代理類型在魚缸裡游，依代理外掛的 ID：claude、codex、gemini、agy、qwen、kimi、opencode……留空：全部；開頭加 ! 則排除（!gemini）。',
      '哪些智能体类型在鱼缸里游，按智能体插件的 ID：claude、codex、gemini、agy、qwen、kimi、opencode……留空：全部；开头加 ! 表示排除（!gemini）。',
    ),
  }),
  senior: t.string({
    default: DEFAULT_SENIOR,
    label: L('Big, showy fish: models', 'Peces grandes y vistosos: modelos', 'Große, prächtige Fische: Modelle', '大而華麗的魚：模型', '大而华丽的鱼：模型'),
    help: L(
      'Models whose fish are bigger, with long golden-edged fins and bright scales: words of the model’s name, or patterns with *. Comma-separated.',
      'Modelos cuyos peces son más grandes, con aletas largas de borde dorado y escamas brillantes: palabras del nombre del modelo, o patrones con *. Separados por comas.',
      'Modelle, deren Fische größer sind, mit langen goldgesäumten Flossen und glänzenden Schuppen: Wörter des Modellnamens oder Muster mit *. Durch Kommas getrennt.',
      '魚較大、有金邊長鰭與亮麗鱗片的模型：模型名稱中的字詞，或含 * 的模式，以逗號分隔。',
      '鱼较大、有金边长鳍与亮丽鳞片的模型：模型名称中的词，或含 * 的模式，用逗号分隔。',
    ),
  }),
  junior: t.string({
    default: DEFAULT_JUNIOR,
    label: L('Small fish: models', 'Peces pequeños: modelos', 'Kleine Fische: Modelle', '小魚：模型', '小鱼：模型'),
    help: L('Models whose fish are smaller, with short fins. The rest are normal fish.', 'Modelos cuyos peces son más pequeños, de aletas cortas. Los demás son peces normales.', 'Modelle, deren Fische kleiner sind, mit kurzen Flossen. Die übrigen sind normale Fische.', '魚較小、鰭較短的模型。其餘是一般的魚。', '鱼较小、鳍较短的模型。其余是普通的鱼。'),
  }),
});

type TankOptions = {
  labels: LabelMode;
  light: 'clock' | 'day' | 'dusk' | 'night';
  sizeBy: SizeBy;
  you: string;
  showYou: boolean;
  showFry: boolean;
  showWeather: boolean;
  projects: string[];
  agents: string[];
  senior: string;
  junior: string;
};

// ---------- What a frame is made of ----------

/** The sessions the tank shows: filtered by project and kind of agent. */
export function tankSessions(sources: Record<string, unknown>, o: Pick<TankOptions, 'projects' | 'agents'>): SessionView[] {
  const byProject = filterProjects(sessionsOf(sources), o.projects ?? []);
  const kinds = o.agents ?? [];
  return kinds.length ? byProject.filter((s) => matchFilter([typeOf(s.provider)], kinds)) : byProject;
}

export function schoolFor(sources: Record<string, unknown>, o: TankOptions, now: number, w = MAX_W): School {
  return layoutSchool(tankSessions(sources, o), {
    now,
    zombieMs: zombieMsOf(sources),
    w,
    ranks: { senior: patternsOf(o.senior ?? DEFAULT_SENIOR), junior: patternsOf(o.junior ?? DEFAULT_JUNIOR) },
    sizeBy: o.sizeBy ?? 'tokens',
    fry: o.showFry !== false,
  });
}

export function lightFor(o: Pick<TankOptions, 'light'>, now: number): Light {
  return o.light === 'day' || o.light === 'dusk' || o.light === 'night' ? o.light : lightOf(now);
}

function onCall(sources: Record<string, unknown>): boolean {
  const c = sources[CALLS] as { active?: unknown } | undefined;
  return !!c && c.active === true;
}

interface FrameContext {
  options: unknown;
  sources: Record<string, unknown>;
  now: number;
  theme: Theme;
  kit: typeof kit;
  t: (x: Localized) => string;
  plural: (n: number, f: Record<string, PluralForms>) => string;
  fmt: Formatters;
  view?: unknown;
  /** The tile it is for (the tank takes its shape). */
  box: Pick<Box, 'w' | 'h'>;
}

export function frameInput(c: FrameContext): SceneInput {
  const o = c.options as TankOptions;
  return {
    school: schoolFor(c.sources, o, c.now, isSmall(c.box) ? MAX_W : widthFor(c.box)),
    light: lightFor(o, c.now),
    weather: o.showWeather !== false ? weatherOf(c.sources[WEATHER]) : CLEAR,
    labels: o.labels ?? 'agent',
    youName: o.you ?? '',
    you: o.showYou !== false,
    onCall: o.showYou !== false && onCall(c.sources),
    now: c.now,
    theme: c.theme,
    kit: c.kit,
    t: c.t,
    plural: c.plural,
    fmt: c.fmt,
    view: isView(c.view) ? c.view : null,
  };
}

function isView(v: unknown): v is { id: string } {
  return !!v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string';
}

// ---------- The day's tally ----------

let tally: Tally | null = null;

export const daySource = defineSource({
  id: 'day',
  name: L('Today in the tank', 'Hoy en la pecera', 'Heute im Aquarium', '今天的魚缸', '今天的鱼缸'),
  description: L(
    'Turns finished today, how many with a pull request, and how long your sessions waited for you at the glass, counted from the Agents plugin’s sessions and kept until the day ends. Feeding time shows it at its end.',
    'Turnos terminados hoy, cuántos con pull request y cuánto te esperaron tus sesiones en el cristal, contado de las sesiones del plugin Agentes y guardado hasta que acaba el día. La hora de comer lo enseña al final.',
    'Heute beendete Durchgänge, wie viele mit Pull-Request und wie lange deine Sitzungen an der Scheibe auf dich gewartet haben, gezählt aus den Sitzungen des Agenten-Plugins und bis zum Tagesende gespeichert. Die Fütterungszeit zeigt es am Ende.',
    '今天完成的回合、幾個附拉取請求，以及你的工作階段在玻璃前等了你多久，依「代理」外掛的工作階段計算，保留到當天結束。餵食時間結束時會顯示。',
    '今天完成的回合、几个附拉取请求，以及你的会话在玻璃前等了你多久，按“智能体”插件的会话计算，保留到当天结束。喂食时间结束时会显示。',
  ),
  sources: [SESSIONS],
  intervalMs: MIN,
  async read({ sources, now, dataDir }): Promise<Summary> {
    const file = join(dataDir, 'day.json');
    if (!tally) {
      try {
        tally = asTally(JSON.parse(readFileSync(file, 'utf8')));
      } catch {
        tally = null;
      }
    }
    tally = tallyNext(tally, sessionsOf(sources), now, zombieMsOf(sources));
    try {
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(file, JSON.stringify(tally));
    } catch {
      /* a read-only data folder: it counts while Kiosko runs */
    }
    return { served: tally.served, withPr: tally.withPr, waitedMs: tally.waitedMs };
  },
  demo: () => demoTally(),
});

// ---------- Animations ----------

const FPS = 6;

/** The fish that moved (to the glass, the surface, the bottom, back), came or went. */
export function movePlan(before: School, after: School): AnimationPlan | null {
  const was = new Map(before.fish.map((f) => [f.id, f]));
  const now = new Set(after.fish.map((f) => f.id));
  const from: Record<string, { x: number; y: number; place: Place }> = {};
  let far = 0, moved = false;
  for (const f of after.fish) {
    const b = was.get(f.id);
    if (b) {
      from[f.id] = { x: b.x, y: b.y, place: b.place };
      const d = Math.hypot(b.x - f.x, b.y - f.y);
      if (d > 1) moved = true;
      far = Math.max(far, d);
    } else moved = true;
  }
  const gone: Gone[] = before.fish.filter((b) => !now.has(b.id)).map((b) => ({ id: b.id, x: b.x, y: b.y, look: b.look, size: b.size }));
  if (!moved && !gone.length) return null;
  const seconds = Math.max(1.2, Math.min(2.5, far / 450));
  return { id: 'move', frames: Math.round(seconds * FPS) + 1, fps: FPS, params: { kind: 'move', from, gone } };
}

function motionOf(anim: { plan: AnimationPlan; i: number; t: number } | undefined): Motion | undefined {
  if (!anim) return undefined;
  const p = anim.plan.params as { kind?: string; from?: Record<string, { x: number; y: number; place: Place }>; gone?: Gone[] } | undefined;
  const { i, t: tt } = anim;
  if (p?.kind === 'move') return { kind: 'move', t: tt, i, from: p.from ?? {}, gone: p.gone ?? [] };
  if (p?.kind === 'chest') return { kind: 'chest', t: tt, i };
  return { kind: 'swim', t: tt, i };
}

/** Sessions with a pull request now (the chest opens for a new one). */
function prsOf(s: School): Set<string> {
  return new Set(s.fish.filter((f) => f.session.pr).map((f) => f.id));
}

// ---------- The widget ----------

const SOURCES = [SESSIONS, WEATHER, CALLS];

export const tank = defineWidget({
  id: 'tank',
  name: L('Aquarium', 'Pecera', 'Aquarium', '魚缸', '鱼缸'),
  description: L(
    'Your AI agent sessions as fish in a calm aquarium: working ones swim and breathe bubbles; what needs you presses against the glass facing you, with a big tag of how long it has waited, the longest in front. Finished ones rise to the surface for food, a pull request opens the chest, an API error clouds the water with ink, stopped ones sleep on the bottom, subagents are fry.',
    'Tus sesiones de agentes IA como peces en una pecera tranquila: los que trabajan nadan y echan burbujas; lo que te necesita se pega al cristal mirándote, con una etiqueta grande de cuánto lleva esperando, el más antiguo delante. Los que terminan suben a la superficie a por comida, una pull request abre el cofre, un error de API enturbia el agua con tinta, los parados duermen en el fondo y los subagentes son alevines.',
    'Deine KI-Agenten-Sitzungen als Fische in einem ruhigen Aquarium: Arbeitende schwimmen und blubbern; was dich braucht, drückt sich an die Scheibe und schaut dich an, mit einem großen Schild, wie lange es wartet, der älteste vorn. Fertige steigen zum Futter an die Oberfläche, ein Pull-Request öffnet die Truhe, ein API-Fehler trübt das Wasser mit Tinte, angehaltene schlafen am Boden, Subagenten sind Jungfische.',
    '把 AI 代理工作階段變成平靜魚缸裡的魚：工作中的魚游來游去、吐泡泡；需要你的會貼到玻璃上望著你，掛著大標籤顯示等了多久，最久的在最前面。完成的浮上水面等餵食，拉取請求會打開寶箱，API 錯誤讓水被墨汁弄濁，停下的在水底睡覺，子代理是小魚苗。',
    '把 AI 智能体会话变成平静鱼缸里的鱼：工作中的鱼游来游去、吐泡泡；需要你的会贴到玻璃上望着你，挂着大标签显示等了多久，最久的在最前面。完成的浮上水面等喂食，拉取请求会打开宝箱，API 错误让水被墨汁弄浑，停下的在水底睡觉，子智能体是小鱼苗。',
  ),
  icon: 'fish',
  category: 'agents',
  tags: ['agents', 'claude', 'codex', 'gemini', 'antigravity', 'scene', 'aquarium', 'fish'],
  chrome: 'bare',
  size: { min: { w: 160, h: 120 }, preferred: { w: 1920, h: 462 } },
  options: tankOptions,
  sources: [...SOURCES],
  // Waits are counted in minutes: at rest, once a minute (the tank of the moment is kept, only the fish are painted again).
  redraw: () => 'minute',
  intervalMs: 60_000,
  async fetch({ now }) {
    return { at: now };
  },
  urgent: ({ sources, options }) => schoolFor(sources, options as TankOptions, Date.now()).queue.length > 0,
  idle: ({ sources, options }) => tankSessions(sources, options as TankOptions).length === 0,
  animationGap: { minMs: 15_000, maxMs: 35_000 },
  animationCooldownMs: 4_000,
  animationSync: true,
  animation({ trigger, options, sources, now, prev, box }) {
    const o = options as TankOptions;
    if (isSmall(box)) return null;
    const w = widthFor(box);
    const after = schoolFor(sources, o, now, w);
    if (trigger === 'data') {
      if (!prev) return null;
      const before = schoolFor(prev.sources, o, now, w);
      // A new pull request: the chest opens, bubbles out.
      const had = prsOf(before);
      if ([...prsOf(after)].some((id) => !had.has(id))) return { id: 'chest', frames: 3 * FPS + 1, fps: FPS, params: { kind: 'chest' } };
      return movePlan(before, after);
    }
    // Now and then a short gesture: they swim a little, breathe, tap on the glass. Nothing while all sleep.
    const awake = after.fish.some((f) => f.place !== 'bottom');
    return awake ? { id: 'swim', frames: 3 * FPS + 1, fps: FPS, params: { kind: 'swim' } } : null;
  },
  viewMs: 20_000,
  tap({ event, box, view, options, sources, now }) {
    const o = options as TankOptions;
    const current = isView(view) ? view.id : null;
    if (isSmall(box)) {
      // A small view: each tap shows the next one at the glass (or in the water), then none.
      const b = schoolFor(sources, o, now);
      const ids = b.queue.length ? b.queue.map((q) => q.session.session_id) : b.fish.map((f) => f.id);
      if (!ids.length) return current ? { view: null } : { pass: true };
      const next = current ? ids.indexOf(current) + 1 : 0;
      return next < ids.length ? { view: { id: ids[next]! } } : { view: null };
    }
    const school = schoolFor(sources, o, now, widthFor(box));
    const pad = Math.max(4, box.w / 200);
    const hit = hitRects({ school, now }, box as Box)
      .filter(({ rect: r }) => event.x >= r.x - pad && event.x <= r.x + r.w + pad && event.y >= r.y - pad && event.y <= r.y + r.h + pad)
      .sort((a, c) => Math.hypot(a.rect.x + a.rect.w / 2 - event.x, a.rect.y + a.rect.h / 2 - event.y) - Math.hypot(c.rect.x + c.rect.w / 2 - event.x, c.rect.y + c.rect.h / 2 - event.y))[0];
    if (hit) return { view: current === hit.id ? null : { id: hit.id } };
    return current ? { view: null } : { pass: true };
  },
  render(g, ctx) {
    useCanvas(ctx.canvas);
    const input = { ...frameInput({ options: ctx.options, sources: ctx.sources, now: ctx.now, theme: ctx.theme, kit: ctx.kit as typeof kit, t: ctx.t, plural: ctx.plural, fmt: ctx.fmt, view: ctx.view, box: ctx.box }), motion: motionOf(ctx.anim) };
    paintScene(g, ctx.box, input);
  },
  demo: ({ now, locale }) => ({
    sources: { [SESSIONS]: { sessions: demoSessions(now, locale), zombieMs: 15 * MIN }, [WEATHER]: DEMO_WEATHER },
    data: { at: now },
  }),
});

// ---------- Feeding time: the tank full screen ----------

export const FEED_FPS = 6;

const feedOptions = t.object({
  ...tankOptions.props,
  seconds: t.number({
    default: 34,
    min: 30,
    max: 40,
    unit: 's',
    label: L('Length', 'Duración', 'Länge', '長度', '长度'),
    help: L(
      'How long feeding time lasts (30 to 40 seconds), if the screen’s slot lets it.',
      'Cuánto dura la hora de comer (de 30 a 40 segundos), si el hueco de la pantalla lo permite.',
      'Wie lange die Fütterung dauert (30 bis 40 Sekunden), wenn der Platz des Bildschirms es zulässt.',
      '餵食時間持續多久（30 到 40 秒），視螢幕的時段而定。',
      '喂食时间持续多久（30 到 40 秒），视屏幕的时段而定。',
    ),
  }),
  showEmpty: t.boolean({
    label: L('Also with an empty tank', 'También con la pecera vacía', 'Auch bei leerem Aquarium', '魚缸沒魚時也播放', '鱼缸没鱼时也播放'),
    help: L(
      'Off: with no session in the tank, feeding time doesn’t interrupt the screen.',
      'Apagado: sin ninguna sesión en la pecera, la hora de comer no interrumpe la pantalla.',
      'Aus: Ohne Sitzung im Aquarium unterbricht die Fütterung den Bildschirm nicht.',
      '關閉：魚缸裡沒有任何工作階段時，不會打斷螢幕。',
      '关闭：鱼缸里没有任何会话时，不会打断屏幕。',
    ),
  }),
});

type FeedOptions = TankOptions & { seconds: number; showEmpty: boolean };

/** Not now: something waits for you at the glass (the screen should show that, not a show), or nobody is in. */
export function feedingSkips(sources: Record<string, unknown>, o: FeedOptions, now = Date.now()): boolean {
  const b = schoolFor(sources, o, now);
  if (b.queue.length > 0) return true;
  return !o.showEmpty && b.fish.length === 0;
}

export const feeding = defineInterlude({
  id: 'feeding',
  name: L('Feeding time!', '¡Hora de comer!', 'Fütterungszeit!', '餵食時間！', '喂食时间！'),
  description: L(
    'Now and then, your aquarium full screen for half a minute: food falls, the real fish of the moment rise to eat (the ones that finished first) and, at the end, today in the tank (turns finished, pull requests, how long they waited for you). Never while something waits for you at the glass. Set how often in the screen’s interludes.',
    'De vez en cuando, tu pecera a pantalla completa durante medio minuto: cae la comida, los peces reales del momento suben a comer (primero los que terminaron) y, al final, el día en la pecera (turnos terminados, pull requests, cuánto te esperaron). Nunca mientras algo te espera en el cristal. Cada cuánto se elige en los interludios de la pantalla.',
    'Ab und zu dein Aquarium im Vollbild für eine halbe Minute: Futter fällt, die echten Fische des Moments steigen zum Fressen auf (die fertigen zuerst), und am Ende der Tag im Aquarium (beendete Durchgänge, Pull-Requests, wie lange sie auf dich gewartet haben). Nie, während an der Scheibe etwas auf dich wartet. Wie oft, stellst du in den Zwischenspielen des Bildschirms ein.',
    '每隔一段時間，你的魚缸全螢幕半分鐘：飼料落下，當下真實的魚游上來吃（完成的先吃），最後顯示今天的魚缸（完成的回合、拉取請求、等了你多久）。玻璃前有事等你時絕不播放。多久一次在螢幕的插播設定中選擇。',
    '每隔一段时间，你的鱼缸全屏半分钟：饲料落下，当下真实的鱼游上来吃（完成的先吃），最后显示今天的鱼缸（完成的回合、拉取请求、等了你多久）。玻璃前有事等你时绝不播放。多久一次在屏幕的插播设置中选择。',
  ),
  icon: 'fish',
  options: feedOptions,
  sources: [...SOURCES, 'aquarium/day'],
  fps: FEED_FPS,
  preview: { video: 'docs/feeding.webm', poster: 'docs/feeding.jpg' },
  async prepare(ctx) {
    const o = ctx.options as FeedOptions;
    if (feedingSkips(ctx.sources, o, ctx.now)) return null;
    useCanvas(ctx.canvas);
    const box = { x: 0, y: 0, w: ctx.width, h: ctx.height };
    const input = frameInput({ options: o, sources: ctx.sources, now: ctx.now, theme: ctx.theme, kit, t: ctx.t, plural: ctx.plural, fmt: ctx.fmt, box });
    const summary = (ctx.sources['aquarium/day'] as Summary | undefined) ?? null;
    const frames = Math.round(Math.max(30, Math.min(40, o.seconds ?? 34)) * FEED_FPS);
    return {
      frames,
      draw(g, i) {
        paintScene(g, box, { ...input, summary, now: input.now + Math.round((i * 1000) / FEED_FPS), motion: { kind: 'feed', t: Math.min(0.999, (i + 0.5) / frames), i, fps: FEED_FPS } });
      },
    };
  },
  skip: ({ sources, options, now }) => feedingSkips(sources, options as FeedOptions, now),
});

// ---------- The plugin ----------

export default definePlugin({
  id: 'aquarium',
  name: L('Aquarium', 'Pecera', 'Aquarium', '魚缸', '鱼缸'),
  version: VERSION,
  languages: ['en', 'es', 'de', 'zh-Hant', 'zh-Hans'],
  sdk: '^0.2.0',
  description: L(
    'Your AI agent sessions as fish in a calm aquarium: what needs you presses against the glass with a big tag. Feeding time now and then.',
    'Tus sesiones de agentes IA como peces en una pecera tranquila: lo que te necesita se pega al cristal con una etiqueta grande. De vez en cuando, hora de comer.',
    'Deine KI-Agenten-Sitzungen als Fische in einem ruhigen Aquarium: Was dich braucht, drückt sich mit einem großen Schild an die Scheibe. Ab und zu Fütterungszeit.',
    '把 AI 代理工作階段變成平靜魚缸裡的魚：需要你的會掛著大標籤貼到玻璃上。偶爾來個餵食時間。',
    '把 AI 智能体会话变成平静鱼缸里的鱼：需要你的会挂着大标签贴到玻璃上。偶尔来个喂食时间。',
  ),
  author: 'Kiosko',
  license: 'MIT',
  icon: 'fish',
  // A scene too, besides its widget's own category: the store lists it under both.
  category: 'scene',
  permissions: { sources: [SESSIONS, WEATHER, CALLS] },
  // Measured: painting the bar off the panel, 5000 frames in a row (a reused canvas) settle 70 MB over
  // Node's own (the tank of the moment kept, the rest freed); its paints take 8–11 ms, 100 ms when the tank
  // is composed again (a new size or light). In a sandbox of Kiosko 0.2.29, isolated, with real sessions on a
  // 1920×462 bar and a 320×240 screen: at rest (5 min) its process held at most 195 MB and used 2.0 % of a
  // core; with feeding time every 3 minutes for 34 s (8 min), at most 270 MB and 13.7 % of a core.
  resources: {
    memoryMb: 60,
    cpu: 'medium',
    note: L(
      'No pictures: everything is drawn; the tank of the moment is kept, one per size (a few MB). Feeding time paints 6 frames a second while it plays.',
      'Sin imágenes: todo se dibuja; se guarda la pecera del momento, una por tamaño (unos pocos MB). La hora de comer pinta 6 fotogramas por segundo mientras dura.',
      'Keine Bilder: alles wird gezeichnet; das Aquarium des Moments wird behalten, eines pro Größe (ein paar MB). Die Fütterung malt 6 Bilder pro Sekunde, solange sie läuft.',
      '沒有圖片：全部即時繪製；當下的魚缸依尺寸各保留一份（幾 MB）。餵食時間播放時每秒繪製 6 格。',
      '没有图片：全部实时绘制；当下的鱼缸按尺寸各保留一份（几 MB）。喂食时间播放时每秒绘制 6 帧。',
    ),
  },
  requires: [SESSIONS, 'source-deps'],
  optional: [WEATHER, CALLS],
  sources: [daySource],
  widgets: [tank],
  interludes: [feeding],
  templates: [
    {
      id: 'aquarium',
      name: L('Aquarium', 'Pecera', 'Aquarium', '魚缸', '鱼缸'),
      icon: 'fish',
      wide: [{ x: 0, y: 0, w: 1, h: 1, widgets: ['tank'], chrome: 'bare' }],
      square: [{ x: 0, y: 0, w: 1, h: 1, widgets: ['tank'], chrome: 'bare' }],
    },
  ],
});
