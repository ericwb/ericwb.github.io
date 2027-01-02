// Rules of the open-world missions. Nothing here draws or plays sound: the
// page reads the state and the event list, and the tests run it headlessly.
import { ops, along, buildGrid, clamp, mix, HALF, WATER, seeded } from './world.mjs?v=rope';

export const FULL={hull:150,fuel:100,rounds:600,rockets:28,missiles:8,seats:6};
// hp, hit radius, centre height, points
export const kinds={
  radar:[16,3,2.6,600],aa:[8,2,1.1,250],sam:[10,2.3,1.3,350],tank:[16,2.4,1.1,300],truck:[7,2.5,1.2,250],
  launcher:[20,3.2,1.8,700],tankFarm:[14,3.6,2,500],power:[22,4.2,2,700],hangar:[34,6.5,2.6,400],jet:[8,3.4,1.1,350],
  bunker:[48,6,1.7,1500],prison:[10,5,1.6,200],barracks:[16,4,1.6,150],tower:[8,1.8,3.8,150],hut:[8,2.7,1.5,-500],
  heli:[15,2.8,0,500],boss:[150,5,0,4000]
};
const grabs=/^(pilot|recorder|crate)/;
export const canGrab=u=>grabs.test(u.kind);
const names={pilot:'SURVIVOR ABOARD',recorder:'RECORDER ABOARD',crateFuel:'FUEL +55',crateAmmo:'AMMUNITION LOADED',crateHull:'HULL +50'};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const forward=h=>({x:-Math.sin(h),z:-Math.cos(h)});
const toward=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);

export function create(level=1,score=0,grid=buildGrid(level-1)){
  const index=level-1,op=ops[index];
  const s={level,index,op,grid,score,entry:score,lives:3,clock:0,phase:'playing',units:[],shots:[],events:[],kills:0,
    chain:0,chainTime:0,home:{...op.home,y:grid.sample(op.home.x,op.home.z)},random:seeded(level*977),
    missions:op.missions.map(m=>({...m,done:0})),player:null,stage:'missions',boss:null,next:1,delivered:0};
  for(const u of op.units)add(s,u);
  s.player=spawnPlayer(s);
  return s;
}
function spawnPlayer(s){
  return {x:s.home.x,z:s.home.z,y:s.home.y+7,vx:0,vz:0,vy:0,heading:s.index===2?Math.PI*1.2:-.5,turn:0,bank:0,pitch:0,
    hull:FULL.hull,fuel:FULL.fuel,rounds:FULL.rounds,rockets:FULL.rockets,missiles:FULL.missiles,aboard:[],
    gun:0,pod:0,rail:0,side:1,safe:2.5,winch:0,winching:null,low:false,crash:0};
}
export function add(s,spec){
  const [hp=1,radius=1.6,tall=.8]=kinds[spec.kind]||[];
  const u={...spec,id:s.next++,hp,maxHp:hp,radius,tall,heading:spec.heading??(s.random()*6.28),aim:0,fire:1+s.random()*2,age:s.random()*9,vx:0,vz:0};
  if(u.route!==undefined)Object.assign(u,along(s.index,u.route,u.along));
  if(/^(hangar|power|bunker|prison|jet|tankFarm|barracks|hut)$/.test(u.kind))u.heading=spec.heading??({hangar:Math.PI/2,jet:Math.PI/2,hut:u.id*1.3}[u.kind]??0);
  u.air=u.kind==='heli'||u.kind==='boss';
  const base=s.grid.sample(u.x,u.z);
  u.y=u.air?Math.max(base,0)+8:Math.max(base,u.route!==undefined?.2:-9);
  s.units.push(u);
  return u;
}
const say=(s,text,time=2.4)=>s.events.push({type:'say',text,time});
export const alive=u=>u.hp>0;
export const hostile=u=>u.hp>0&&!canGrab(u)&&u.kind!=='hut';
export const networkUp=(s,u)=>s.units.some(r=>r.kind==='radar'&&r.hp>0&&gap(r,u)<62);
const blackout=s=>s.index===2&&s.missions.find(m=>m.id==='power').done>=2;
export const current=s=>s.missions.find(m=>m.done<m.need);

