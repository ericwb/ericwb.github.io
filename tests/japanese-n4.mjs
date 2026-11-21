import assert from 'node:assert/strict';
import {STARTER_QUESTIONS} from '../dist/japanese-n4/questions.mjs';
import {CATEGORIES, normalizeQuestion, nextQuestion, recordAnswer} from '../dist/japanese-n4/logic.mjs';
import {furiganaSegments} from '../dist/japanese-n4/furigana.mjs';
import {WORD_EXAMPLES} from '../dist/japanese-n4/word-examples.mjs';

// Every example sentence shows its word once, written with all of that word's kanji.
assert.ok(Object.keys(WORD_EXAMPLES).length > 900);
for (const [word, [japanese, english, shown]] of Object.entries(WORD_EXAMPLES)) {
  assert.equal(japanese.split(shown).length, 2, `${word}: ${japanese}`);
  for (const kanji of word.match(/[㐀-鿿々]/gu) ?? []) assert.ok(shown.includes(kanji), `${word} shown as ${shown}`);
  assert.ok(english.length > 0);
}
// Every kanji in every example sentence has furigana.
for (const [word, [japanese, , , rubies]] of Object.entries(WORD_EXAMPLES)) {
  const covered = new Set();
  for (const [start, length, reading] of rubies) {
    assert.ok(start >= 0 && start + length <= japanese.length && /^[ぁ-ゖー]+$/u.test(reading), `${word}: bad ruby ${reading}`);
    for (let i = start; i < start + length; i++) covered.add(i);
  }
  [...japanese].forEach((ch, i) => assert.ok(!/[㐀-鿿々]/u.test(ch) || covered.has(i), `${word}: ${ch} in ${japanese} has no furigana`));
}
// The studied word carries the reading taught in the quiz.
const [kanjiQuestion] = STARTER_QUESTIONS.filter(q => q.id.startsWith('word-kanji-') && q.prompt === '下手');
const [sentence, , shown, rubies] = WORD_EXAMPLES['下手'];
assert.deepEqual(rubies.find(([start]) => start === sentence.indexOf(shown)).slice(1), [2, kanjiQuestion.choices[kanjiQuestion.answer]]);


assert.equal(STARTER_QUESTIONS.length, 2033);
assert.equal(STARTER_QUESTIONS.filter(q => q.category === 'kanji').length, 989);
assert.equal(STARTER_QUESTIONS.filter(q => q.category === 'vocabulary').length, 913);
const synonymQuestions = STARTER_QUESTIONS.filter(q => q.category === 'synonyms');
assert.equal(synonymQuestions.length, 107);
const vocabularyWords = new Set(STARTER_QUESTIONS.filter(q => q.category === 'vocabulary').map(q => q.choices[q.answer]));
for (const question of synonymQuestions) {
  assert.equal(normalizeQuestion(question).id, question.id);
  for (const word of [question.prompt, ...question.choices]) assert.ok(vocabularyWords.has(word), `${word} is outside the N4 vocabulary set`);
  assert.ok(!question.choices.includes(question.prompt), `${question.prompt} appears among its own choices`);
  for (const word of [question.prompt, ...question.choices]) {
    const reading = STARTER_QUESTIONS.find(q => q.category === 'vocabulary' && q.choices[q.answer] === word).prompt;
    const segments = furiganaSegments(word, reading);
    assert.equal(segments.map(([text]) => text).join(''), word);
    assert.equal(segments.map(([text, kana]) => kana ?? text).join(''), reading);
    assert.ok(segments.every(([text, kana]) => !kana || /^[\u3400-\u9fff々]+$/u.test(text)), `${word} furigana covers kana`);
  }
}
for (const category of ['grammar','reading','listening']) assert.equal(STARTER_QUESTIONS.filter(q => q.category === category).length, 8);
for (const item of STARTER_QUESTIONS) assert.deepEqual(normalizeQuestion(item, item.id), {
  ...item, passage:item.passage ?? '', audioText:item.audioText ?? '', audioUrl:item.audioUrl ?? '',
});
assert.equal(new Set(STARTER_QUESTIONS.map(q => q.id)).size, STARTER_QUESTIONS.length);
for (const question of STARTER_QUESTIONS.filter(q => q.id.startsWith('word-'))) {
  assert.doesNotMatch(question.prompt, /を漢字で書くと/);
  assert.equal(question.choices.length, 4);
  if (question.category === 'kanji') {
    assert.match(question.prompt, /[\u3400-\u9fff]/);
    assert.match(question.choices[question.answer], /^[ぁ-ゖー]+$/);
  } else if (question.category === 'vocabulary') {
    assert.match(question.prompt, /^[ぁ-ゖー]+$/);
    assert.match(question.choices[question.answer], /[\u3400-\u9fff]/);
  }
}
assert.throws(() => normalizeQuestion({...STARTER_QUESTIONS[0], choices:['a','a','b','c']}), /different/);
assert.throws(() => normalizeQuestion({...STARTER_QUESTIONS[0], answer:4}), /correct answer/);
assert.throws(() => normalizeQuestion({...STARTER_QUESTIONS[0], category:'reading'}), /passage/);
assert.throws(() => normalizeQuestion({...STARTER_QUESTIONS[0], category:'listening'}), /spoken text/);

const deck = STARTER_QUESTIONS.filter(q => q.category === 'kanji');
const progress = {};
let turn = 0;
const first = nextQuestion(deck, 'kanji', progress, turn, null, () => 0);
turn++; recordAnswer(progress, first.id, false, turn);
assert.equal(progress[first.id].dueAt, 4);
let previous = first.id;
for (let i = 0; i < 3; i++) {
  const other = nextQuestion(deck, 'kanji', progress, turn, previous, () => 0);
  assert.notEqual(other.id, first.id, 'missed question should wait for three other answers');
  previous = other.id;
  turn++; recordAnswer(progress, other.id, true, turn);
}
assert.equal(nextQuestion(deck, 'kanji', progress, turn, previous, () => 0).id, first.id,
  'missed question should return before untouched questions when due');
turn++; recordAnswer(progress, first.id, true, turn);
assert.equal(progress[first.id].streak, 1);
assert.equal(progress[first.id].dueAt, turn + 5);
turn++; recordAnswer(progress, first.id, true, turn);
assert.equal(progress[first.id].dueAt, turn + 10, 'correct recall should lengthen the interval');
assert.equal(nextQuestion([], 'all', progress, turn, null), null);
assert.equal(nextQuestion(deck, 'listening', progress, turn, null), null);
console.log('PASS: N4/N5 word questions, category filters, delayed review, and growing correct-answer intervals.');
