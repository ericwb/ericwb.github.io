// Add furigana to dist/japanese-n4/word-examples.mjs (run after build-japanese-n4-examples.py).
//   npm install --no-save kuromoji@0.1.2 && node scripts/add-japanese-n4-example-furigana.mjs
// Readings come from the kuromoji morphological analyzer (IPADIC). The studied word itself
// always uses the reading taught in the quiz. Each entry gains a list of [start, length, reading]
// ruby spans, one per run of kanji.
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {furiganaSegments} from '../dist/japanese-n4/furigana.mjs';

const require = createRequire(import.meta.url);
const kuromoji = require('kuromoji');
const root = new URL('../dist/japanese-n4/', import.meta.url);
const KANJI = /[㐀-鿿々]/u;
const KANJI_RUNS = /[㐀-鿿々]+/gu;
const hiragana = text => text.replace(/[ァ-ヶ]/gu, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));

const examplesFile = new URL('word-examples.mjs', root);
const {WORD_EXAMPLES} = await import(examplesFile);
// Quiz readings: written word -> reading.
const wordSource = readFileSync(new URL('word-questions.mjs', root), 'utf8');
const questions = JSON.parse(wordSource.slice(wordSource.indexOf('['), wordSource.lastIndexOf(']') + 1));
const readings = new Map();
for (const q of questions) {
  if (q.category === 'kanji') readings.set(q.prompt, q.choices[q.answer]);
  if (q.category === 'vocabulary') readings.set(q.choices[q.answer], q.prompt);
}

const tokenizer = await new Promise((resolve, reject) => kuromoji
  .builder({dicPath:require.resolve('kuromoji').replace(/src[\\/].*$/, 'dict/')})
  .build((error, built) => error ? reject(error) : resolve(built)));

// Ruby spans for one token: one per kanji run when the reading lines up, else the whole token.
function tokenRubies(surface, reading, offset) {
  if (!KANJI.test(surface)) return [];
  if (!reading || reading === '*') return null;
  const segments = furiganaSegments(hiragana(surface), hiragana(reading));
  if (segments.length === 1 && segments[0][1] && /[^㐀-鿿々]/u.test(surface)) return [[offset, surface.length, hiragana(reading)]];
  const spans = [];
  let at = offset;
  for (const [text, kana] of segments) {
    if (kana) spans.push([at, text.length, kana]);
    at += text.length;
  }
  return spans;
}

// Furigana for one candidate sentence. `agrees` is true when the analyzer reads the studied word
// as its own word(s) with the quiz reading.
// `consistent` is true when every kanji word the analyzer finds is also listed (with the same
// reading, when the corpus gives one) in the corpus's own word index for the sentence.
function annotate(word, japanese, shown, heads) {
  const start = japanese.indexOf(shown), end = start + shown.length;
  const tokens = [];
  const headReadings = new Map(heads.map(([head, reading]) => [head, reading]));
  let consistent = true;
  let offset = 0;
  for (const token of tokenizer.tokenize(japanese)) {
    const inWord = offset >= start && offset + token.surface_form.length <= end;
    if (KANJI.test(token.surface_form) && !inWord) {
      const lemma = token.basic_form === '*' ? token.surface_form : token.basic_form;
      const listed = headReadings.has(lemma) || headReadings.has(token.surface_form);
      const reading = headReadings.get(token.surface_form);
      if (!listed || (reading && token.surface_form === lemma && reading !== hiragana(token.reading))) consistent = false;
    }
    tokens.push({start:offset, end:offset + token.surface_form.length, rubies:tokenRubies(token.surface_form, token.reading, offset) ?? []});
    offset += token.surface_form.length;
  }
  let rubies = tokens.flatMap(token => token.rubies);
  const wordRuns = furiganaSegments(word, readings.get(word)).filter(([, kana]) => kana);
  const shownRuns = [...shown.matchAll(KANJI_RUNS)];
  const own = wordRuns.length === shownRuns.length && wordRuns.every(([text], i) => text === shownRuns[i][0])
    ? shownRuns.map((run, i) => [start + run.index, run[0].length, wordRuns[i][1]]) : null;
  const aligned = tokens.some(token => token.start === start) && tokens.some(token => token.end === end);
  const analyzed = rubies.filter(([at]) => at >= start && at < end);
  const agrees = aligned && own !== null && JSON.stringify(analyzed) === JSON.stringify(own);
  if (own) {
    // Replace the analyzer's reading of the word. When an analyzer span runs past the word
    // (四日間 read as よっかかん), keep the remainder's reading for the kanji after it.
    const kept = [];
    for (const ruby of rubies) {
      const [at, length, kana] = ruby;
      if (at + length <= start || at >= end) {kept.push(ruby); continue;}
      const prefix = own.filter(([ownAt]) => ownAt >= at && ownAt < at + length).map(([, , reading]) => reading).join('');
      if (at >= start && at + length > end && kana.startsWith(prefix) && kana.length > prefix.length)
        kept.push([end, at + length - end, kana.slice(prefix.length)]);
    }
    rubies = [...kept, ...own];
  }
  rubies.sort((a, b) => a[0] - b[0]);
  return {rubies, agrees, consistent};
}

let fallback = 0;
const unchecked = [];
const output = {};
for (const [word, candidates] of Object.entries(WORD_EXAMPLES)) {
  const annotated = candidates.map(([japanese, english, shown, heads]) => ({japanese, english, shown, ...annotate(word, japanese, shown, heads)}));
  const chosen = annotated.find(item => item.agrees && item.consistent) ?? annotated.find(item => item.agrees) ?? annotated[0];
  if (!(chosen.agrees && chosen.consistent)) {fallback++; unchecked.push(word);}
  output[word] = [chosen.japanese, chosen.english, chosen.shown, chosen.rubies];
}

// Hand-checked corrections for analyzer misreadings: [text in the sentence, reading, word] (word * = any).
const FIXES = [
  ['間', 'かん', '三日'], ['間', 'かん', '四日'], ['間', 'かん', '十日'],
  ['降', 'ふ', '三日'], ['後', 'あと', '二日'], ['日本', 'にほん', '*'], ['来', 'こ', 'お母さん'],
];
for (const [text, reading, target] of FIXES) {
  for (const [word, entry] of Object.entries(output)) {
    if (target !== '*' && target !== word) continue;
    const at = entry[0].indexOf(text);
    if (at < 0) continue;
    entry[3] = entry[3].filter(([start, length]) => start + length <= at || start >= at + text.length);
    entry[3].push([at, text.length, reading]);
    entry[3].sort((a, b) => a[0] - b[0]);
  }
}

const header = readFileSync(examplesFile, 'utf8').split('\n').filter(line => line.startsWith('//'));
writeFileSync(examplesFile, `${header.join('\n')}\n// Furigana: [start, length, reading] per kanji run, added by scripts/add-japanese-n4-example-furigana.mjs.\n`
  + `export const WORD_EXAMPLES = ${JSON.stringify(output)};\n`);
console.log(`Furigana added to ${Object.keys(output).length} sentences; ${fallback} not fully cross-checked: ${unchecked.join(' ')}`);