export function count(s,id){
  const m=s.missions.find(m=>m.id===id);
  if(!m||m.done>=m.need)return;
  m.done++;
  if(m.done===m.need){
    s.score+=1000;
    s.events.push({type:'mission',mission:m});
    say(s,m.title.toUpperCase()+' · COMPLETE',3);
    if(s.stage==='missions'&&s.missions.every(m=>m.done>=m.need)){
      s.stage='boss';
      const where=gap(s.player,s.op.bossAt)<50?{x:clamp(-s.player.x,-120,120),z:clamp(-s.player.z,-120,120)}:s.op.bossAt;
      s.boss=add(s,{kind:'boss',...where});
      s.boss.hp=s.boss.maxHp=[130,165,200][s.index];
      s.boss.fire=3;
      say(s,s.op.boss.toUpperCase()+' GUNSHIP INBOUND',4);
    }
  }
}
function award(s,points){
  if(points<0){s.score=Math.max(0,s.score+points);s.chain=0;return;}
  s.chain=Math.min(5,s.chain+1);
  s.chainTime=6;
  s.score+=points*s.chain;
}
export function damage(s,u,amount){
  if(u.hp<=0||canGrab(u))return;
  u.hp-=amount;
  u.hit=.12;
  u.alert=6;
  if(u.hp>0)return;
  u.hp=0;
  s.events.push({type:'destroyed',unit:u});
  award(s,kinds[u.kind][3]);
  if(u.kind==='hut')say(s,'CIVILIAN HOME HIT · −500',3);
  else s.kills++;
  if(u.kind==='radar')say(s,'RADAR DOWN · MISSILE BATTERIES BLIND',3);
  if(u.kind==='prison'){
    const n=u.hold||3;
    for(let i=0;i<n;i++)add(s,{kind:'pilot',x:u.x+(i-(n-1)/2)*3.4,z:u.z+9+(i%2)*2,mission:'rescue'});
    say(s,'CELLS OPEN · WINCH THEM UP',3);
  }
  // Some buildings hide stores.
  if(u.kind==='barracks')add(s,{kind:'crateAmmo',x:u.x,z:u.z});
  if(u.kind==='hangar')add(s,{kind:u.id%2?'crateFuel':'crateHull',x:u.x,z:u.z});
  if(u.mission)count(s,u.mission);
  if(u===s.boss){
    s.stage='home';
    s.shots=s.shots.filter(r=>r.mine);
    say(s,s.op.boss.toUpperCase()+' DOWN · RETURN TO BASE',5);
  }
}
function blast(s,x,y,z,radius,amount,except){
  for(const u of s.units){
    if(u.hp<=0||u===except||canGrab(u))continue;
    const d=Math.hypot(u.x-x,u.z-z)-u.radius;
    if(d<radius&&Math.abs(u.y+u.tall-y)<radius+u.tall+2)damage(s,u,amount*(1-.6*Math.max(0,d)/radius));
  }
}
export function hurt(s,amount,x=s.player.x,z=s.player.z){
  const p=s.player;
  if(p.safe>0||p.crash||s.phase!=='playing')return;
  p.hull=Math.max(0,p.hull-amount);
  s.events.push({type:'hurt',x,z,amount});
  if(!p.hull)down(s,'HULL LOST');
}
function down(s,why){
  const p=s.player;
  if(p.crash)return;
  p.crash=2.6;
  s.events.push({type:'down'});
  say(s,why,2.5);
}
function endLife(s){
  const p=s.player;
  // Anyone aboard bails out, and can be picked up again near the crash.
  p.aboard.forEach((u,i)=>add(s,{kind:u,x:clamp(p.x+(i%3-1)*3.5,-HALF,HALF),z:clamp(p.z+4+(i/3|0)*3,-HALF,HALF),mission:u==='pilot'?'rescue':'recorder'}));
  s.lives--;
  if(s.lives<=0){s.phase='lost';return;}
  s.shots=s.shots.filter(r=>r.mine);
  s.player=spawnPlayer(s);
  s.events.push({type:'respawn'});
  say(s,s.lives+(s.lives===1?' AIRCRAFT LEFT':' AIRCRAFT LEFT'),3);
}

