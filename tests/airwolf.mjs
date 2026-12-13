import assert from 'node:assert/strict';
import { movePlayer, flightPlan, attackRun, BOSS_TIME, PACE } from '../dist/airwolf/pursuit.mjs';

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

const plan=flightPlan(1);
assert.deepEqual(plan.map(w=>w.at),plan.map(w=>w.at).sort((a,b)=>a-b));
assert.equal(plan.at(-1).kind,'boss');
assert.equal(plan.at(-1).at,BOSS_TIME);
assert.deepEqual(['radar','pilot'].map(k=>plan.filter(w=>w.kind===k).length),[3,3]);
assert.ok(flightPlan(2).length>plan.length);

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
console.log('PASS: fixed scroll, player bounds, controls, wave schedule and enemy maneuvers');
