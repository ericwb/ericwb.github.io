import assert from 'node:assert/strict';import {createGame,step,hookFish,landFish,priority,mouth,cpuInput,ROWS,SURFACE,GOAL,W}from'../dist/fishing-derby/model.mjs';
function quiet(){const g=createGame({mode:'local',seed:11});g.shark.x=-2000;for(const f of g.fish){f.state='waiting';f.wait=9999}return g}function ticks(g,n,input=[{},{}]){for(let i=0;i<n;i++)step(g,1/120,input)}
let g=createGame();assert.equal(g.fish.length,12);assert.deepEqual([...new Set(g.fish.map(f=>f.row))],[0,1,2,3,4,5]);for(const f of g.fish)assert.equal(f.weight,f.row<2?2:f.row<4?4:6);assert.equal(GOAL,99);
g=quiet();ticks(g,1000,[{x:-1,y:1},{}]);assert.equal(g.players[0].x,g.players[0].minX);assert.equal(g.players[0].y,710);ticks(g,1000,[{x:1,y:-1},{}]);assert.equal(g.players[0].x,g.players[0].maxX);assert.equal(g.players[0].y,SURFACE+28);
for(const precise of [false,true]){g=quiet();g.precision=precise;const f=g.fish[0];Object.assign(f,{state:'free',x:300,y:ROWS[0],speed:0,phase:0});const m=mouth(f);Object.assign(g.players[0],{x:m.x+15,y:m.y});step(g,.001);assert.equal(g.players[0].fish,precise?null:f.id,'Bite handicap is wrong')}
g=quiet();const a=g.players[0],b=g.players[1],f0=g.fish[10],f1=g.fish[11];Object.assign(a,{x:300,y:650});Object.assign(b,{x:900,y:650});f0.state=f1.state='free';assert(hookFish(g,b,f1));assert(hookFish(g,a,f0));assert(!hookFish(g,a,f1));assert.equal(priority(g),b);ticks(g,12,[{reel:true},{reel:true}]);assert(b.reeling,'First hook lost reel priority');assert(!a.reeling,'Second hook incorrectly got fast reeling');assert.equal(a.score,0);assert(landFish(g,b));assert.equal(b.score,6);assert.equal(priority(g),a);const y=a.y;ticks(g,12,[{reel:true},{}]);assert(a.reeling,'Reel priority did not transfer after landing');
g=quiet();const p=g.players[0],f=g.fish[4];Object.assign(p,{x:430,y:330});f.state='free';hookFish(g,p,f);Object.assign(g.shark,{x:f.x,y:f.y,state:'patrol',vx:0,targetV:0});step(g,.01);assert.equal(g.shark.state,'bite');ticks(g,30);assert.equal(p.fish,null);assert.equal(p.stolen,1);assert.equal(p.score,0);assert.equal(f.state,'eaten');

g=quiet();Object.assign(g.players[0],{x:400,y:650});g.fish[8].state='free';hookFish(g,g.players[0],g.fish[8]);Object.assign(g.shark,{x:g.fish[8].x,y:325,vx:0,targetV:0});ticks(g,20);assert.equal(g.shark.state,'patrol','Shark stole a deep fish');g.fish[9].state='free';hookFish(g,g.players[1],g.fish[9]);Object.assign(g.shark,{state:'bite',victim:0,age:.23});step(g,.001);assert.equal(priority(g),g.players[1],'Reel priority did not transfer after a shark steal');assert.equal(g.players[0].score,0);
g=quiet();for(const f of g.fish){f.wait=.001;f.state='waiting'}step(g,.002);for(const f of g.fish){assert.equal(f.state,'free');assert.equal(f.x,f.origin>0?-70:W+70);assert.equal(f.dir,f.origin)}
g=quiet();g.players[0].score=94;g.fish[10].state='free';hookFish(g,g.players[0],g.fish[10]);landFish(g,g.players[0]);assert.equal(g.players[0].score,99);assert.equal(g.winner,0);assert.equal(g.state,'celebrating');g.players[1].score=98;g.fish[11].state='free';hookFish(g,g.players[1],g.fish[11]);assert.equal(landFish(g,g.players[1]),false,'Post-win catch changed the winner');assert.equal(g.winner,0);assert.equal(g.players[1].score,98);ticks(g,350);assert.equal(g.state,'over');const time=g.time;step(g,.04,[{x:1},{}]);assert.equal(g.time,time);
g=quiet();g.state='paused';const frozen=JSON.stringify(g.players);ticks(g,100);assert.equal(JSON.stringify(g.players),frozen);assert.equal(g.elapsed,0);
for(const difficulty of ['easy','normal','hard']){g=createGame({seed:42,difficulty});for(let i=0;i<120*600&&g.state==='playing';i++)step(g,1/120,[cpuInput(g,g.players[0],difficulty),{}]);assert(g.players.every(p=>p.caught>0),difficulty+' CPU failed to catch fish');assert.equal(g.state,'celebrating',difficulty+' derby never finished');console.log(`${difficulty}: ${Math.round(g.elapsed)}s, score ${g.players.map(p=>p.score).join('–')}, stolen ${g.players.map(p=>p.stolen).join('/')}`)}
console.log('PASS: six depth rows and weights, hook movement/bite precision, first-hook reel priority, scoring and transfer, shark bite/no score, edge respawn, win/celebration, pause, and complete CPU derbies at every difficulty');