// Pick what the nose is pointing at, so shots from the air reach the ground.
export function aimAt(s,range,cone,airOnly=false){
  const p=s.player;
  let best=null,rank=1e9;
  for(const u of s.units){
    if(!hostile(u)||airOnly&&!u.air)continue;
    const d=gap(p,u);
    if(d>range||d<2)continue;
    const off=Math.abs(wrap(toward(p,u)-p.heading));
    const slack=Math.atan2(u.radius,d);
    if(off>cone+slack)continue;
    const cost=d+off*70;
    if(cost<rank){rank=cost;best=u;}
  }
  return best;
}
export function lead(from,u,speed){
  const t=Math.hypot(u.x-from.x,u.z-from.z)/speed;
  return {x:u.x+(u.vx||0)*t,y:u.y+u.tall,z:u.z+(u.vz||0)*t};
}
function shot(s,spec){
  const r={id:s.next++,age:0,life:2,...spec};
  s.shots.push(r);
  s.events.push({type:'launch',shot:r});
  return r;
}
function aimed(from,to,speed,spread=0,random=()=>.5){
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,l=Math.hypot(dx,dy,dz)||1;
  const a=(random()-.5)*spread,c=Math.cos(a),n=Math.sin(a);
  return {vx:(dx*c-dz*n)/l*speed,vy:dy/l*speed,vz:(dx*n+dz*c)/l*speed};
}
function muzzle(p,ahead,across,drop){
  const f=forward(p.heading),r={x:-f.z,z:f.x};
  return {x:p.x+f.x*ahead+r.x*across,y:p.y-drop,z:p.z+f.z*ahead+r.z*across};
}
function fireGround(s,speed,range,cone){
  const p=s.player,target=aimAt(s,range,cone),f=forward(p.heading);
  if(target)return lead(p,target,speed);
  const x=p.x+f.x*range*.68,z=p.z+f.z*range*.68;
  return {x,z,y:Math.max(WATER,s.grid.sample(x,z))};
}
export function fire(s,weapon){
  const p=s.player;
  if(p.crash||s.phase!=='playing')return false;
  p.side*=-1;
  if(weapon==='cannon'){
    if(p.gun>0)return false;
    if(!p.rounds){p.gun=.5;s.events.push({type:'empty'});return false;}
    p.gun=.085;p.rounds--;
    const from=muzzle(p,2.2,p.side*1.1,.5);
    return shot(s,{kind:'round',mine:true,...from,...aimed(from,fireGround(s,80,44,.13),80,.022,s.random),life:.72,power:1});
  }
  if(weapon==='rocket'){
    if(p.pod>0)return false;
    if(!p.rockets){p.pod=.4;say(s,'ROCKETS EMPTY',1.2);s.events.push({type:'empty'});return false;}
    p.pod=.24;p.rockets--;
    const from=muzzle(p,1,p.side*1.4,.6);
    return shot(s,{kind:'rocket',mine:true,...from,...aimed(from,fireGround(s,46,46,.16),46,.02,s.random),life:1.5,power:7});
  }
  if(p.rail>0)return false;
  const target=aimAt(s,62,.62,true)||aimAt(s,58,.5);
  if(!p.missiles||!target){p.rail=.4;say(s,p.missiles?'NO LOCK':'MISSILES EMPTY',1.2);s.events.push({type:'empty'});return false;}
  p.rail=.8;p.missiles--;
  const from=muzzle(p,1,p.side*1.4,.6),f=forward(p.heading);
  return shot(s,{kind:'missile',mine:true,...from,vx:f.x*22,vy:0,vz:f.z*22,target,life:3.6,power:15});
}

