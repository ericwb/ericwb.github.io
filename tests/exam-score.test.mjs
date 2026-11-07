import assert from 'node:assert/strict';
import {scoreN4Practice} from '../dist/japanese-n4/exam-score.mjs';

const questions = Array.from({length:69},(_,index)=>({number:index+1,category:'reading'}))
  .concat(Array.from({length:28},(_,index)=>({number:index+70,category:'listening'})));
const answers = Object.fromEntries(questions.map(question=>[question.number,false]));
for (let number=1;number<=37;number++) answers[number]=true;
for (let number=70;number<=78;number++) answers[number]=true;
let result=scoreN4Practice(questions,answers);
assert.equal(result.complete,true);
assert.equal(result.estimate.languageReading,64);
assert.equal(result.estimate.listening,19);
assert.equal(result.estimate.total,83);
assert.equal(result.estimate.meetsThresholds,false);
for (let number=38;number<=42;number++) answers[number]=true;
result=scoreN4Practice(questions,answers);
assert.equal(result.estimate.meetsThresholds,true);
delete answers[97];
result=scoreN4Practice(questions,answers);
assert.equal(result.complete,false);
assert.equal(result.estimate,null);
answers[97]=null;
result=scoreN4Practice(questions,answers);
assert.equal(result.sections.listening.skipped,1);
assert.equal(result.complete,true);
console.log('PASS N4 practice scoring and thresholds');
