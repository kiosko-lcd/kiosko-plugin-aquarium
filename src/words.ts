/** What the aquarium writes, in its five languages. */
import type { Localized, PluralForms } from '@kiosko/sdk';
import type { Activity } from './school.ts';
import type { Light } from './light.ts';

const L = (en: string, es: string, de: string, hant: string, hans: string): Localized => ({ en, es, de, 'zh-Hant': hant, 'zh-Hans': hans });

/** What each activity says under a fish's project (the `state` labels, the card, the small view). */
export const ACTIVITY: Record<Activity, Localized> = {
  swim: L('Working', 'Trabajando', 'Arbeitet', '工作中', '工作中'),
  think: L('Thinking', 'Pensando', 'Überlegt', '思考中', '思考中'),
  permission: L('Needs permission', 'Pide permiso', 'Will Erlaubnis', '要求權限', '请求权限'),
  question: L('Has a question', 'Pregunta', 'Hat eine Frage', '有問題', '有问题'),
  ready: L('Done: feed me', 'Terminada: dame de comer', 'Fertig: füttere mich', '完成：餵我', '完成：喂我'),
  fresh: L('Just in', 'Recién llegada', 'Gerade da', '剛進來', '刚进来'),
  ink: L('API error', 'Error de API', 'API-Fehler', 'API 錯誤', 'API 错误'),
  sleep: L('Asleep', 'Dormida', 'Schläft', '睡著了', '睡着了'),
};

export const WORDS = {
  you: L('You', 'Tú', 'Du', '你', '你'),
  onCall: L('on the phone', 'al teléfono', 'am Telefon', '講電話中', '打电话中'),
  more: L('+{n}', '+{n}', '+{n}', '+{n}', '+{n}'),
  nothing: L('Nothing waits for you', 'Nada te espera', 'Nichts wartet auf dich', '沒有事在等你', '没有事在等你'),
  needsYou: L('Needs you', 'Te necesita', 'Braucht dich', '需要你', '需要你'),
  emptyTank: L('The tank is calm', 'La pecera está tranquila', 'Das Aquarium ist ruhig', '魚缸很平靜', '鱼缸很平静'),
  waited: L('waiting {t}', 'esperando {t}', 'wartet seit {t}', '已等 {t}', '已等 {t}'),
  feeding: L('Feeding time!', '¡Hora de comer!', 'Fütterungszeit!', '餵食時間！', '喂食时间！'),
  summary: L('Today in the tank', 'Hoy en la pecera', 'Heute im Aquarium', '今天的魚缸', '今天的鱼缸'),
  youWaited: L('They waited for you {t} in all', 'Te esperaron {t} en total', 'Sie haben insgesamt {t} auf dich gewartet', '總共等了你 {t}', '总共等了你 {t}'),
  nobodyWaited: L('Nobody had to wait for you', 'Nadie tuvo que esperarte', 'Niemand musste auf dich warten', '沒有人需要等你', '没有人需要等你'),
  done: L('done', 'terminada', 'fertig', '完成', '完成'),
  yum: L('Yum!', '¡Ñam!', 'Mampf!', '好吃！', '好吃！'),
};

export const LIGHT: Record<Light, Localized> = {
  dawn: L('Dawn', 'Amanecer', 'Morgengrauen', '黎明', '黎明'),
  day: L('Day', 'Día', 'Tag', '白天', '白天'),
  dusk: L('Dusk', 'Atardecer', 'Abenddämmerung', '黃昏', '黄昏'),
  night: L('Night', 'Noche', 'Nacht', '夜晚', '夜晚'),
};

export const FED: Record<string, PluralForms> = {
  en: { one: '{n} turn finished (fed)', other: '{n} turns finished (fed)' },
  es: { one: '{n} turno terminado (comió)', other: '{n} turnos terminados (comieron)' },
  de: { one: '{n} Durchgang fertig (gefüttert)', other: '{n} Durchgänge fertig (gefüttert)' },
  'zh-Hant': { other: '完成 {n} 個回合（已餵食）' },
  'zh-Hans': { other: '完成 {n} 个回合（已喂食）' },
};

export const PEARLS: Record<string, PluralForms> = {
  en: { one: '{n} with a pull request (a pearl)', other: '{n} with a pull request (pearls)' },
  es: { one: '{n} con pull request (una perla)', other: '{n} con pull request (perlas)' },
  de: { one: '{n} mit Pull-Request (eine Perle)', other: '{n} mit Pull-Request (Perlen)' },
  'zh-Hant': { other: '{n} 個附拉取請求（珍珠）' },
  'zh-Hans': { other: '{n} 个附拉取请求（珍珠）' },
};

export const SWIMMING: Record<string, PluralForms> = {
  en: { one: '{n} working', other: '{n} working' },
  es: { one: '{n} trabajando', other: '{n} trabajando' },
  de: { one: '{n} arbeitet', other: '{n} arbeiten' },
  'zh-Hant': { other: '{n} 個工作中' },
  'zh-Hans': { other: '{n} 个工作中' },
};

export const AT_TOP: Record<string, PluralForms> = {
  en: { one: '{n} done', other: '{n} done' },
  es: { one: '{n} terminada', other: '{n} terminadas' },
  de: { one: '{n} fertig', other: '{n} fertig' },
  'zh-Hant': { other: '{n} 個完成' },
  'zh-Hans': { other: '{n} 个完成' },
};

export const MORE_WAITING: Record<string, PluralForms> = {
  en: { one: '{n} more waiting', other: '{n} more waiting' },
  es: { one: '{n} más esperando', other: '{n} más esperando' },
  de: { one: '{n} weitere wartet', other: '{n} weitere warten' },
  'zh-Hant': { other: '還有 {n} 個在等' },
  'zh-Hans': { other: '还有 {n} 个在等' },
};
