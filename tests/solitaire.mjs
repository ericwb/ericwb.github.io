import assert from 'node:assert/strict';
import {newGame,valid,rank,suit,canMove,deal,move,undo,hint,targetFoundation,nextAutoFoundationMove,winTimeBonus,canRecycle,isStuck} from '../dist/solitaire/engine.mjs';
import {face} from '../dist/solitaire/cards.mjs';
for(const r of [2,3,4,5,6,7,8,9,10])assert.equal((face(r-1).match(/class="face-pip/g)||[]).length,r);
for(const r of [11,12,13])assert.match(face(r-1),/class="court-art"/);
assert.match(face(0),/class="ace-pip"/);
assert.match(face(13),/♥/);
for(const mode of [1,3])for(const seed of [1,21,999]){const g=newGame({draw:mode,seed});assert(valid(g));assert.deepEqual(g.tableau.map(p=>p.length),[1,2,3,4,5,6,7]);assert(g.tableau.every(p=>p.filter(c=>c.up).length===1));assert.equal(g.stock.length,24);const before=g.stock.length;deal(g);assert.equal(g.stock.length,before-mode);assert.equal(g.waste.length,mode);assert(valid(g));assert(undo(g));assert.equal(g.stock.length,24);assert.equal(g.waste.length,0);}
const g=newGame({seed:4});g.stock=[];g.waste=[];g.foundations=[[],[],[],[]];g.tableau=Array.from({length:7},()=>[]);
// Ace of hearts can begin its own foundation; moving a tableau card reveals the one below.
g.tableau[0]=[{id:24,up:false},{id:13,up:true}]; // Q♥ covered, A♥ visible
assert(canMove(g,{type:'tableau',index:0},1,{type:'foundation',index:1}));assert(!canMove(g,{type:'tableau',index:0},1,{type:'foundation',index:0}));
assert(targetFoundation(g,{type:'tableau',index:0},1));assert(g.tableau[0][0].up);assert.equal(g.score,15);assert(undo(g));assert.equal(g.tableau[0][0].up,false);assert.equal(g.score,0);
g.tableau[0]=[{id:13,up:true}];g.tableau[1]=[{id:14,up:true}];
assert(!targetFoundation(g,{type:'tableau',index:1},0),'Two cannot enter an empty foundation');
assert(targetFoundation(g,{type:'tableau',index:0},0),'Ace enters the foundation');
assert(targetFoundation(g,{type:'tableau',index:1},0),'Two follows Ace by suit');
assert.deepEqual(g.foundations[1],[13,14]);
g.waste=[15];
assert(targetFoundation(g,{type:'waste',index:0},0),'Top waste card follows into foundation');
assert.deepEqual(g.foundations[1],[13,14,15]);
// Tableau builds downward in alternating colors, and empty columns take Kings only.
g.tableau[0]=[{id:12,up:true}];g.tableau[1]=[{id:24,up:true}];g.tableau[2]=[]; // K♠, Q♥
assert(canMove(g,{type:'tableau',index:1},0,{type:'tableau',index:0}));assert(move(g,{type:'tableau',index:1},0,{type:'tableau',index:0}));assert.equal(g.tableau[0].length,2);assert(!canMove(g,{type:'tableau',index:0},1,{type:'tableau',index:2}));assert(canMove(g,{type:'tableau',index:0},0,{type:'tableau',index:2}));assert(undo(g));
const d=newGame({draw:3,seed:32});for(let i=0;i<8;i++)assert(deal(d));assert.equal(d.stock.length,0);assert.equal(d.waste.length,24);const first=d.waste[0];assert(deal(d));assert.equal(d.stock.length,24);assert.equal(d.passes,1);assert(deal(d));assert.equal(d.waste[0],first);assert(valid(d));
const w=newGame({seed:6});w.stock=[];w.waste=[];w.tableau=Array.from({length:7},()=>[]);w.foundations=Array.from({length:4},(_,si)=>Array.from({length:12},(_,r)=>si*13+r));for(let si=0;si<4;si++)w.tableau[si].push({id:si*13+12,up:true});assert(valid(w));for(let si=0;si<4;si++)assert(move(w,{type:'tableau',index:si},0,{type:'foundation',index:si}));assert(w.won);assert(w.foundations.every(p=>rank(p.at(-1))===13));assert.equal(suit(w.foundations[3].at(-1)),3);assert(undo(w));assert(!w.won);assert(valid(w));
assert(hint(newGame({seed:18})));console.log('PASS: deal-one/three, distinct shuffled cards, legal tableau/foundation moves, card reveals, recycling order, undo, hints and win.');
const auto=newGame({seed:7});auto.stock=[];auto.waste=[];auto.tableau=Array.from({length:7},()=>[]);auto.foundations=Array.from({length:4},(_,si)=>Array.from({length:12},(_,r)=>si*13+r));for(let si=0;si<4;si++)auto.tableau[si].push({id:si*13+12,up:true});
assert(valid(auto));
for(let i=0;i<4;i++){const next=nextAutoFoundationMove(auto);assert(next);assert(move(auto,next.from,next.index,next.to));}
assert(auto.won);assert.equal(nextAutoFoundationMove(auto),null);assert(valid(auto));
assert(undo(auto));assert(!auto.won);assert(nextAutoFoundationMove(auto));
auto.tableau[4].push({id:0,up:false});assert.equal(nextAutoFoundationMove(auto),null,'hidden cards prevent automatic finish');auto.tableau[4]=[];
auto.stock.push(0);assert.equal(nextAutoFoundationMove(auto),null,'stock must be cleared first');
console.log('PASS: auto finish follows legal foundation moves and waits for exposed cards and empty stock.');
assert(winTimeBonus(60)>winTimeBonus(300),'faster wins earn more points');
assert(winTimeBonus(300)>winTimeBonus(600),'time bonus continues to fall with longer play');
assert.equal(winTimeBonus(0),winTimeBonus(30),'near-instant wins have a capped bonus');
console.log('PASS: winning time bonus rewards faster games.');

// Vegas: draw one allows a single pass through the stock, draw three allows three.
const v1=newGame({seed:5,draw:1,vegas:true});for(let i=0;i<24;i++)assert(deal(v1));assert(!canRecycle(v1));assert(!deal(v1),'draw-one Vegas cannot recycle');
const v3=newGame({seed:5,draw:3,vegas:true});for(let pass=0;pass<3;pass++){for(let i=0;i<8;i++)assert(deal(v3));if(pass<2)assert(deal(v3),'draw-three Vegas recycles twice');}
assert(!deal(v3),'no fourth pass');assert.equal(v3.passes,2);
const free=newGame({seed:5,draw:1});for(let i=0;i<24;i++)deal(free);for(let i=0;i<5;i++){assert(deal(free));for(let k=0;k<24;k++)deal(free);}
console.log('PASS: Vegas stock pass limits.');
// Stuck: a fresh deal is never stuck; a table with nothing playable is.
for(const seed of [1,2,3,4,5])assert(!isStuck(newGame({seed})));
const st=newGame({seed:9});st.stock=[];st.waste=[];st.foundations=[[],[],[],[]];st.tableau=Array.from({length:7},()=>[]);
st.tableau[0]=[{id:0,up:false},{id:5,up:true}];st.tableau[1]=[{id:13,up:false},{id:31,up:true}];
assert(isStuck(st),'6♠ and 6♣ with nothing to play are stuck');
st.waste=[13+4];assert(!isStuck(st),'5♥ in the waste goes onto 6♠');
st.waste=[];st.stock=[12];assert(!isStuck(st),'a King still in the stock can reach an empty column');
console.log('PASS: stuck detection.');
