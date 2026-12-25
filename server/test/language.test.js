// The three languages of the app (mobile/src/platform/language): nothing is missing in one of them, the gaps are
// the same in all, the screens only ask for texts that exist, and every sentence of the server has a translation.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, missing, phoneCode } from './phone.js';
import { createApp } from '../src/app.js';

const opts = { skip: missing };
let language;
let DICTIONARY;
before(async () => {
  if (missing) return;
  await phoneCode();
  language = await import(app('platform/language/LanguageManager.js'));
  ({ DICTIONARY } = await import(app('platform/language/dictionary/index.js')));
});

const filesIn = (dir) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join(dir, f));
const phone = () => filesIn(fileURLToPath(app(''))).filter((f) => !/\/(dictionary|local)\/|\/src\/game\//.test(f));
const read = (file) => readFileSync(file, 'utf8');
const gaps = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

test('every text is there in English, Tamil and Hindi, with the same gaps', opts, () => {
  const wrong = [];
  for (const [key, row] of Object.entries(DICTIONARY)) {
    if (key === 'bingo.words') continue; // numbers as words, which the English part has from the game itself
    if (!Array.isArray(row) || row.length !== 3 || row.some((t) => typeof t !== 'string' || !t.trim())) { wrong.push(`${key}: not three texts`); continue; }
    const [en, ...others] = row;
    const forms = en.split('|');
    if (forms.length > 2) wrong.push(`${key}: more than one and many`);
    for (const [i, text] of others.entries()) {
      const theirs = text.split('|');
      const name = ['Tamil', 'Hindi'][i];
      if (theirs.length > 2 || (theirs.length === 2 && forms.length === 1)) wrong.push(`${key}: forms in ${name}`);
      for (const form of theirs) if (new Set(gaps(form).split(',')).difference(new Set(forms.flatMap((f) => gaps(f).split(',')))).size) wrong.push(`${key}: a gap in ${name} that English doesn't have`);
      const said = new Set(gaps(theirs.at(-1)).split(','));
      const wanted = new Set(gaps(forms.at(-1)).split(','));
      if (said.symmetricDifference(wanted).size) wrong.push(`${key}: ${name} has {${[...said]}}, English {${[...wanted]}}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('the Information sections say word for word what the licences of the photos ask for', opts, () => {
  assert.equal(DICTIONARY['wwe.info.photos'][0], 'These photos are shared by the people who took them under free licences. Each one was cut out and placed on a new background for its card. The changed pictures are shared under the same licence as the original.');
  assert.equal(DICTIONARY['cricket.info.photos'][0], 'These photos are shared by the people who took them under free licences. They are cropped for the cards and not changed otherwise.');
});

test('Tamil is written in Tamil and Hindi in Hindi', opts, () => {
  // Texts that are the same everywhere: names, single letters, numbers with a sign.
  const plain = (t) => !/[a-z]{3}/i.test(t.replace(/\{\w+\}|WWE|BINGO|Retro Game|Google( Play)?|VS|iPhone|JPG|PNG|WebP|npm start|https?:\S*|OK|Dmitry Fomin|CC0|Wikimedia Commons|Creative Commons|IPL|ODI|T20|BCCI|ICC|N\/A|cricsheet\.org|Open Data Commons Attribution|flag-icons|Panayiotis Lipiridis|MIT/gi, ''));
  const onlyGaps = (t) => !/\p{L}/u.test(t.replace(/\{\w+\}/g, ''));
  const wrong = [];
  for (const [key, [en, ...others]] of Object.entries(DICTIONARY)) {
    if (plain(en)) continue;
    const [ta, hi] = others.map((t) => (onlyGaps(t) ? null : t));
    if (ta && (!/[஀-௿]/.test(ta) || /[ऀ-ॿ]/.test(ta))) wrong.push(`${key}: ${ta}`);
    if (hi && (!/[ऀ-ॿ]/.test(hi) || /[஀-௿]/.test(hi))) wrong.push(`${key}: ${hi}`);
  }
  assert.deepEqual(wrong, []);
});

test('the screens only ask for texts that exist', opts, () => {
  const keys = Object.keys(DICTIONARY);
  const areas = [...new Set(keys.map((k) => k.split('.')[0]))].join('|');
  const wrong = new Set();
  for (const file of phone()) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, '');
    const at = file.split('/src/').at(-1);
    for (const [, key] of code.matchAll(new RegExp(`'((?:${areas})\\.[\\w.-]+)'`, 'g'))) {
      if (!Object.hasOwn(DICTIONARY, key) && !Object.hasOwn(DICTIONARY, `${key}_you`) && !/^(ace|bingo|wwe|raja|computer)\.(config|draft|tapped|setup|last|solo|cards|players|pass\.players)$/.test(key)) wrong.add(`${at}: ${key}`);
    }
    for (const [, start, rest] of code.matchAll(new RegExp(`\`((?:${areas})\\.[\\w.-]*)(\\$\\{[^\`]*)\``, 'g'))) {
      const pattern = new RegExp(`^${start.replaceAll('.', '\\.')}${rest.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '\u0000').replace(/[.*+?^$()|[\]\\]/g, '\\$&').replaceAll('\u0000', '.+')}$`);
      if (!keys.some((k) => pattern.test(k))) wrong.add(`${at}: \`${start}${rest}\``);
    }
  }
  assert.deepEqual([...wrong], []);
});

