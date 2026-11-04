import assert from 'node:assert/strict';
import {normalizeBookJourney, nextBookNumber, recordBookAnswer, recordBookSkip, bookJourneyStats} from '../dist/japanese-n4/book-journey.mjs';

let journey = normalizeBookJourney(null);
for (let number = 1; number <= 500; number++) {
  assert.equal(nextBookNumber(journey), number, `question ${number} should be next in the first pass`);
  journey = recordBookAnswer(journey, number, ![1, 373, 500].includes(number));
}
assert.equal(bookJourneyStats(journey).seen, 500);
assert.deepEqual(journey.missed, [1, 373, 500]);
assert.equal(nextBookNumber(journey), 1, 'reviews should begin only after question 500');
journey = recordBookAnswer(journey, 1, false);
assert.deepEqual(journey.missed, [373, 500, 1], 'a missed review goes to the back of the queue');
journey = recordBookAnswer(journey, 373, true);
journey = recordBookAnswer(journey, 500, true);
journey = recordBookAnswer(journey, 1, true);
assert.equal(nextBookNumber(journey), null);
assert.equal(bookJourneyStats(journey).mastered, 500);
assert.equal(bookJourneyStats(journey).complete, true);
assert.deepEqual(normalizeBookJourney({nextNumber:99,missed:[1,1,100,-1,3]}), {nextNumber:99,missed:[1,3],skipped:[],queue:[1,3]});

let skipped = normalizeBookJourney(null, 4);
skipped = recordBookSkip(skipped, 1, 4);
assert.equal(nextBookNumber(skipped, 4), 2);
assert.equal(bookJourneyStats(skipped, 4).answered, 0, 'skipping must not count as an answer');
skipped = recordBookAnswer(skipped, 2, false, 4);
skipped = recordBookAnswer(skipped, 3, true, 4);
skipped = recordBookAnswer(skipped, 4, true, 4);
assert.deepEqual(skipped.queue, [1,2], 'skipped and missed questions return after the first pass');
assert.equal(bookJourneyStats(skipped, 4).skipped, 1);
skipped = recordBookSkip(skipped, 1, 4);
assert.deepEqual(skipped.queue, [2,1], 'skipping a review defers it behind other pending questions');
skipped = recordBookAnswer(skipped, 2, true, 4);
skipped = recordBookAnswer(skipped, 1, true, 4);
assert.equal(bookJourneyStats(skipped, 4).complete, true);
console.log('PASS: ordered book sequence, skipped questions, and delayed repeat-until-correct review.');
