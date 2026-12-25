/**
 * The language of the whole app. Every text a player sees has a key in the dictionary, with its English,
 * Tamil and Hindi next to each other, and is asked for with tr():
 *
 *   tr('ace.lobby.start')                          Start the match
 *   tr('common.cards', { n: 3 })                   3 cards      ("{n} card|{n} cards": one | several)
 *   tr('ace.sweep.takes', { you, name, n })        uses 'ace.sweep.takes_you' when `you` is true
 *   rich('raja.deal.you', { role: <Text … /> })    the same with pieces of the screen in the gaps
 *
 * Nothing here knows about React, so the rules, the tests and the screens can all use it. A screen calls
 * useLanguage() (TranslationProvider.js) once, so that it is drawn again when the language changes.
 */
import { DICTIONARY } from './dictionary';

export const LANGUAGES = [
  { id: 'en', name: 'English', own: 'English', short: 'ENG' },
  { id: 'ta', name: 'Tamil', own: 'தமிழ்', short: 'தமிழ்' },
  { id: 'hi', name: 'Hindi', own: 'हिन्दी', short: 'हिन्दी' },
];
const PLACE = { en: 0, ta: 1, hi: 2 };
export const isLanguage = (id) => Object.hasOwn(PLACE, id);

let current = 'en';
const listeners = new Set();
export const language = () => current;
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export function setLanguage(id) {
  if (!isLanguage(id) || id === current) return;
  current = id;
  listeners.forEach((l) => l());
}

const GAP = /\{(\w+)\}/g;
/** A row of the dictionary in the language of the app, in the form for `n`. */
function find(key, params) {
  const row = (params?.you && DICTIONARY[`${key}_you`]) || DICTIONARY[key];
  if (!row) return null;
  const text = row[PLACE[current]] || row[0];
  if (!text.includes('|')) return text;
  const [one, many] = text.split('|');
  return params?.n === 1 ? one : many;
}

export const has = (key) => Object.hasOwn(DICTIONARY, key);
/** A text in all languages, for finding out what something was made from. */
export const inEvery = (key) => DICTIONARY[key];

/** The text for a key. `otherwise`: what to show if the dictionary doesn't have it, such as a new rule only the server knows. */
export function tr(key, params, otherwise) {
  const text = find(key, params);
  if (text === null) return otherwise ?? key;
  return params ? text.replace(GAP, (_, name) => String(params[name] ?? '')) : text;
}

/** The same as a list, for texts with a coloured word or an icon in them. It goes between the tags of a <Text>. */
export function rich(key, params) {
  const text = find(key, params) ?? key;
  return text.split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const name = part.match(/^\{(\w+)\}$/)?.[1];
    return name ? params[name] ?? '' : part;
  });
}

/**
 * The choices of a rule in the language of the app. Games keep them in English with their rules
 * ([{ id, name, desc }]); the keys are '<game>.rule.<rule>.<id>' and the same with '.text'.
 */
export const choices = (game, rule, options) => (options ?? []).map((o) => ({ ...o, name: tr(`${game}.rule.${rule}.${o.id}`, undefined, o.name), desc: tr(`${game}.rule.${rule}.${o.id}.text`, undefined, o.desc) }));

/* ---------- texts that come from the server or the rules in English */

const escape = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
let known = null; // English → key, the same for sentences with gaps, and the few words that can stand in a gap

function index() {
  known = { exact: new Map(), open: [], words: new Map() };
  for (const [key, [en]] of Object.entries(DICTIONARY)) {
    if (/^(ace\.one|wwe\.stat)\./.test(key)) known.words.set(en, key);
    if (!key.startsWith('server.')) continue;
    for (const form of en.split('|')) {
      if (!GAP.test(form)) known.exact.set(form, key);
      else known.open.push([new RegExp(`^${escape(form).replace(/\{(\w+)\}/g, '(?<$1>.+?)')}$`), key]);
      GAP.lastIndex = 0;
    }
  }
}

/** A single word of the rules, such as a stat of the wrestlers, in the language of the app. */
export function word(text) {
  if (!known) index();
  return known.words.has(text) ? tr(known.words.get(text)) : text;
}

/** A sentence from the server or the rules (they speak English) in the language of the app. Unknown ones stay as they are. */
export function said(text) {
  if (current === 'en' || typeof text !== 'string' || !text) return text;
  if (!known) index();
  const key = known.exact.get(text);
  if (key) return tr(key);
  for (const [pattern, open] of known.open) {
    const found = text.match(pattern);
    if (found) return tr(open, Object.fromEntries(Object.entries(found.groups).map(([gap, v]) => [gap, gap === 'n' ? Number(v) : known.words.has(v) ? tr(known.words.get(v)) : v])));
  }
  return text;
}

/* ---------- things that work differently in every language */

/** "Asha, Bala and Chitra" */
export function listNames(names) {
  if (names.length < 2) return names.join('');
  const last = { en: ' and ', ta: ' மற்றும் ', hi: ' और ' }[current];
  return `${names.slice(0, -1).join(', ')}${last}${names.at(-1)}`;
}

const HINDI = ['', '1ला', '2रा', '3रा', '4था', '5वाँ', '6ठा', '7वाँ', '8वाँ', '9वाँ', '10वाँ'];
/** 1st, 2nd, 3rd … */
export function ordinal(n) {
  if (current === 'ta') return `${n}-வது`;
  if (current === 'hi') return HINDI[n] ?? `${n}वाँ`;
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ta: ['ஜன.', 'பிப்.', 'மார்.', 'ஏப்.', 'மே', 'ஜூன்', 'ஜூலை', 'ஆக.', 'செப்.', 'அக்.', 'நவ.', 'டிச.'],
  hi: ['जन.', 'फ़र.', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुल.', 'अग.', 'सित.', 'अक्टू.', 'नव.', 'दिस.'],
};
export const HALVES = { en: ['am', 'pm'], ta: ['மு.ப.', 'பி.ப.'], hi: ['am', 'pm'] };