// Struggling must affect gameplay, remain attached, and still allow landing.
for(const weight of [2,4,6]){
 const q=quiet(),angler=q.players[0],fish=q.fish.find(f=>f.weight===weight);
 Object.assign(angler,{x:380,y:670});fish.state='free';hookFish(q,angler,fish);
 let min=angler.x,max=angler.x,slowest=Infinity,fastest=0,priorX=angler.x,sawLeft=false,sawRight=false,facing=new Set();
 for(let i=0;i<120*25&&angler.fish!==null;i++){
  const y=angler.y;step(q,1/120,[{reel:true},{}]);
  if(angler.fish===null)break;
  const rise=(y-angler.y)*120;slowest=Math.min(slowest,rise);fastest=Math.max(fastest,rise);
  min=Math.min(min,angler.x);max=Math.max(max,angler.x);sawLeft ||= angler.x<priorX;sawRight ||= angler.x>priorX;priorX=angler.x;
  assert(Math.hypot(fish.x-angler.x,fish.y-angler.y)<fish.length,'Fish detached from hook');
  facing.add(fish.dir);assert(Math.abs(fish.angle)<.15,'Struggling fish must swim horizontally');
  const tug=Math.sin(fish.age*3.8+fish.phase)*(240+fish.weight*30)*fish.struggle;
  if(Math.abs(tug)>8)assert.equal(fish.dir,Math.sign(tug),'Fish must face its swimming direction');
 }
 assert.equal(facing.size,2,'Hooked fish must turn to swim both ways');
 assert(max-min>80&&sawLeft&&sawRight,'Hooked fish must visibly tug in both directions');
 assert(fastest-slowest>100&&slowest<-30,'Strong fish runs must take line back against the reel');
 assert.equal(angler.caught,1,'A struggling fish could not be landed');assert.equal(angler.score,weight);
}
console.log('PASS: hooked fish tug sideways, resist reeling in bursts, stay attached and land at every weight');

// A lakebed boot is a shared, scoreless catch, with normal first-hook reel priority.
{
 const q=quiet(),p=q.players[0],b=q.boot;
 Object.assign(p,{x:b.x,y:b.y-42});step(q,.001);assert(p.boot);assert.equal(b.state,'hooked');assert.equal(p.fish,null);assert.equal(priority(q),p);
 const start=p.y;const fish=q.fish[0];fish.state='free';hookFish(q,q.players[1],fish);ticks(q,120,[{reel:true},{reel:true}]);assert(p.y<start-80);assert(!q.players[1].reeling,'A boot must retain first-hook reel priority');assert.equal(p.score,0);
 for(let i=0;i<120*8&&p.boot;i++)step(q,1/120,[{reel:true},{}]);assert(!p.boot);assert.equal(p.caught,0);assert.equal(p.score,0);assert.equal(b.state,'tossed');assert.equal(priority(q),q.players[1]);
 ticks(q,120*24);assert.equal(b.state,'free');assert(b.x>=q.players[1].minX&&b.x<=q.players[1].maxX,'Boot must return on the other reachable side');
 Object.assign(q.players[1],{fish:null,x:b.x,y:b.y-42});step(q,.001);assert(q.players[1].boot,'Second player cannot snag the boot');const frozen=JSON.stringify(b);q.state='paused';ticks(q,20);assert.equal(JSON.stringify(b),frozen);
}
console.log('PASS: reachable lakebed boot, snagging, slow haul, shared reel priority, no score/catch credit, toss and alternating return, pause.');
