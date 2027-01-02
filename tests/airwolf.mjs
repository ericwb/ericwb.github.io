import assert from 'node:assert/strict';
import { ops, buildGrid, roadGap, along, HALF, WATER } from '../dist/airwolf/world.mjs';
import * as sim from '../dist/airwolf/sim.mjs';
import { edgePoint } from '../dist/airwolf/hud.mjs';

const dt=1/30,grids=ops.map((_,i)=>buildGrid(i));
const run=(s,input,seconds)=>{for(let t=0;t<seconds;t+=dt){sim.step(s,input,dt);for(const v of [s.player.x,s.player.y,s.player.z])assert.ok(Number.isFinite(v));}};
const game=(level=1)=>{const s=sim.create(level,0,grids[level-1]);s.player.safe=1e9;return s;};
const calm=s=>{s.units=s.units.filter(u=>sim.canGrab(u));return s;};

// Maps: each objective can be completed, and nothing stands in water or off the map.
ops.forEach((op,i)=>{
  for(const m of op.missions){
    const direct=op.units.filter(u=>u.mission===m.id).length;
    const held=m.id==='rescue'?op.units.filter(u=>u.kind==='prison').reduce((n,u)=>n+(u.hold||3),0):0;
    assert.equal(direct+held,m.need,op.name+' '+m.id);
  }
  for(const u of op.units){
    if(u.kind==='heli'||u.route!==undefined)continue;
    assert.ok(Math.max(Math.abs(u.x),Math.abs(u.z))<HALF-8,op.name+' '+u.kind+' is on the map');
    assert.ok(grids[i].sample(u.x,u.z)>WATER+.5,op.name+' '+u.kind+' at '+u.x+','+u.z+' is dry');
  }
  assert.ok(op.units.filter(u=>u.kind==='crateFuel').length>=4);
  const p=along(i,0,120);assert.ok(roadGap(i,p.x,p.z)<.01);
});