test('no text is asked for while a file is loaded, when the language isn\'t known yet', opts, async (t) => {
  const from = createRequire(app('../package.json'));
  let parse;
  try { ({ parse } = from('@babel/parser')); } catch { return t.skip('the app\'s packages are not installed'); }
  const early = [];
  const look = (node, file) => {
    if (!node || typeof node.type !== 'string' || /Function|ClassMethod|ObjectMethod|ClassProperty/.test(node.type)) return; // runs later
    if (node.type === 'CallExpression' && /^(tr|rich|said|choices|howSteps|roleName|statName|nameOf|lineOf|language)$/.test(node.callee.name)) early.push(`${file}:${node.loc.start.line}`);
    for (const v of Object.values(node)) for (const child of Array.isArray(v) ? v : [v]) if (child && typeof child === 'object' && child.type) look(child, file);
  };
  for (const file of phone()) look(parse(read(file), { sourceType: 'module', plugins: ['jsx'] }).program, file.split('/src/').at(-1));
  assert.deepEqual(early, []);
});

/** The texts in every `new GameError(…)`, `new PlayError(…)` and so on, with 7 for whatever is filled in. */
function messages(code) {
  const found = [];
  for (const m of code.matchAll(/new (?:Game|Http|Play|Db)Error\(/g)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    let quote = null;
    for (; depth > 0 && i < code.length; i++) {
      const c = code[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; } else if (c === '\'' || c === '`') quote = c; else if (c === '(') depth++; else if (c === ')') depth--;
    }
    const args = code.slice(start, i - 1);
    for (const [, one, two] of args.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
      const [text, shorter] = ['7', ''].map((v) => (one ?? two).replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, v).replace(/\\'/g, '\''));
      if (/[a-z]{2}.* /i.test(text)) found.push([text, shorter]); // a gap can also stand for a sentence that isn't always there
    }
  }
  return found;
}

test('everything the server and the rules can say has a translation', opts, () => {
  const server = fileURLToPath(new URL('../src/', import.meta.url));
  const texts = [...filesIn(server), ...phone()].flatMap((f) => messages(read(f)));
  assert.ok(texts.length > 80, `only ${texts.length} messages found`);
  for (const id of ['ta', 'hi']) {
    language.setLanguage(id);
    assert.deepEqual([...new Set(texts.filter((both) => both.every((t) => language.said(t) === t)).map(([t]) => t))], [], id);
  }
  language.setLanguage('en');
});

test('the rules to choose from, the roles, stats and numbers of the profile are translated', opts, async () => {
  const server = await createApp({ clientDir: '/nonexistent' });
  const { games } = await new Promise((resolve, reject) => server.server.listen(0, () => fetch(`http://127.0.0.1:${server.server.address().port}/api/meta`).then((r) => r.json()).then(resolve, reject)));
  await server.close();
  const lacking = [];
  for (const [id, meta] of Object.entries(games)) {
    const game = id === 'cricket' ? 'wwe' : id; // the same table, so the same rules
    for (const [rule, options] of Object.entries(meta.rules ?? {})) {
      if (!Array.isArray(options)) continue;
      for (const o of options) for (const key of [`${game}.rule.${rule}.${o.id}`, `${game}.rule.${rule}.${o.id}.text`]) if (o.name && !Object.hasOwn(DICTIONARY, key)) lacking.push(key);
    }
  }
  const labels = filesIn(fileURLToPath(new URL('../src/games/', import.meta.url))).filter((f) => f.endsWith('index.js')).flatMap((f) => [...read(f).matchAll(/label: '([^']+)'/g)].map((m) => m[1]));
  assert.ok(labels.length > 12);
  language.setLanguage('hi');
  lacking.push(...labels.filter((l) => language.said(l) === l));
  language.setLanguage('en');
  assert.deepEqual(lacking, []);
});

test('a sentence with a name or a number in it is understood, and an unknown one stays as it is', opts, () => {
  const { said, setLanguage, tr, ordinal, listNames, rich } = language;
  setLanguage('ta');
  assert.match(said('You need at least 3 players to start.'), /3/);
  assert.match(said('You need at least 3 players to start.'), /[஀-௿]/);
  assert.equal(said('Something nobody has written yet'), 'Something nobody has written yet');
  assert.equal(listNames(['Asha', 'Bala', 'Chitra']), 'Asha, Bala மற்றும் Chitra');
  assert.equal(ordinal(2), '2-வது');
  assert.equal(tr('common.cards', { n: 1 }), '1 கார்டு');
  assert.deepEqual(rich('common.youIn', { name: 'Asha' }), ['Asha', ' (நீங்கள்)']);
  setLanguage('xx');
  assert.equal(language.language(), 'ta', 'a language that isn’t there changes nothing');
  setLanguage('en');
  assert.equal(tr('no.such.key'), 'no.such.key');
});
