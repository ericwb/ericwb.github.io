export const BOOK_TOTAL = 500;

export function normalizeBookJourney(raw, total = BOOK_TOTAL) {
  if (!raw || !Number.isInteger(raw.nextNumber) || raw.nextNumber < 1 || raw.nextNumber > total + 1 || !Array.isArray(raw.missed)) {
    return {nextNumber:1, missed:[], skipped:[], queue:[]};
  }
  const seen = new Set();
  const missed = raw.missed.filter(number => {
    if (!Number.isInteger(number) || number < 1 || number >= raw.nextNumber || number > total || seen.has(number)) return false;
    seen.add(number);
    return true;
  });
  const skipped = (Array.isArray(raw.skipped) ? raw.skipped : []).filter(number => {
    if (!Number.isInteger(number) || number < 1 || number >= raw.nextNumber || number > total || seen.has(number)) return false;
    seen.add(number);
    return true;
  });
  const pending = new Set([...missed, ...skipped]);
  const queued = new Set();
  const queue = (Array.isArray(raw.queue) ? raw.queue : missed).filter(number => {
    if (!pending.has(number) || queued.has(number)) return false;
    queued.add(number);
    return true;
  });
  for (const number of [...missed, ...skipped]) if (!queued.has(number)) queue.push(number);
  return {nextNumber:raw.nextNumber, missed, skipped, queue};
}

export function nextBookNumber(journey, total = BOOK_TOTAL) {
  return journey.nextNumber <= total ? journey.nextNumber : journey.queue[0] ?? null;
}

export function recordBookAnswer(journey, number, correct, total = BOOK_TOTAL) {
  if (number !== nextBookNumber(journey, total)) throw Error('Book answer is out of sequence.');
  const next = {nextNumber:journey.nextNumber, missed:[...journey.missed], skipped:[...journey.skipped], queue:[...journey.queue]};
  if (next.nextNumber <= total) {
    next.nextNumber++;
    if (!correct) {next.missed.push(number); next.queue.push(number);}
  } else {
    next.queue.shift();
    next.missed = next.missed.filter(item => item !== number);
    next.skipped = next.skipped.filter(item => item !== number);
    if (!correct) {next.missed.push(number); next.queue.push(number);}
  }
  return next;
}

export function recordBookSkip(journey, number, total = BOOK_TOTAL) {
  if (number !== nextBookNumber(journey, total)) throw Error('Book skip is out of sequence.');
  const next = {nextNumber:journey.nextNumber, missed:[...journey.missed], skipped:[...journey.skipped], queue:[...journey.queue]};
  if (next.nextNumber <= total) {
    next.nextNumber++;
    next.skipped.push(number);
    next.queue.push(number);
  } else {
    next.queue.shift();
    next.queue.push(number);
  }
  return next;
}

export function bookJourneyStats(journey, total = BOOK_TOTAL) {
  const seen = Math.min(total, journey.nextNumber - 1);
  const skipped = journey.skipped.length;
  const missed = journey.missed.length;
  const remaining = journey.queue.length;
  return {seen, answered:seen - skipped, mastered:seen - remaining, remaining, skipped, missed,
    firstPassComplete:seen === total, complete:seen === total && remaining === 0};
}
