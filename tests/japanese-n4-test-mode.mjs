import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TEST_SECTIONS, buildTestSections, supportsTestMode, newTestAttempt, normalizeTestAttempt, beginTestSection,
  closeTestSection, referenceGrade, scoreTest, formatClock} from '../dist/japanese-n4/test-mode.mjs';

const manifest = id => JSON.parse(readFileSync(new URL(`../dist/japanese-n4/books/${id}/manifest.json`, import.meta.url)));

// Section times printed on the official N4 booklets: 30, 60 and 35 minutes.
assert.deepEqual(TEST_SECTIONS.map(section => section.minutes), [30, 60, 35]);

for (const id of ['jlpt-n4-2012', 'jlpt-n4-2016']) {
  const {questions} = manifest(id);
  assert.ok(supportsTestMode(questions), `${id} should support test mode`);
  const sections = buildTestSections(questions);
  assert.equal(sections.reduce((sum, section) => sum + section.numbers.length, 0), questions.length);
  // Sections follow the booklet order without overlap.
  assert.ok(Math.max(...sections[0].numbers) < Math.min(...sections[1].numbers));
  assert.ok(Math.max(...sections[1].numbers) < Math.min(...sections[2].numbers));
  const perfect = Object.fromEntries(questions.map(question => [question.number, question.answer]));
  const best = scoreTest(questions, perfect);
  assert.deepEqual([best.languageReading, best.listening, best.total, best.passed], [120, 60, 180, true]);
  assert.deepEqual(best.reference, {vocabulary:'A', grammar:'A'});
  const blank = scoreTest(questions, {});
  assert.equal(blank.total, 0);
  assert.equal(blank.passed, false);
  assert.equal(blank.sections.listening.unanswered, sections[2].numbers.length);
}
assert.equal(supportsTestMode(manifest('n4-paper-29-2021').questions), false, 'Papers sets have no listening section');

// Failing listening alone fails the test even with a high total.
const {questions} = manifest('jlpt-n4-2012');
const sections = buildTestSections(questions);
const listening = new Set(sections[2].numbers);
const noListening = Object.fromEntries(questions.filter(question => !listening.has(question.number)).map(question => [question.number, question.answer]));
const sectional = scoreTest(questions, noListening);
assert.equal(sectional.languageReading, 120);
assert.equal(sectional.listening, 0);
assert.equal(sectional.passed, false);

// The clock: begin, close early, close on time-out, finish.
let attempt = beginTestSection(newTestAttempt(), sections, 1000);
assert.equal(attempt.phase, 'running');
assert.equal(attempt.deadline, 1000 + 30 * 60000);
attempt = closeTestSection(attempt, sections, 1000 + 10 * 60000);
assert.deepEqual([attempt.phase, attempt.sectionIndex, attempt.used.vocabulary, attempt.closedByTime.vocabulary], ['intro', 1, 10 * 60000, false]);
attempt = beginTestSection(attempt, sections, 5000);
attempt = closeTestSection(attempt, sections, attempt.deadline + 99);
assert.deepEqual([attempt.used['grammar-reading'], attempt.closedByTime['grammar-reading']], [60 * 60000, true]);
attempt = closeTestSection(beginTestSection(attempt, sections, 0), sections, 1);
assert.equal(attempt.phase, 'done');
assert.equal(attempt.finishedAt, 1);

// Stored attempts are validated.
assert.equal(normalizeTestAttempt(null), null);
assert.equal(normalizeTestAttempt({version:1, phase:'nope', sectionIndex:0}), null);
assert.deepEqual(normalizeTestAttempt({...newTestAttempt(), answers:{1:2, 2:'x', 3:9}}).answers, {1:2});
assert.equal(normalizeTestAttempt({...newTestAttempt(), phase:'running', deadline:null}).phase, 'intro');

assert.deepEqual([referenceGrade(67, 100), referenceGrade(34, 100), referenceGrade(33, 100)], ['A', 'B', 'C']);
assert.deepEqual([formatClock(30 * 60000), formatClock(61001), formatClock(-5)], ['30:00', '1:02', '0:00']);
console.log('PASS: test mode sections, timing, and JLPT-style scoring.');
