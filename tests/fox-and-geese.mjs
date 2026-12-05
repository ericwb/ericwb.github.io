import assert from 'node:assert/strict';
import {points, neighbors, opening, moves, play, outcome, computerMove, row} from '../dist/fox-and-geese/model.mjs';

assert.equal(points.length, 33);
for (const size of [15, 17]) {
  const initial = opening(size);
  assert.equal(initial.geese.length, size);
  assert.equal(new Set(initial.geese).size, size);
  assert(!initial.geese.includes(initial.fox));
  assert.equal(initial.turn, size === 15 ? 'geese' : 'fox');
  const legal = moves({...initial, turn:'geese'});
  assert(legal.every(m => row(m.to) <= row(m.from) && neighbors.get(m.from).includes(m.to)));
  assert(!neighbors.get(17).includes(23), 'no diagonal on an unmarked intersection');
  assert(neighbors.get(24).includes(16));
  const first = computerMove(initial);
  assert(moves(initial).some(m => JSON.stringify(first) === JSON.stringify(m)));
}
const hunt = {...opening(17), turn:'fox', fox:14, geese:[15,17,30,31,32]};
function jump(s, to) {
  const move = moves(s).find(m => m.to === to && m.capture !== undefined);
  assert(move);
  return play(s, move);
}
assert(moves(hunt).some(m => m.capture === undefined), 'captures are optional');
const chain = jump(hunt,16);
assert.equal(chain.geese.length, 4);
assert.deepEqual(moves(chain), [{from:16,to:18,capture:17},{end:true}]);
assert.equal(play(chain,{end:true}).turn,'geese');
assert.equal(jump(chain,18).turn,'geese');
assert.equal(jump({...hunt,size:15},16).turn,'geese');
assert.equal(outcome({...opening(),turn:'fox',fox:2,geese:[3,4,9,10,16,18]}),'Fox trapped');
assert.equal(outcome({...opening(),geese:[2,3,4]}),'Flock blocked');
assert.equal(outcome({...hunt,geese:[15,17]}),'Flock reduced to two');
assert.equal(outcome({...hunt,fox:45}),'Fox escaped');
assert.equal(outcome({...hunt,fox:45,geese:[44,17,30]}),'');
assert.equal(outcome({...hunt,fox:45,size:15}),'');
console.log('PASS: opening positions, board paths, capture choices, consecutive jumps and win conditions');
