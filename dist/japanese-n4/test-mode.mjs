// Timed "real test" mode for the full JLPT N4 practice tests.
// Section times are the ones printed on the official 2012 and 2018 N4 test booklets.
export const TEST_SECTIONS = Object.freeze([
  {id:'vocabulary', title:'Language Knowledge (Vocabulary)', japanese:'言語知識（文字・語彙）', short:'Vocabulary', minutes:30, categories:['vocabulary']},
  {id:'grammar-reading', title:'Language Knowledge (Grammar) · Reading', japanese:'言語知識（文法）・読解', short:'Grammar · Reading', minutes:60, categories:['grammar','reading']},
  {id:'listening', title:'Listening', japanese:'聴解', short:'Listening', minutes:35, categories:['listening']},
]);
export const TEST_PASS_MARKS = Object.freeze({total:90, languageReading:38, listening:19});

export function buildTestSections(questions) {
  const ordered = [...questions].sort((a, b) => a.number - b.number);
  return TEST_SECTIONS.map(section => ({...section,
    numbers:ordered.filter(question => section.categories.includes(question.category)).map(question => question.number)}));
}

export function supportsTestMode(questions) {
  return buildTestSections(questions).every(section => section.numbers.length > 0);
}

export function newTestAttempt() {
  return {version:1, phase:'intro', sectionIndex:0, deadline:null, answers:{}, positions:{}, used:{}, closedByTime:{}, startedAt:null, finishedAt:null};
}

export function normalizeTestAttempt(raw, sectionCount = TEST_SECTIONS.length) {
  if (!raw || raw.version !== 1 || !['intro','running','done'].includes(raw.phase)
      || !Number.isInteger(raw.sectionIndex) || raw.sectionIndex < 0 || raw.sectionIndex > sectionCount) return null;
  const answers = {};
  for (const [number, choice] of Object.entries(raw.answers && typeof raw.answers === 'object' ? raw.answers : {}))
    if (Number.isInteger(choice) && choice >= 0 && choice < 4) answers[number] = choice;
  const attempt = {...newTestAttempt(), ...raw, answers,
    positions:raw.positions && typeof raw.positions === 'object' ? {...raw.positions} : {},
    used:raw.used && typeof raw.used === 'object' ? {...raw.used} : {},
    closedByTime:raw.closedByTime && typeof raw.closedByTime === 'object' ? {...raw.closedByTime} : {}};
  if (attempt.phase === 'running' && !Number.isFinite(attempt.deadline)) attempt.phase = 'intro';
  if (attempt.phase !== 'done' && attempt.sectionIndex >= sectionCount) attempt.phase = 'done';
  return attempt;
}

export function beginTestSection(attempt, sections, now = Date.now()) {
  const section = sections[attempt.sectionIndex];
  return {...attempt, phase:'running', deadline:now + section.minutes * 60000, startedAt:attempt.startedAt ?? now};
}

// Close the running section (by choice or because time ran out) and move to the next one.
export function closeTestSection(attempt, sections, now = Date.now()) {
  const section = sections[attempt.sectionIndex];
  const limit = section.minutes * 60000;
  const remaining = Math.max(0, attempt.deadline - now);
  const sectionIndex = attempt.sectionIndex + 1;
  const done = sectionIndex >= sections.length;
  return {...attempt, sectionIndex, phase:done ? 'done' : 'intro', deadline:null,
    used:{...attempt.used, [section.id]:limit - remaining},
    closedByTime:{...attempt.closedByTime, [section.id]:remaining === 0},
    finishedAt:done ? now : attempt.finishedAt};
}

// JLPT reference information: A = 67% or more correct, B = 34% to under 67%, C = under 34%.
export function referenceGrade(correct, total) {
  if (!total) return '—';
  const rate = correct / total;
  return rate >= 0.67 ? 'A' : rate >= 0.34 ? 'B' : 'C';
}

export function scoreTest(questions, answers) {
  const byCategory = {vocabulary:{correct:0,total:0}, grammar:{correct:0,total:0}, reading:{correct:0,total:0}, listening:{correct:0,total:0}};
  const sections = Object.fromEntries(TEST_SECTIONS.map(section => [section.id, {correct:0,total:0,unanswered:0,missed:[]}]));
  for (const question of questions) {
    const section = TEST_SECTIONS.find(item => item.categories.includes(question.category));
    if (!section) continue;
    const result = sections[section.id];
    const choice = answers[question.number];
    const correct = choice === question.answer;
    result.total++;
    byCategory[question.category].total++;
    if (correct) {result.correct++; byCategory[question.category].correct++;}
    else if (Number.isInteger(choice)) result.missed.push(question.number);
    else result.unanswered++;
  }
  const languageCorrect = sections.vocabulary.correct + sections['grammar-reading'].correct;
  const languageTotal = sections.vocabulary.total + sections['grammar-reading'].total;
  const languageReading = languageTotal ? Math.round(120 * languageCorrect / languageTotal) : 0;
  const listening = sections.listening.total ? Math.round(60 * sections.listening.correct / sections.listening.total) : 0;
  const total = languageReading + listening;
  return {sections, byCategory, languageReading, listening, total,
    reference:{vocabulary:referenceGrade(byCategory.vocabulary.correct, byCategory.vocabulary.total),
      grammar:referenceGrade(byCategory.grammar.correct, byCategory.grammar.total)},
    sectionPass:{languageReading:languageReading >= TEST_PASS_MARKS.languageReading, listening:listening >= TEST_PASS_MARKS.listening},
    passed:total >= TEST_PASS_MARKS.total && languageReading >= TEST_PASS_MARKS.languageReading && listening >= TEST_PASS_MARKS.listening};
}

export function formatClock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
