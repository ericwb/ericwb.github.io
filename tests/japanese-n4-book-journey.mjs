import assert from 'node:assert/strict';
import {normalizeBookJourney, nextBookNumber, recordBookAnswer, bookJourneyStats} from '../dist/japanese-n4/book-journey.mjs';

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
assert.deepEqual(normalizeBookJourney({nextNumber:99,missed:[1,1,100,-1,3]}), {nextNumber:99,missed:[1,3]});
console.log('PASS: ordered 1–500 book sequence and delayed repeat-until-correct review.');
