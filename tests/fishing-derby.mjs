import assert from 'node:assert/strict';import {createGame,step,hookFish,landFish,snapLine,mouth,cpuInput,TUNA_WEIGHT,seabed,inWeeds,WEEDS,ROWS,SURFACE,GOAL,W,TROPHY_Y,TROPHY_WEIGHT}from'../dist/fishing-derby/model.mjs';
function quiet(){const g=createGame({mode:'local',seed:11});g.shark.x=-2000;for(const f of g.fish){f.state='waiting';f.wait=9999}return g}function ticks(g,n,input=[{},{}]){for(let i=0;i<n;i++)step(g,1/120,input)}
let g=createGame();assert.equal(g.fish.length,14);assert.deepEqual(g.fish.filter(f=>f.trophy).map(f=>[f.kind,f.weight]),[['marlin',10],['tuna',8]]);const regular=g.fish.filter(f=>!f.trophy);assert.equal(regular.length,12);assert.deepEqual([...new Set(regular.map(f=>f.row))],[0,1,2,3,4,5]);for(const f of regular)assert.equal(f.weight,f.row<2?2:f.row<4?4:6);assert.equal(GOAL,99);
g=quiet();ticks(g,1000,[{x:-1,y:1},{}]);assert.equal(g.players[0].x,g.players[0].minX);assert.equal(g.players[0].y,710);ticks(g,1000,[{x:1,y:-1},{}]);assert.equal(g.players[0].x,g.players[0].maxX);assert.equal(g.players[0].y,SURFACE+28);
for(const precise of [false,true]){g=quiet();g.precision=precise;const f=g.fish[0];Object.assign(f,{state:'free',x:300,y:ROWS[0],speed:0,phase:0});const m=mouth(f);Object.assign(g.players[0],{x:m.x+15,y:m.y});step(g,.001);assert.equal(g.players[0].fish,precise?null:f.id,'Bite handicap is wrong')}
g=quiet();const a=g.players[0],b=g.players[1],f0=g.fish[10],f1=g.fish[11];Object.assign(a,{x:300,y:650});Object.assign(b,{x:900,y:650});f0.state=f1.state='free';assert(hookFish(g,b,f1));assert(hookFish(g,a,f0));assert(!hookFish(g,a,f1));ticks(g,12,[{reel:true},{reel:true}]);assert(b.reeling&&a.reeling,'Both anglers must fast reel independently');ticks(g,12,[{reel:true},{}]);assert(a.reeling&&!b.reeling,'Reeling follows each angler\'s own button');assert.equal(a.score,0);assert(landFish(g,b));assert.equal(b.score,6);
g=quiet();const p=g.players[0],f=g.fish[4];Object.assign(p,{x:430,y:330});f.state='free';hookFish(g,p,f);Object.assign(g.shark,{x:f.x,y:f.y,state:'patrol',vx:0,targetV:0});step(g,.01);assert.equal(g.shark.state,'bite');ticks(g,30);assert.equal(p.fish,null);assert.equal(p.stolen,1);assert.equal(p.score,0);assert.equal(f.state,'eaten');