function fly(s,input,dt){
  const p=s.player,f=forward(p.heading),r={x:-f.z,z:f.x};
  const dry=p.fuel<=0;
  const boost=input.boost&&!dry;
  p.turn+=((input.turn||0)*2.5-p.turn)*(1-Math.exp(-dt*8));
  p.heading=wrap(p.heading+p.turn*dt);
  const ahead=dry?0:(input.ahead>0?(boost?33:21):input.ahead<0?-11:0),across=dry?0:(input.across||0)*14;
  // Momentum: the aircraft keeps sliding the way it was going after a turn.
  const grip=1-Math.exp(-dt*(ahead||across?1.9:1.45));
  p.vx+=((f.x*ahead+r.x*across)-p.vx)*grip;
  p.vz+=((f.z*ahead+r.z*across)-p.vz)*grip;
  p.x+=p.vx*dt;p.z+=p.vz*dt;
  for(const axis of ['x','z'])if(Math.abs(p[axis])>HALF){
    p[axis]=Math.sign(p[axis])*HALF;p['v'+axis]*=-.2;
    if(!s.warned){s.warned=3;say(s,'EDGE OF THE OPERATION AREA',1.6);}
  }
  s.warned=Math.max(0,(s.warned||0)-dt);
  const speed=Math.hypot(p.vx,p.vz);
  let floor=Math.max(WATER,s.grid.sample(p.x,p.z));
  for(const t of [.35,.7])floor=Math.max(floor,s.grid.sample(p.x+p.vx*t,p.z+p.vz*t)-1);
  const landing=gap(p,s.home)<7&&speed<4&&!(input.ahead||input.across);
  const want=dry?floor+.9:floor+(landing?1.9:p.winching?8.4:7.2);
  p.vy=(want-p.y)*(dry?.9:landing?1.5:2.7);
  p.y=Math.max(p.y+p.vy*dt,Math.max(WATER,s.grid.sample(p.x,p.z))+1.5);
  const along=p.vx*f.x+p.vz*f.z,slip=p.vx*r.x+p.vz*r.z;
  p.pitch+=((ahead-along)*-.011-along*.0065-p.pitch)*(1-Math.exp(-dt*5));
  p.bank+=(-slip*.018+p.turn*speed*.0075-p.bank)*(1-Math.exp(-dt*5));
  p.speed=speed;
  p.fuel=Math.max(0,p.fuel-dt*(.14+.06*Math.min(1,speed/20)+(boost&&input.ahead>0?.24:0)));
  if(p.fuel<22&&!p.low){p.low=true;say(s,'FUEL LOW',3);s.events.push({type:'alarm'});}
  if(p.fuel>=22)p.low=false;
  if(dry&&p.y<=want+.9)down(s,'OUT OF FUEL');
}
// The rope pays out, the load is clipped on, then both are reeled in.
export const ropeAt=w=>({out:w<.36?w/.36:w<.48?1:1-(w-.48)/.52,lift:Math.max(0,(w-.48)/.52)});
function winch(s,dt){
  const p=s.player;
  const held=p.winching;
  p.winching=null;
  if(p.speed>6.5)return void(p.winch=0);
  let best=4.2;
  for(const u of s.units)if(u.hp>0&&canGrab(u)&&gap(p,u)<best){
    if(u.kind==='pilot'&&p.aboard.filter(k=>k==='pilot').length>=FULL.seats){
      if(!s.warned){s.warned=3;say(s,'CABIN FULL · RETURN TO BASE',2);}
      continue;
    }
    best=gap(p,u);p.winching=u;
  }
  // Stay with the load already on the rope while it is still in reach.
  if(held&&held.hp>0&&gap(p,held)<5)p.winching=held;
  if(!p.winching||p.winching!==held)p.winch=0;
  if(!p.winching)return;
  p.winch+=dt/2.3;
  if(p.winch<1)return;
  const u=p.winching;
  p.winch=0;p.winching=null;u.hp=0;u.taken=true;
  s.score+=150;
  s.events.push({type:'pickup',unit:u});
  say(s,names[u.kind],2);
  if(u.kind==='pilot')p.aboard.push('pilot');
  if(u.kind==='recorder')count(s,'recorder');
  if(u.kind==='crateFuel')p.fuel=Math.min(FULL.fuel,p.fuel+55);
  if(u.kind==='crateHull')p.hull=Math.min(FULL.hull,p.hull+50);
  if(u.kind==='crateAmmo'){
    p.rounds=Math.min(FULL.rounds,p.rounds+300);
    p.rockets=Math.min(FULL.rockets,p.rockets+12);
    p.missiles=Math.min(FULL.missiles,p.missiles+4);
  }
}
function base(s,dt){
  const p=s.player;
  p.landed=gap(p,s.home)<7&&p.speed<3&&p.y<s.home.y+3.4;
  if(!p.landed)return;
  // A reserve only: enough to go and find a fuel crate, never a full tank.
  p.fuel=Math.max(p.fuel,Math.min(45,p.fuel+dt*12));
  p.rounds=Math.max(p.rounds,Math.min(200,p.rounds+dt*90));
  s.unload=(s.unload||0)-dt;
  if(p.aboard.length&&s.unload<=0){
    s.unload=.45;
    p.aboard.pop();
    s.delivered++;
    p.hull=Math.min(FULL.hull,p.hull+15);
    s.score+=400;
    s.events.push({type:'delivered'});
    count(s,'rescue');
  }
  if(s.stage==='home'&&!p.aboard.length){
    s.score+=Math.round(p.hull*8+p.fuel*5+s.lives*500);
    s.phase='won';
  }
}