// Off-screen arrows stay in the play area and off the minimap, in every direction and size.
for(const [w,h,top,map] of [[1130,716,72,184],[372,372,50,84],[1600,900,72,184],[844,390,50,113]])for(let a=0;a<6.3;a+=.01){
  const q=edgePoint(Math.cos(a),Math.sin(a),w,h,top,map);
  assert.ok(q.x>=39&&q.x<=w-39&&q.y>=top+39&&q.y<=h-39,'arrow inside');
  assert.ok(q.x<=w-map-39||q.y<=h-map-39,'arrow clear of the minimap');
}
// Nothing worth pointing at ever leaves the operation area.
for(const level of [1,2,3]){
  const s=game(level);
  for(let t=0;t<200;t+=dt){
    s.player.fuel=100;s.player.x=170*Math.sin(t/9);s.player.z=-170*Math.cos(t/13);
    if(t>100&&!s.boss)for(const m of s.missions)while(m.done<m.need)sim.count(s,m.id);
    sim.step(s,{},dt);s.events.length=0;
    for(const u of s.units)assert.ok(Math.max(Math.abs(u.x),Math.abs(u.z))<=HALF,u.kind+' stays on the map');
  }
}
// Flight: momentum, turning, boost, map edge, altitude over terrain.
{
  const s=calm(game()),p=s.player,x=p.x,z=p.z;
  run(s,{ahead:1},2);
  assert.ok(p.speed>17);
  const gone={x:p.x-x,z:p.z-z},f=sim.forward(p.heading);
  assert.ok(gone.x*f.x+gone.z*f.z>20,'flies nose first');
  const before=p.speed;run(s,{},.3);
  assert.ok(p.speed>before*.5,'keeps momentum');
  const h=p.heading;run(s,{turn:1},.5);assert.notEqual(h,p.heading);
  run(s,{ahead:1,boost:true},14);
  assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<=HALF);
  assert.ok(p.y>s.grid.sample(p.x,p.z)+1.4);
}
// Fuel burns, boost burns more, an empty tank costs an aircraft, and cargo is dropped.
{
  const a=calm(game()),b=calm(game());
  run(a,{ahead:1},5);run(b,{ahead:1,boost:true},5);
  assert.ok(b.player.fuel<a.player.fuel&&a.player.fuel<100);
  const s=calm(game());s.units=[];
  s.player.x=40;s.player.z=100;s.player.fuel=.05;s.player.aboard=['pilot'];
  run(s,{},12);
  assert.equal(s.lives,2);
  assert.ok(s.player.fuel>95);
  assert.equal(s.units.filter(u=>u.kind==='pilot').length,1);
}
// Winch needs a slow hover; crates restock; base only tops up a reserve.
{
  const s=calm(game()),p=s.player,crate=s.units.find(u=>u.kind==='crateFuel');
  Object.assign(p,{x:crate.x,z:crate.z,fuel:20,speed:0});
  p.vx=14;run(s,{across:1},.4);assert.ok(crate.hp>0,'too fast to winch');
  Object.assign(p,{x:crate.x,z:crate.z,vx:0,vz:0});run(s,{},1.6);
  assert.ok(crate.hp>0&&p.winching===crate&&sim.ropeAt(p.winch).lift>0,'the load rides up on the rope');
  Object.assign(p,{x:crate.x+8});run(s,{},.1);assert.ok(crate.hp>0&&!p.winch,'moving off drops it');
  Object.assign(p,{x:crate.x,z:crate.z,vx:0,vz:0});run(s,{},3);
  assert.equal(crate.hp,0);assert.ok(p.fuel>70);
  Object.assign(p,{x:s.home.x,z:s.home.z,vx:0,vz:0,fuel:5,rounds:0,aboard:['pilot','pilot'],hull:50});
  run(s,{},8);
  assert.ok(p.fuel>40&&p.fuel<=45&&p.rounds<=200);
  assert.equal(s.missions.find(m=>m.id==='rescue').done,2);assert.equal(p.hull,80);
}
// Weapons run out, rockets splash, missiles home; radars feed the batteries.
{
  const s=game(),p=s.player;s.units=[];
  const foe=sim.add(s,{kind:'tank',x:p.x+sim.forward(p.heading).x*25,z:p.z+sim.forward(p.heading).z*25});
  foe.fire=99;
  run(s,{cannon:true},3);
  assert.equal(foe.hp,0,'cannon reaches the ground target under the nose');
  assert.ok(p.rounds<600);p.rounds=0;assert.equal(sim.fire(s,'cannon'),false);
  const air=sim.add(s,{kind:'heli',x:p.x+14,z:p.z+2});p.heading=Math.atan2(p.x-air.x,p.z-air.z);p.rail=0;
  assert.ok(sim.fire(s,'missile'));run(s,{},3);assert.ok(air.hp<1);
  const sam=sim.add(s,{kind:'sam',x:p.x+20,z:p.z}),dish=sim.add(s,{kind:'radar',x:p.x+30,z:p.z});
  assert.ok(sim.networkUp(s,sam));p.safe=0;run(s,{},5);assert.ok(p.hull<150,'a live battery hits a hovering helicopter');
  sim.damage(s,dish,99);assert.ok(!sim.networkUp(s,sam));
  p.hull=150;s.shots=[];s.units=[sam];run(s,{},8);assert.equal(p.hull,150,'a blind battery holds fire');
}
// A simple pilot can finish every operation by flying only to marked places.
const report=[];
for(const level of [1,2,3]){
  const s=game(level);let stuck=0;
  const near=list=>list.sort((a,b)=>sim.gap(s.player,a)-sim.gap(s.player,b))[0];
  for(;s.phase==='playing'&&s.clock<1500;){
    const p=s.player,live=f=>s.units.filter(u=>u.hp>0&&f(u));
    const full=p.aboard.length>=6,m=sim.current(s);
    let goal=null,attack=false;
    if(p.fuel<45)goal=near(live(u=>u.kind==='crateFuel'));
    if(!goal&&p.rounds<150&&p.rockets<4)goal=near(live(u=>u.kind==='crateAmmo'))||s.home;
    if(!goal&&s.stage==='home')goal=s.home;
    if(!goal&&s.boss&&s.boss.hp>0){goal=s.boss;attack=true;}
    if(!goal){
      const people=live(u=>u.kind==='pilot');
      if(full||(p.aboard.length&&!people.length))goal=s.home;
      else goal=near(people)||near(live(u=>sim.canGrab(u)&&u.mission));
      if(!goal){attack=true;goal=near(live(u=>u.mission))||near(live(u=>u.kind==='prison'));}
    }
    if(!goal)goal=s.home;
    const want=Math.atan2(p.x-goal.x,p.z-goal.z),off=Math.atan2(Math.sin(want-p.heading),Math.cos(want-p.heading)),d=sim.gap(p,goal);
    const stop=attack?24:Math.max(1.5,p.speed*.62);
    sim.step(s,{turn:Math.max(-1,Math.min(1,off*4)),ahead:Math.abs(off)<.5&&d>stop?1:attack&&d<14?-1:0,cannon:attack&&d<42&&Math.abs(off)<.15,rocket:attack&&!goal.air&&d<40&&Math.abs(off)<.1&&goal.hp>12},dt);
    s.events.length=0;stuck=s.clock;
  }
  assert.equal(s.phase,'won',ops[level-1].name+' stalled at '+JSON.stringify({clock:stuck,stage:s.stage,lives:s.lives,missions:s.missions.map(m=>m.id+m.done+'/'+m.need),p:[s.player.x,s.player.z,s.player.fuel,s.player.rounds]}));
  report.push(ops[level-1].name+' '+Math.round(s.clock)+'s, '+s.lives+' aircraft');
}
console.log('PASS: maps, flight, fuel, winch, base, weapons, radar network, and a complete run of each operation ('+report.join('; ')+')');