g=quiet();Object.assign(g.players[0],{x:400,y:650});g.fish[8].state='free';hookFish(g,g.players[0],g.fish[8]);Object.assign(g.shark,{x:g.fish[8].x,y:325,vx:0,targetV:0});ticks(g,20);assert.equal(g.shark.state,'patrol','Shark stole a deep fish');g.fish[9].state='free';hookFish(g,g.players[1],g.fish[9]);Object.assign(g.shark,{state:'bite',victim:0,age:.23});step(g,.001);assert.equal(g.players[0].fish,null);assert.equal(g.players[1].fish,9,'A steal must not disturb the other angler');assert.equal(g.players[0].score,0);
g=quiet();for(const f of g.fish){f.wait=.001;f.state='waiting'}step(g,.002);for(const f of g.fish.filter(f=>!f.trophy)){assert.equal(f.state,'free');assert.equal(f.x,f.origin>0?-70:W+70);assert.equal(f.dir,f.origin)}
g=quiet();g.players[0].score=94;g.fish[10].state='free';hookFish(g,g.players[0],g.fish[10]);landFish(g,g.players[0]);assert.equal(g.players[0].score,99);assert.equal(g.winner,0);assert.equal(g.state,'celebrating');g.players[1].score=98;g.fish[11].state='free';hookFish(g,g.players[1],g.fish[11]);assert.equal(landFish(g,g.players[1]),false,'Post-win catch changed the winner');assert.equal(g.winner,0);assert.equal(g.players[1].score,98);ticks(g,350);assert.equal(g.state,'over');const time=g.time;step(g,.04,[{x:1},{}]);assert.equal(g.time,time);
g=quiet();g.state='paused';const frozen=JSON.stringify(g.players);ticks(g,100);assert.equal(JSON.stringify(g.players),frozen);assert.equal(g.elapsed,0);
for(const difficulty of ['easy','normal','hard']){g=createGame({seed:42,difficulty});for(let i=0;i<120*600&&g.state==='playing';i++)step(g,1/120,[cpuInput(g,g.players[0],difficulty),{}]);assert(g.players.every(p=>p.caught>0),difficulty+' CPU failed to catch fish');assert.equal(g.state,'celebrating',difficulty+' derby never finished');console.log(`${difficulty}: ${Math.round(g.elapsed)}s, score ${g.players.map(p=>p.score).join('–')}, stolen ${g.players.map(p=>p.stolen).join('/')}`)}
console.log('PASS: six depth rows and weights, hook movement/bite precision, independent fast reeling, scoring, shark bite/no score, edge respawn, win/celebration, pause, and complete CPU derbies at every difficulty');