// The stretch of a road that lies inside the operation area.
const spans=new Map();
function span(i,route){
  const key=i+':'+route;
  if(!spans.has(key)){
    let lo=null,hi=0,last=null;
    for(let d=0;d<900;d+=2){
      const q=along(i,route,d);
      if(last&&Math.hypot(q.x-last.x,q.z-last.z)<.01)break;
      last=q;
      if(Math.max(Math.abs(q.x),Math.abs(q.z))<HALF-12){lo??=d;hi=d;}
    }
    spans.set(key,[Math.max(50,lo),hi-12]);
  }
  return spans.get(key);
}
function enemies(s,dt){
  const p=s.player,dark=blackout(s);
  for(const u of s.units){
    if(u.hp<=0||canGrab(u))continue;
    u.age+=dt;
    u.hit=Math.max(0,(u.hit||0)-dt);
    u.alert=Math.max(0,(u.alert||0)-dt);
    const d=gap(u,p);
    if(u.route!==undefined){
      const before=u.along,[first,final]=span(s.index,u.route);
      const ahead=s.units.some(o=>o!==u&&o.hp>0&&o.route===u.route&&(o.along-u.along)*(u.back?-1:1)>0&&Math.abs(o.along-u.along)<7.5&&!!o.back===!!u.back);
      u.along+=(u.back?-1:1)*(ahead?0:u.kind==='truck'?5.2:4.6)*dt;
      if(u.along>final)u.back=true;
      if(u.along<first)u.back=false;
      const at=along(s.index,u.route,u.along);
      const old={x:u.x,z:u.z};
      // Keep to the right-hand lane.
      const face=at.heading+(u.back?Math.PI:0);
      const side=forward(face-Math.PI/2);
      u.x=at.x+side.x*1.25;u.z=at.z+side.z*1.25;
      u.heading+=wrap(face-u.heading)*Math.min(1,dt*4);
      u.y=bridge(s,u.x,u.z);
      u.vx=(u.x-old.x)/dt;u.vz=(u.z-old.z)/dt;
      if(before===u.along)u.vx=u.vz=0;
    }
    if(u.air){fighter(s,u,d,dt);continue;}
    const range={aa:40,sam:54,tank:36,tower:30}[u.kind];
    if(!range)continue;
    const awake=(d<range||u.alert>0&&d<range*1.4)&&!p.crash&&p.safe<=0;
    const want=awake?toward(u,p)-u.heading:0;
    u.aim+=wrap(want-u.aim)*Math.min(1,dt*(u.kind==='tank'?1.7:3));
    if(u.kind==='sam'){
      u.online=networkUp(s,u);
      u.lock=awake&&u.online?Math.min(1,(u.lock||0)+dt/1.7):0;
      u.fire-=dt;
      if(u.lock<1||u.fire>0)continue;
      u.fire=5.5;u.lock=0;
      const from={x:u.x,y:u.y+2.4,z:u.z};
      shot(s,{kind:'sam',...from,...aimed(from,{x:p.x,y:p.y+6,z:p.z},15),target:p,life:5.2,power:26});
      continue;
    }
    if(!awake||Math.abs(wrap(want-u.aim))>.16)continue;
    u.fire-=dt;
    if(u.fire>0)continue;
    u.burst=(u.burst||0)+1;
    const last=u.kind==='tank'||u.burst>=5;
    u.fire=u.kind==='tank'?2.9:last?1.9+s.random():.13;
    if(last)u.burst=0;
    const speed=u.kind==='tank'?40:36,h=u.heading+u.aim,f=forward(h);
    const from={x:u.x+f.x*2.2,y:u.y+1.7,z:u.z+f.z*2.2};
    const t=d/speed,spread=(u.kind==='tank'?.1:.17)*(dark?3:1);
    shot(s,{kind:u.kind==='tank'?'shell':'flak',...from,...aimed(from,{x:p.x+p.vx*t*.8,y:p.y,z:p.z+p.vz*t*.8},speed,spread,s.random),life:1.35,power:u.kind==='tank'?15:5});
  }
}
// The road deck crosses the river well above the bed.
export const bridge=(s,x,z)=>Math.max(s.grid.sample(x,z),s.index===0&&Math.abs(x-3)<34?1.7:-9);
function fighter(s,u,d,dt){
  const p=s.player,boss=u.kind==='boss';
  const chase=(boss||d<68||u.alert>0)&&!p.crash;
  const hold=boss?27:20;
  let gx,gz;
  u.post??={x:u.x,z:u.z};
  if(chase){
    const a=toward(p,u)+(u.id%2?.75:-.75)*Math.sin(u.age*.45)+(boss?.5*Math.sin(u.age*.27):.35);
    const f=forward(a);
    gx=p.x+f.x*hold+p.vx*.4;gz=p.z+f.z*hold+p.vz*.4;
  }else{gx=u.post.x+Math.sin(u.age*.3)*22;gz=u.post.z+Math.cos(u.age*.3)*22;}
  const top=boss?(d>60?30:15):17,dx=clamp(gx,-HALF,HALF)-u.x,dz=clamp(gz,-HALF,HALF)-u.z,l=Math.hypot(dx,dz)||1;
  const v=Math.min(top,l*1.3);
  u.vx+=(dx/l*v-u.vx)*Math.min(1,dt*1.6);u.vz+=(dz/l*v-u.vz)*Math.min(1,dt*1.6);
  u.x=clamp(u.x+u.vx*dt,-HALF,HALF);u.z=clamp(u.z+u.vz*dt,-HALF,HALF);
  const want=Math.max(WATER,s.grid.sample(u.x,u.z),s.grid.sample(u.x+u.vx*.8,u.z+u.vz*.8))+(boss?9:8);
  u.y+=(want-u.y)*Math.min(1,dt*2);
  const face=chase?toward(u,p):Math.atan2(-u.vx,-u.vz);
  u.heading+=clamp(wrap(face-u.heading),-dt*(boss?1.5:2.3),dt*(boss?1.5:2.3));
  if(!chase||p.safe>0||d>50)return;
  u.fire-=dt;
  if(u.fire>0||Math.abs(wrap(face-u.heading))>.3)return;
  u.step=(u.step||0)+1;
  const f=forward(u.heading),from={x:u.x+f.x*3,y:u.y-.4,z:u.z+f.z*3};
  if(!boss){
    const last=u.step%6===0;
    u.fire=last?2.5:.12;
    shot(s,{kind:'flak',...from,...aimed(from,{x:p.x+p.vx*.35,y:p.y,z:p.z+p.vz*.35},38,.13,s.random),life:1.4,power:5});
    return;
  }
  // Gun run, rocket fan, then a homing pair; quicker once it is half wrecked.
  const rage=u.hp<u.maxHp/2,cycle=u.step%22;
  if(rage&&!u.called){u.called=true;for(let i=0;i<=s.index;i++)add(s,{kind:'heli',x:clamp(u.x+(i?-14:14),-HALF,HALF),z:clamp(u.z+10*i,-HALF,HALF)}).alert=60;say(s,'ESCORTS INBOUND',2.5);}
  if(cycle<14){
    u.fire=cycle===13?1.1:.1;
    shot(s,{kind:'flak',...from,...aimed(from,{x:p.x+p.vx*.5,y:p.y,z:p.z+p.vz*.5},40,.16,s.random),life:1.5,power:5});
  }else if(cycle<20){
    u.fire=cycle===19?1.2:.11;
    const a=u.heading+(cycle-16.5)*.13,g=forward(a);
    shot(s,{kind:'shell',...from,...aimed(from,{x:u.x+g.x*d,y:p.y,z:u.z+g.z*d},32),life:1.9,power:13});
  }else{
    u.fire=cycle===21?(rage?1.4:2.4):.4;
    const g=forward(u.heading+(cycle%2?1:-1));
    shot(s,{kind:'sam',...from,vx:g.x*15,vy:2,vz:g.z*15,target:p,life:4.6,power:22});
  }
}

