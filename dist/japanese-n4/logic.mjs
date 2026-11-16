export const CATEGORIES = ['kanji', 'vocabulary', 'synonyms', 'grammar', 'reading', 'listening'];

export function normalizeQuestion(raw, fallbackId) {
  if (!raw || typeof raw !== 'object') throw Error('Each question must be an object.');
  const category = String(raw.category ?? '').toLowerCase().trim();
  if (!CATEGORIES.includes(category)) throw Error('Category must be kanji, vocabulary, synonyms, grammar, reading, or listening.');
  const prompt = String(raw.prompt ?? '').trim();
  const choices = raw.choices;
  const answer = Number(raw.answer);
  const explanation = String(raw.explanation ?? '').trim();
  if (!prompt || prompt.length > 500) throw Error('Add a question prompt (up to 500 characters).');
  if (!Array.isArray(choices) || choices.length !== 4 || choices.some(v => !String(v).trim() || String(v).length > 200))
    throw Error('Provide exactly four nonempty choices (up to 200 characters each).');
  if (new Set(choices.map(v => String(v).trim())).size !== 4) throw Error('Choices must be different.');
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) throw Error('The correct answer must be 0, 1, 2, or 3.');
  if (!explanation || explanation.length > 1000) throw Error('Add an explanation (up to 1,000 characters).');
  const passage = String(raw.passage ?? '').trim();
  const audioText = String(raw.audioText ?? '').trim();
  const audioUrl = String(raw.audioUrl ?? '').trim();
  const id = String(raw.id ?? fallbackId ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw Error('Question ID must contain only letters, numbers, hyphens, or underscores.');
  if (passage.length > 1200 || audioText.length > 600 || audioUrl.length > 500) throw Error('Passage or audio field is too long.');
  if (category === 'reading' && !passage) throw Error('Reading questions need a passage.');
  if (category === 'listening' && !audioText && !audioUrl) throw Error('Listening questions need spoken text or an audio URL.');
  if (audioUrl) {
    let url;
    try { url = new URL(audioUrl, 'https://example.invalid/'); } catch { throw Error('Audio URL is invalid.'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw Error('Audio URL must use HTTP or HTTPS.');
  }
  return {
    id,
    category, prompt, passage, audioText, audioUrl,
    choices: choices.map(v => String(v).trim()), answer, explanation,
  };
}

export function nextQuestion(questions, category, progress, turn, previousId, random = Math.random) {
  let pool = questions.filter(q => category === 'all' || q.category === category);
  if (!pool.length) return null;
  if (pool.length > 1) pool = pool.filter(q => q.id !== previousId);
  const pick = list => list[Math.floor(random() * list.length)];
  const missed = pool.filter(q => progress[q.id]?.lapses > 0 && progress[q.id].dueAt <= turn);
  if (missed.length) {
    const earliest = Math.min(...missed.map(q => progress[q.id].dueAt));
    return pick(missed.filter(q => progress[q.id].dueAt === earliest));
  }
  const newCards = pool.filter(q => !progress[q.id]);
  if (newCards.length) return pick(newCards);
  const due = pool.filter(q => progress[q.id].dueAt <= turn);
  if (due.length) return pick(due);
  const earliest = Math.min(...pool.map(q => progress[q.id].dueAt));
  return pick(pool.filter(q => progress[q.id].dueAt === earliest));
}

export function recordAnswer(progress, id, correct, turn) {
  const prior = progress[id] ?? {seen: 0, correct: 0, streak: 0, lapses: 0, dueAt: 0};
  const streak = correct ? prior.streak + 1 : 0;
  const next = {
    seen: prior.seen + 1,
    correct: prior.correct + Number(correct),
    streak,
    lapses: prior.lapses + Number(!correct),
    dueAt: turn + (correct ? Math.min(80, 5 * 2 ** (streak - 1)) : 3),
  };
  progress[id] = next;
  return next;
}