// Struggling must affect gameplay, remain attached, and still allow landing.
for(const weight of [2,4,6]){
 const q=quiet(),angler=q.players[0],fish=q.fish.find(f=>f.weight===weight);
 Object.assign(angler,{x:380,y:670});fish.state='free';hookFish(q,angler,fish);
 let min=angler.x,max=angler.x,slowest=Infinity,fastest=0,priorX=angler.x,sawLeft=false,sawRight=false,facing=new Set(),slack=false;
 for(let i=0;i<120*25&&angler.fish!==null;i++){
  if(angler.tension>.6)slack=true;else if(angler.tension<.25)slack=false;const y=angler.y;step(q,1/120,[{reel:!slack},{}]);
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
 assert.equal(angler.caught,1,'A struggling fish could not be landed');assert.equal(angler.score,weight);assert.equal(angler.snapped,0,'Easing off must protect the line');assert.deepEqual(angler.catches,[weight]);
}
console.log('PASS: hooked fish tug sideways, resist reeling in bursts, stay attached and land at every weight when the angler eases off');

// A seabed boot is a shared, scoreless catch that each angler reels independently.
{
 const q=quiet(),p=q.players[0],b=q.boot;
 Object.assign(p,{x:b.x,y:b.y-42});step(q,.001);assert(p.boot);assert.equal(b.state,'hooked');assert.equal(p.fish,null);
 const start=p.y;const fish=q.fish[0];fish.state='free';hookFish(q,q.players[1],fish);ticks(q,12,[{reel:true},{reel:true}]);assert(q.players[1].reeling,'A boot must not block the other angler\'s fast reel');ticks(q,108,[{reel:true},{}]);assert(p.y<start-80);assert.equal(p.score,0);
 for(let i=0;i<120*8&&p.boot;i++)step(q,1/120,[{reel:true},{}]);assert(!p.boot);assert.equal(p.caught,0);assert.equal(p.score,0);assert.equal(b.state,'tossed');
 ticks(q,120*24);assert.equal(b.state,'free');assert(b.x>=q.players[1].minX&&b.x<=q.players[1].maxX,'Boot must return on the other reachable side');
 Object.assign(q.players[1],{fish:null,x:b.x,y:b.y-42});step(q,.001);assert(q.players[1].boot,'Second player cannot snag the boot');const frozen=JSON.stringify(b);q.state='paused';ticks(q,20);assert.equal(JSON.stringify(b),frozen);
}
console.log('PASS: reachable seabed boot, snagging, slow haul, independent reeling, no score/catch credit, toss and alternating return, pause.');

// Line tension: reeling through runs strains the line; heavy fish snap a line that is never eased.
{
 const fight=(weight,seed,reel)=>{const q=quiet(),p=q.players[0],f=q.fish.find(f=>f.weight===weight);f.phase=seed;Object.assign(p,{x:300,y:670});f.state='free';hookFish(q,p,f);let peak=0;for(let i=0;i<120*30&&p.fish!==null;i++){step(q,1/120,[{reel:reel(p)},{}]);peak=Math.max(peak,p.tension)}return {q,p,f,peak}};
 for(let seed=0;seed<6;seed++){const {p,peak}=fight(2,seed,()=>true);assert.equal(p.caught,1,'Light fish should survive a held reel');assert(peak>0,'Reeling a run must build tension')}
 let snaps=0;for(let seed=0;seed<6;seed++){const {q,p,f}=fight(6,seed,()=>true);if(p.snapped){snaps++;assert.equal(p.fish,null);assert.equal(p.score,0);assert.equal(p.caught,0);assert.equal(p.tension,0);assert.equal(f.state==='fleeing'||f.state==='free'||f.state==='waiting',true,'Snapped fish must swim free')}}
 assert.equal(snaps,6,'Holding the reel through every run must snap a 6 lb line');
 const {p:idle}=fight(6,1,()=>false);assert.equal(idle.snapped,0,'Slack line never snaps');assert.equal(idle.tension<.05,true,'Tension relaxes without reeling');
 // A snapped fish bolts away, cannot be rehooked during its run, then swims normally.
 const q=quiet(),p=q.players[0],f=q.fish[4];f.state='free';Object.assign(p,{x:300,y:ROWS[2]});hookFish(q,p,f);assert(snapLine(q,p));assert.equal(f.state,'fleeing');assert.equal(p.snapped,1);assert(p.cooldown>0);const x=f.x;Object.assign(p,{cooldown:0});const m=mouth(f);Object.assign(p,{x:m.x,y:m.y});step(q,1/120);assert.equal(p.fish,null,'Fleeing fish must not be rehooked');assert(Math.abs(f.x-x)>1);for(let i=0;i<120&&f.state==='fleeing';i++)step(q,1/120,[{y:-1},{}]);assert(['free','waiting'].includes(f.state));
 // The CPU eases off (normal, hard) and the snapped counter reaches the result screen.
 const cpu=quiet();cpu.mode='cpu';cpu.difficulty='hard';const c=cpu.players[1],cf=cpu.fish.find(f=>f.weight===6&&!f.trophy);cf.state='free';Object.assign(c,{x:900,y:670});hookFish(cpu,c,cf);for(let i=0;i<120*30&&c.fish!==null;i++)step(cpu,1/120,[{},{}]);assert.equal(c.snapped,0,'Hard CPU must manage line tension');assert.equal(c.caught,1);
}
console.log('PASS: line tension builds while reeling through runs, light fish are forgiving, held reels snap heavy fish, slack relaxes, snapped fish flee unscored, hard CPU eases off');

// Trophy fish: rare, seabed lane, alternating random sides, 10 lb, long respawn.
{
 const q=quiet(),t=q.fish.find(f=>f.trophy);assert(createGame().fish.find(f=>f.trophy).state==='waiting','Trophy must start hidden');assert.equal(t.weight,TROPHY_WEIGHT);
 t.wait=.001;q.events=[];step(q,.002);assert.equal(t.state,'free');assert(q.events.some(e=>e.type==='trophy'),'Trophy arrival must be announced');assert.equal(t.y,TROPHY_Y);assert.equal(t.x,t.dir>0?-70:W+70);
 const p=q.players[0];t.x=300;t.dir=1;const m=mouth(t);Object.assign(p,{x:m.x,y:m.y});step(q,.001);assert.equal(p.fish,t.id,'Trophy fish must be reachable');assert(landFish(q,p));assert.equal(p.score,TROPHY_WEIGHT);assert.deepEqual(p.catches,[TROPHY_WEIGHT]);
 for(let i=0;i<200;i++)step(q,1/120);assert.equal(t.state,'waiting');assert(t.wait>=25,'Trophy respawn must be rare');
}
console.log('PASS: trophy fish starts hidden, announces arrival, swims the seabed lane, is reachable, scores 10 lb and respawns rarely');

// Weed beds: mirrored in each half, slow an unhooked hook and a hooked fish's ascent.
{
 assert.equal(WEEDS.length,2);assert.equal(WEEDS[0].x+WEEDS[0].w/2,W-(WEEDS[1].x+WEEDS[1].w/2),'Weed beds must mirror');
 const q=quiet(),p=q.players[0],bed=WEEDS[0];q.boot.state='waiting';q.boot.wait=9999;assert(inWeeds(bed.x+10,bed.top+20));assert(!inWeeds(bed.x+10,bed.top-20));
 Object.assign(p,{x:bed.x+20,y:690});let x=p.x;ticks(q,12,[{x:1},{}]);const slow=p.x-x;Object.assign(p,{x:250,y:690});x=p.x;ticks(q,12,[{x:1},{}]);const fast=p.x-x;assert(slow<fast*.6,'Weeds must slow the hook');
 const rise=(px)=>{const r=quiet(),a=r.players[0],f=r.fish[10];f.state='free';Object.assign(a,{x:px,y:680});hookFish(r,a,f);f.phase=Math.PI;f.age=0;a.tension=0;const y=a.y;ticks(r,12,[{},{}]);return y-a.y};
 assert(rise(bed.x+48)<rise(250),'Weeds must slow a hooked fish');
}
console.log('PASS: mirrored weed beds slow hook movement and hooked-fish ascent');

// Trophy fish take turns: the bluefin tuna waits while the marlin is out, and scores 8 lb.
{
 const q=quiet(),[marlin,tuna]=q.fish.filter(f=>f.trophy);marlin.wait=tuna.wait=.001;q.events=[];step(q,.002);
 assert.equal(q.fish.filter(f=>f.trophy&&f.state!=='waiting').length,1,'Only one trophy fish at a time');assert.equal(q.events.filter(e=>e.type==='trophy').length,1);
 const out=q.fish.find(f=>f.trophy&&f.state!=='waiting'),held=q.fish.find(f=>f.trophy&&f.state==='waiting');assert(held.wait>=6,'Second trophy must be postponed');
 out.state='waiting';out.wait=9999;held.wait=.001;q.events=[];step(q,.002);assert.equal(held.state,'free');assert.equal(q.events.find(e=>e.type==='trophy').kind,held.kind);
 const p=q.players[0];tuna.state='free';tuna.x=300;tuna.dir=1;tuna.y=TROPHY_Y;const m=mouth(tuna);Object.assign(p,{x:m.x,y:m.y,fish:null,cooldown:0});step(q,.001);assert.equal(p.fish,tuna.id,'Tuna must be hookable');assert(landFish(q,p));assert.equal(p.score,TUNA_WEIGHT);
 assert(q.events.some(e=>e.type==='land'&&e.kind==='tuna'));
}
console.log('PASS: marlin and bluefin tuna trophies take turns, announce their kind, are hookable and tuna scores 8 lb');

// The crab walks the seabed, pauses and turns, and can never be hooked.
{
 const q=quiet(),k=q.crab;assert(k);const x0=k.x;k.pause=0;k.dir=1;q.rng=()=>.99;ticks(q,120);assert(k.x>x0+20,'Crab must walk');
 for(let i=0;i<120*80;i++){step(q,1/120);assert(k.x>=60&&k.x<=W-60,'Crab stays on the seabed')}
 k.pause=2;const xp=k.x;ticks(q,60);assert.equal(k.x,xp,'Paused crab stands still');
 const p=q.players[0];k.pause=5;k.x=400;Object.assign(p,{x:k.x,y:seabed(k.x)-12,fish:null,boot:false,cooldown:0});q.boot.state='waiting';ticks(q,30,[{},{}]);assert.equal(p.fish,null);assert(!p.boot);assert.equal(p.score,0,'Crab cannot be caught');
 const frozen=JSON.stringify(k);q.state='paused';ticks(q,30);assert.equal(JSON.stringify(k),frozen,'Crab freezes when paused');
}
console.log('PASS: crab walks, stays on the seabed, pauses, freezes when paused and cannot be hooked');