function shots(s,dt){
  const p=s.player;
  s.shots=s.shots.filter(r=>{
    r.age+=dt;
    const old={x:r.x,y:r.y,z:r.z};
    if(r.target&&(r.kind==='missile'||r.kind==='sam')){
      const t=r.target,ok=r.kind==='sam'?!p.crash&&t===p:t.hp>0;
      const top=r.kind==='sam'?27:48,speed=Math.min(top,Math.hypot(r.vx,r.vy,r.vz)+dt*(r.kind==='sam'?20:70));
      let d={x:r.vx,y:r.vy,z:r.vz};
      if(ok)d={x:t.x-r.x,y:t.y+(t.tall||0)-r.y,z:t.z-r.z};
      const l=Math.hypot(d.x,d.y,d.z)||1,v=Math.hypot(r.vx,r.vy,r.vz)||1;
      // Limited turning: a hard break across its path shakes a missile off.
      const k=Math.min(1,dt*(r.kind==='sam'?(r.age<.35?.6:2.15):9));
      const n=['x','y','z'].map(a=>mix(r['v'+a]/v,d[a]/l,k)),q=Math.hypot(...n)||1;
      [r.vx,r.vy,r.vz]=n.map(a=>a/q*speed);
    }
    r.x+=r.vx*dt;r.y+=r.vy*dt;r.z+=r.vz*dt;
    const steps=Math.max(1,Math.ceil(Math.hypot(r.vx,r.vy,r.vz)*dt/1.1));
    for(let i=1;i<=steps;i++){
      const t=i/steps,x=mix(old.x,r.x,t),y=mix(old.y,r.y,t),z=mix(old.z,r.z,t);
      if(r.mine){
        for(const u of s.units){
          if(u.hp<=0||canGrab(u))continue;
          const lift=u.air?2.2:u.tall+1.1;
          if(Math.hypot(u.x-x,u.z-z)<u.radius&&Math.abs(u.y+u.tall-y)<lift)return impact(s,r,x,y,z,u);
        }
      }else if(!p.crash&&Math.hypot(p.x-x,p.z-z)<1.9&&Math.abs(p.y-y)<1.9){
        hurt(s,r.power,r.x-r.vx,r.z-r.vz);
        return impact(s,r,x,y,z,p);
      }
      const floor=Math.max(WATER,s.grid.sample(x,z));
      if(y<floor)return impact(s,r,x,floor,z,null);
    }
    if(r.age<r.life)return true;
    s.events.push({type:'fizzle',shot:r});
    return false;
  });
}
function impact(s,r,x,y,z,unit){
  s.events.push({type:'impact',shot:r,x,y,z,unit,wet:y<=WATER+.05});
  if(r.mine){
    if(unit)damage(s,unit,r.power);
    if(r.kind!=='round')blast(s,x,y,z,r.kind==='rocket'?4:5,r.power*.5,unit);
  }
  return false;
}

