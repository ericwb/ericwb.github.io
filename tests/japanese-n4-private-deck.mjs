import assert from 'node:assert/strict';
import {parsePrivateDeck} from '../dist/japanese-n4/private-deck.mjs';

const pixels = new Uint8Array(120).fill(42);
const manifest = {
  format:'little-arcade-private-n4-deck', version:1,
  questions:[{id:'private-book-001', number:1, category:'kanji', choiceCount:4,
    answer:2, questionAsset:'q001', explanationAsset:'a001'}],
  assets:{q001:{offset:0,length:120}, a001:{offset:120,length:120}},
};
function archive(data) {
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const header = new Uint8Array(12);
  header.set(new TextEncoder().encode('N4DECK01'));
  new DataView(header.buffer).setUint32(8, encoded.length);
  return new Blob([header, encoded, pixels, pixels]);
}

const parsed = await parsePrivateDeck(archive(manifest));
assert.equal(parsed.manifest.questions[0].answer, 2);
assert.equal(parsed.payloadStart > 12, true);
await assert.rejects(parsePrivateDeck(new Blob(['not a book deck'])), /valid private deck/);
await assert.rejects(parsePrivateDeck(archive({...manifest, questions:[{...manifest.questions[0], answer:4}]})), /invalid question/);
await assert.rejects(parsePrivateDeck(archive({...manifest, assets:{...manifest.assets, a001:{offset:100000,length:120}}})), /invalid image/);
const reviewManifest = {
  ...manifest, version:2,
  questions:[{...manifest.questions[0], choiceCount:2, answer:1, answerAsset:'k001'}],
  assets:{...manifest.assets, k001:{offset:0,length:120}},
};
assert.equal((await parsePrivateDeck(archive(reviewManifest))).manifest.questions[0].answerAsset, 'k001');
await assert.rejects(parsePrivateDeck(archive({...reviewManifest, questions:[{...reviewManifest.questions[0], answerAsset:'missing'}]})), /invalid question/);
const rich = {translation:'What is the population of this town?', prompt:['この ', {ruby:'町',reading:'まち'}],
  sections:[{character:'町',lines:[[{strong:'まち：'},{ruby:'町',reading:'まち'}]]}]};
assert.equal((await parsePrivateDeck(archive({...manifest,version:3,questions:[{...manifest.questions[0],richAnswer:rich}]}))).manifest.questions[0].richAnswer.sections.length, 1);
assert.equal((await parsePrivateDeck(archive({...manifest,version:4,questions:[{...manifest.questions[0],richAnswer:rich}]}))).manifest.version, 4);
const brokenRich = {...rich, sections:[{character:'町', lines:[['valid', {ruby:'町'}]]}]};
await assert.rejects(parsePrivateDeck(archive({...manifest,version:3,questions:[{...manifest.questions[0],richAnswer:brokenRich}]})), /invalid question/);
const kanaRuby = {...rich, sections:[{character:'人',lines:[[{ruby:'男の人',reading:'おとこのひと'}]]}]};
await assert.rejects(parsePrivateDeck(archive({...manifest,version:3,questions:[{...manifest.questions[0],richAnswer:kanaRuby}]})), /invalid question/);
console.log('PASS: private book deck parsing, answer validation, and image bounds.');
