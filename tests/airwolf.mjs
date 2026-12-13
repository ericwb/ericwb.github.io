import assert from 'node:assert/strict';
import { movePlayer, flightPlan, attackRun, PACE } from '../dist/airwolf/pursuit.mjs';

import { stages, river, road, canyon, groundLane, tile, dodgeGap, volley, reload, collect } from '../dist/airwolf/stages.mjs';

const p={offset:0,lane:0,advance:0,vLane:0,altitude:3.2};
const dt=1/60;
let scroll=0;
function hold(...codes){
  const keys=new Set(codes);
  for(let i=0;i<180;i++){
    scroll+=PACE*dt;
    movePlayer(p,keys,dt,scroll,16);
    assert.ok(Math.abs(p.lane)<=16 && p.offset>=-2 && p.offset<=22);
    assert.equal(p.progress,scroll+p.offset);
  }
}
hold();
assert.equal(p.progress,scroll);
hold('KeyW','KeyD','ShiftLeft');
assert.deepEqual([p.offset,p.lane],[22,16]);
hold('ArrowDown','KeyQ');
assert.deepEqual([p.offset,p.lane],[-2,-16]);
const atRear=p.progress;
hold('KeyS');
assert.ok(Math.abs(p.progress-atRear-3*PACE)<.001,'scroll continues against the rear boundary');
hold('KeyR','KeyE');
assert.deepEqual([p.altitude,p.lane],[8,16]);
hold('KeyF');
assert.equal(p.altitude,2);

for(const [index,route] of stages.entries()){
  const level=index+1,plan=flightPlan(level);
  assert.deepEqual(plan.map(w=>w.at),plan.map(w=>w.at).sort((a,b)=>a-b));
  assert.equal(plan.at(-1).kind,'boss');
  assert.equal(plan.at(-1).at,route.duration);
  assert.ok(route.duration>100);
  for(const kind of ['radar','pilot','gun','rocket'])assert.equal(plan.filter(w=>w.kind===kind).length,3);
}
assert.equal(stages[1].name,'Canyon Run');
assert.ok(flightPlan(2).length>flightPlan(1).length);

// Test every quarter unit through a terrain tile, including the seam. A
// different viewport height shifts all spawns relative to the river.
for(let at=0;at<tile;at+=.25){
  assert.ok(road(at)<river(at)-6);
  for(const radius of [1.65,2.55]){
    const west=groundLane(1,at,20,radius);
    for(let y=-radius;y<=radius;y+=.25)
      assert.ok(west+radius<=river(at+y)-3.6+.001,'pad must clear the riverbank');
    const left=groundLane(2,at,-20,radius),right=groundLane(2,at,20,radius);
    assert.ok(left<right);
    for(let y=-radius;y<=radius;y+=.25){
      const walls=canyon(at+y);
      assert.ok(left-radius>walls.left&&right+radius<walls.right);
    }
  }
  for(const width of [12.8,17,22]){
    for(const lane of [-width,0,width]){
      const gap=dodgeGap(2,width,at,lane);
      assert.ok(gap>canyon(at).left+1.4 && gap<canyon(at).right-1.4 && Math.abs(gap)<width);
    }
  }
}

const pilot={gun:0,rocket:0,hp:100};
assert.deepEqual(volley(0,-1),[-1]);
for(const tier of [1,2]){
  collect(pilot,'gun');
  collect(pilot,'rocket');
  assert.equal(volley(pilot.gun,1).length,tier+1);
  assert.ok(reload[pilot.rocket]<reload[tier-1]);
}
collect(pilot,'gun');
assert.equal(pilot.gun,2);
assert.equal(pilot.hp,120);
function run(kind,slot,lane,target,seconds,hit=false){
  const unit={kind,slot,lane,age:0,offset:41,hit};
  for(let i=0;i<seconds*60;i++){
    unit.age+=dt;
    attackRun(unit,target,16,dt);
    assert.ok(Number.isFinite(unit.lane+unit.offset));
  }
  return unit;
}
const still={lane:0,vLane:0};
assert.ok(run('dart',1,6,still,1).lane>6,'formation opens');
assert.ok(run('dart',1,6,still,3).lane<0,'wing crosses after opening');
assert.ok(run('sweeper',-1,-23,still,3).lane>0,'flank attack');
const hunter=run('hunter',1,11,{lane:-3,vLane:10},3.5);
assert.ok(hunter.dive>-3 && hunter.vy<0,'hunter commits to predicted lane');
assert.ok(run('hunter',1,11,still,1,true).evaded);
console.log('PASS: fixed scroll, player bounds, controls, campaign schedules, terrain clearance, upgrades and enemy maneuvers');
