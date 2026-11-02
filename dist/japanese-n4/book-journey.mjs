export const BOOK_TOTAL = 500;

export function normalizeBookJourney(raw, total = BOOK_TOTAL) {
  if (!raw || !Number.isInteger(raw.nextNumber) || raw.nextNumber < 1 || raw.nextNumber > total + 1 || !Array.isArray(raw.missed)) {
    return {nextNumber:1, missed:[]};
  }
  const seen = new Set();
  const missed = raw.missed.filter(number => {
    if (!Number.isInteger(number) || number < 1 || number >= raw.nextNumber || number > total || seen.has(number)) return false;
    seen.add(number);
    return true;
  });
  return {nextNumber:raw.nextNumber, missed};
}

export function nextBookNumber(journey, total = BOOK_TOTAL) {
  return journey.nextNumber <= total ? journey.nextNumber : journey.missed[0] ?? null;
}

export function recordBookAnswer(journey, number, correct, total = BOOK_TOTAL) {
  if (number !== nextBookNumber(journey, total)) throw Error('Book answer is out of sequence.');
  const next = {nextNumber:journey.nextNumber, missed:[...journey.missed]};
  if (next.nextNumber <= total) {
    next.nextNumber++;
    if (!correct) next.missed.push(number);
  } else {
    next.missed.shift();
    if (!correct) next.missed.push(number);
  }
  return next;
}

export function bookJourneyStats(journey, total = BOOK_TOTAL) {
  const seen = Math.min(total, journey.nextNumber - 1);
  return {seen, mastered:seen - journey.missed.length, remaining:journey.missed.length,
    firstPassComplete:seen === total, complete:seen === total && journey.missed.length === 0};
}
