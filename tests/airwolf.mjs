import assert from 'node:assert/strict';
import { patrol, pursue } from '../dist/airwolf/pursuit.mjs';

const player=()=>({lane:0,progress:40,vLane:0,vProgress:0,altitude:3,yaw:0});
const enemy=()=>({lane:0,progress:54,altitude:4,side:1,hp:5});
const dt=1/60;

for(const ace of [false,true]){
  const p=player(), d={...enemy(),ace};
  p.vLane=6;
  for(let i=0;i<120&&!d.warning;i++)assert.equal(pursue(d,p,[d],dt),false);
  assert.ok(d.warning && d.aimX>p.lane,'cut off lateral travel');
  const committed=[d.aimX,d.aimZ,d.aimAlt];
  p.vLane=-12;
  p.altitude=6;
  let shots=0;
  for(let i=0;i<120&&!d.passes;i++){
    p.lane=Math.max(-16,p.lane+p.vLane*dt);
    if(pursue(d,p,[d],dt))shots++;
    assert.deepEqual([d.aimX,d.aimZ,d.aimAlt],committed,'a dodge must clear the telegraphed burst');
  }
  assert.equal(shots,ace?6:3);
  assert.equal(d.mode,'break');
  assert.equal(d.side,-1);
  for(let i=0;i<240&&!d.warning;i++)pursue(d,p,[d],dt);
  assert.ok(d.warning,'another attack after a breakaway');
}

const damaged={...enemy(),hit:true};
pursue(damaged,player(),[damaged],dt);
assert.equal(damaged.mode,'evade');
const guard={...enemy(),raider:true};
const truck={lane:-8,progress:44,vLane:.69,vProgress:2.6};
for(let i=0;i<180&&!guard.warning;i++){
  truck.progress+=truck.vProgress*dt;
  truck.lane+=truck.vLane*dt;
  pursue(guard,truck,[guard],dt);
}
assert.ok(guard.aimZ>truck.progress+2 && guard.aimX>truck.lane,'lead the moving truck through the warning');
const unit={lane:-9,origin:40,progress:42,hit:true};
patrol(unit,player(),dt);
assert.ok(unit.progress>42,'patrol moves away from exposed position');
console.log('PASS: interception, dodge windows, attack runs, evasive breaks, convoy and patrol movement');
