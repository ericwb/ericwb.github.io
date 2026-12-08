import assert from 'node:assert/strict';

const elements = new Map();
function element(id) {
  const listeners = {};
  return {
    id, listeners, dataset: {}, innerHTML: '', textContent: '', hidden: false,
    disabled: false,
    addEventListener(type, listener) { listeners[type] = listener; },
    setAttribute() {},
    click() { listeners.click?.({ target: this }); },
  };
}
for (const id of ['best','score','moves','time','undo','hint','auto-finish','stock','waste','foundations','tableau','message','overlay-title','overlay-copy','start','overlay','mode','draw-one','draw-three','board','new-game','stage','actions','stats','deck-choices','record','scoring-choices','score-label'])
  elements.set(id, element(id));
const stage = elements.get('stage'), actions = elements.get('actions'), stats = elements.get('stats');
const actionsHome = { insertBefore(node) { node.parentNode = this; } };
const statsHome = { insertBefore(node) { node.parentNode = this; } };
actions.parentNode = actionsHome;
actions.nextSibling = {};
stats.parentNode = statsHome;
stats.nextSibling = {};
let fullscreen = false, fullscreenObserver;
stage.classList = { contains() { return fullscreen; } };
stage.append = (node) => { node.parentNode = stage; };
globalThis.MutationObserver = class {
  constructor(callback) { fullscreenObserver = callback; }
  observe() {}
};
globalThis.document = {
  getElementById(id) { return elements.get(id); },
  addEventListener() {},
};
globalThis.window = {};
globalThis.localStorage = { getItem(key) { return { 'solitaire-best-three': '1200', 'solitaire-stats': '{"fastest":222}', 'solitaire-score-version': '2' }[key] ?? null; }, setItem() {}, removeItem() {} };
globalThis.setInterval = () => 0;
const oldRandom = Math.random;
Math.random = () => 1 / 2 ** 32; // Seed 1 has A♦ face-up in column 2.
await import('../dist/solitaire/game.mjs');
assert.equal(elements.get('board').hidden, true, 'setup hides placeholder card positions');
assert.equal(elements.get('auto-finish').disabled, true, 'auto finish waits for a game');
assert.equal(elements.get('tableau').innerHTML, '');
assert.equal(elements.get('start').hidden, true, 'setup uses the illustrated draw buttons');
fullscreen = true;
fullscreenObserver();
assert.equal(actions.parentNode, stage, 'game actions must enter the fullscreen stage');
assert.equal(stats.parentNode, stage, 'score, time and moves must enter the fullscreen stage');
fullscreen = false;
fullscreenObserver();
assert.equal(actions.parentNode, actionsHome, 'game actions return below the stage');
assert.equal(stats.parentNode, statsHome, 'score, time and moves return to the normal heading');
assert.doesNotMatch(elements.get('waste').innerHTML, />WASTE</);
elements.get('draw-one').click();
Math.random = oldRandom;
assert.equal(elements.get('board').hidden, false, 'dealing reveals the actual table');
assert.equal(elements.get('auto-finish').disabled, true, 'auto finish waits for hidden cards and stock to clear');
assert.match(elements.get('stock').innerHTML, /--deck-depth:12px/);
assert.doesNotMatch(elements.get('waste').innerHTML, /deck-depth/);
assert.doesNotMatch(elements.get('waste').innerHTML, />WASTE</);
assert.match(elements.get('tableau').innerHTML, /aria-label="A♦"/);
assert.match(elements.get('tableau').innerHTML, /style="top:0px;z-index:1"[\s\S]*style="top:18px;z-index:2"/);
const card = () => ({
  dataset: { id: '39', type: 'tableau', pile: '1', index: '1' },
  getAttribute(name) { return name === 'aria-label' ? 'A♦' : null; },
  closest() { return this; },
});
const boardClick = elements.get('board').listeners.click;
boardClick({ target: card() });
assert.equal(elements.get('message').textContent, 'Selected A♦. Choose a destination.', 'one tap only selects');
assert.doesNotMatch(elements.get('foundations').innerHTML, /aria-label="A♦"/);
boardClick({ target: card() }); // A double tap sends the Ace to its foundation.
assert.match(elements.get('foundations').innerHTML, /aria-label="A♦"/);
assert.equal(elements.get('moves').textContent, 1);
assert.equal(elements.get('score').textContent, '15');
assert.equal(elements.get('best').textContent, 'BEST 3:42', 'the best shown is the fastest win time, not a score');
boardClick({ target: { dataset: { deal: '' }, closest() { return this; } } });
assert.match(elements.get('stock').innerHTML, /stock-count">23</);
assert.doesNotMatch(elements.get('waste').innerHTML, /deck-depth/);
boardClick({ target: { dataset: { deal: '' }, closest() { return this; } } });
assert.match(elements.get('waste').innerHTML, /--deck-depth:1px;--deck-side:1px/);
for (let i = 0; i < 21; i++)
  boardClick({ target: { dataset: { deal: '' }, closest() { return this; } } });
assert.match(elements.get('stock').innerHTML, /stock-count">1</);
assert.doesNotMatch(elements.get('stock').innerHTML, /deck-depth/);
assert.match(elements.get('waste').innerHTML, /--deck-depth:11px;--deck-side:3px/);
elements.get('new-game').click();
assert.equal(elements.get('board').hidden, true, 'new-game setup hides the previous layout');
assert.equal(elements.get('tableau').innerHTML, '');
assert.equal(elements.get('mode').hidden, false);
assert.equal(elements.get('start').hidden, true);
elements.get('draw-three').click();
assert.match(elements.get('stock').innerHTML, /stock-count">24</);
boardClick({ target: { dataset: { deal: '' }, closest() { return this; } } });
assert.match(elements.get('stock').innerHTML, /stock-count">21</);
assert.match(elements.get('waste').innerHTML, /--deck-depth:1px/);
const deckChoice = (deck) => ({ dataset: { deck }, closest() { return this; } });
assert.equal(stage.dataset.deck, 'classic', 'the classic deck is the default');
assert.match(elements.get('tableau').innerHTML, /class="card s\d/, 'cards carry their suit for deck colors');
let savedDeck;
globalThis.localStorage.setItem = (key, value) => { if (key === 'solitaire-deck') savedDeck = value; };
elements.get('deck-choices').listeners.click({ target: deckChoice('crimson') });
assert.equal(stage.dataset.deck, 'crimson');
assert.equal(savedDeck, 'crimson', 'the deck choice is remembered');
elements.get('deck-choices').listeners.click({ target: deckChoice('four-color') });
assert.equal(stage.dataset.deck, 'crimson', 'the retired four-color deck is ignored');
elements.get('deck-choices').listeners.click({ target: deckChoice('bogus') });
assert.equal(stage.dataset.deck, 'crimson', 'unknown decks are ignored');
elements.get('deck-choices').listeners.click({ target: deckChoice('deco') });
assert.equal(stage.dataset.deck, 'crimson', 'Deco stays locked below a best score of 1,500 (Crimson opens at 1,000)');
assert.match(elements.get('message').textContent, /1,500 or more in a Draw three game with standard scoring to unlock the Deco deck/);
elements.get('deck-choices').listeners.click({ target: deckChoice('gold') });
assert.equal(stage.dataset.deck, 'crimson', 'the Gold deck stays locked below a best score of 2,000');
assert.match(elements.get('message').textContent, /2,000 or more in a Draw three game with standard scoring to unlock the Gold deck/);
console.log('PASS: deck choice.');
console.log('PASS: illustrated draw rules, clean setup felt, fullscreen controls, foundation move and pile depth.');
const saved = {};
globalThis.localStorage.setItem = (key, value) => { saved[key] = value; };
const choice = (scoring) => ({ dataset: { scoring }, closest() { return this; } });
elements.get('scoring-choices').listeners.click({ target: choice('vegas') });
assert.equal(saved['solitaire-scoring'], 'vegas', 'the scoring choice is remembered');
elements.get('draw-one').click();
assert.equal(elements.get('score-label').textContent, 'BANK');
assert.equal(elements.get('score').textContent, '−$52', 'a Vegas deal costs $52 from the bank');
assert.equal(JSON.parse(saved['solitaire-vegas']).bank, -52);
boardClick({ target: { dataset: { deal: '' }, closest() { return this; } } });
let record = JSON.parse(saved['solitaire-stats']);
assert.equal(record.played, 3, 'games count as played from their first move or draw');
assert.equal(record.inProgress, true);
elements.get('new-game').click();
record = JSON.parse(saved['solitaire-stats']);
assert.equal(record.inProgress, false, 'leaving a game unfinished ends it');
assert.equal(record.streak, 0);
assert.match(elements.get('record').innerHTML, /<b>3<\/b> played/);
assert.match(elements.get('record').innerHTML, /−\$52<\/b> Vegas bank/);
elements.get('scoring-choices').listeners.click({ target: choice('standard') });
elements.get('draw-one').click();
assert.equal(elements.get('score-label').textContent, 'SCORE');
assert.equal(elements.get('score').textContent, '0', 'standard games do not touch the bank');
assert.equal(JSON.parse(saved['solitaire-vegas']).bank, -52);
console.log('PASS: stats record and Vegas bank.');