export function step(s,input,dt){
  if(s.phase!=='playing')return;
  const p=s.player;
  s.clock+=dt;
  s.chainTime=Math.max(0,s.chainTime-dt);
  if(!s.chainTime)s.chain=0;
  p.safe=Math.max(0,p.safe-dt);
  for(const k of ['gun','pod','rail'])p[k]=Math.max(0,p[k]-dt);
  if(p.crash){
    p.crash-=dt;
    p.vx*=Math.exp(-dt);p.vz*=Math.exp(-dt);
    p.x+=p.vx*dt;p.z+=p.vz*dt;
    p.heading+=dt*4;p.bank+=dt*.35;
    const floor=Math.max(WATER,s.grid.sample(p.x,p.z))+.8;
    p.vy-=dt*9;
    p.y+=p.vy*dt;
    if(p.y<floor){p.y=floor;p.vy=0;p.vx=p.vz=0;if(!p.burnt){p.burnt=true;s.events.push({type:'crashed'});}}
    if(p.crash<=0){p.crash=0;endLife(s);}
  }else{
    fly(s,input,dt);
    if(input.cannon)fire(s,'cannon');
    if(input.rocket)fire(s,'rocket');
    winch(s,dt);
    base(s,dt);
  }
  enemies(s,dt);
  shots(s,dt);
  s.units=s.units.filter(u=>u.hp>0);
}
