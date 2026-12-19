import * as THREE from './vendor/three.module.js';
import {
  createScene, createAirwolf, createJet, createHelicopter, createStation, createMine, createPatrol, createTurret, createPilot,
  createSupply, createExplosion, createTracer,
  toWorld, groundHeight,
} from './scene.mjs?v=immersive';
import { fly, sightPoint, launchRound, stepRound, cannonSound } from './flight.mjs?v=immersive';

import { createEffects } from './effects.mjs?v=immersive';
import { launchMissile, stepMissile, missileAudio } from './missile.mjs?v=immersive';
import { createRotor } from './rotor.mjs?v=immersive';
import { PACE, flightPlan, attackRun, clamp } from './pursuit.mjs?v=immersive';

import { stages, tile, road, canyon, groundLane, dodgeGap, guns, reload, collect, volley } from './stages.mjs?v=immersive';
import { startWreck, updateWreck, restoreMaterials } from './wreckage.mjs?v=immersive';

const $ = id => document.getElementById(id);
const canvas = $('game');
const overlay = $('overlay');
const stage = $('stage');
const distance = (a,b) => Math.hypot(a.lane-b.lane,a.progress-b.progress);
const held = new Set();
const world = createScene(canvas);
const {scene,camera,renderer} = world;
const fx=createEffects(scene);
const mouse={down:false,tap:false};
let audioContext, soundOn=true, best=0, state, previous=performance.now();
try {best=Number(localStorage.getItem('airwolf-best'))||0;} catch {}

let rotor;
function syncEngine(){
  const active=soundOn && state.phase==='playing' && !document.hidden;
  if(active){
    try{
      audioContext??=new (window.AudioContext||window.webkitAudioContext)();
      if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
      rotor??=createRotor(audioContext);
    }catch(error){console.warn('Audio unavailable',error);}
  }
  rotor?.(state.player,active);
}
document.addEventListener('visibilitychange',syncEngine);

function sound(frequency=420,duration=.16,type='triangle',volume=.025,end=frequency){
  if(!soundOn)return;
  try {
    audioContext??=new (window.AudioContext||window.webkitAudioContext)();
    const oscillator=audioContext.createOscillator(),gain=audioContext.createGain(),start=audioContext.currentTime;
    oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(40,end),start+duration);
    gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    oscillator.connect(gain).connect(audioContext.destination);oscillator.start(start);oscillator.stop(start+duration+.01);
  } catch {}
}
function status(message,seconds=2.5){state.messageTime=seconds;$('stage-status').textContent=message;}
function saveBest(){if(state.score<=best)return;best=state.score;try{localStorage.setItem('airwolf-best',String(best));}catch{}}
const stats={
  gun:[1,1,250],rocket:[1,1,250],dart:[2,1.35,130],sweeper:[3,1.52,200],hunter:[6,1.68,400],
  turret:[4,1.6,260],patrol:[4,1.56,300],radar:[7,1.92,600],
  mine:[2,1.32,100],pilot:[1,1,800],boss:[65,5.0,3000]
};
const halfWidth=()=>Math.min(33,camera.right-4.2);
// Distance up the scrolling course at the camera's reference altitude.
const topEdge=()=>camera.top*Math.sqrt(3)+13;
const supply=kind=>kind==='gun'||kind==='rocket';
const airborne=new Set(['dart','hunter','sweeper','boss']);
function clearInput(){
  held.clear();
  mouse.down=mouse.tap=false;
}
function removeEffect(effect){
  const node=effect.group||effect.mesh;
  scene.remove(node);
  node.traverse(child=>{
    if(child.isMesh||child.isLine){
      child.geometry.dispose();
      child.material.dispose();
    }
  });
}
function retire(unit){
  if(unit.parts)restoreMaterials(unit);
  scene.remove(unit.group);
  unit.group.traverse(child=>{
    if(child.isMesh){
      child.geometry.dispose();
      child.material.dispose();
    }
  });
}
function newMission(level=1,score=0,gun=0,rocket=0){
  if(state){
    for(const unit of [...state.units,...state.wrecks])retire(unit);
    for(const effect of [...state.effects,...state.enemyShots,...state.missiles])removeEffect(effect);
    for(const round of state.rounds)scene.remove(round.mesh,round.flash);
    scene.remove(state.player.visual.group);
  }
  clearInput();
  world.downwash(null,0);
  fx.reset();
  world.setLevel(level);
  const route=stages[level-1];
  $('level-name').textContent='· '+route.name;
  for(const button of $('routes').children)button.setAttribute('aria-pressed',String(+button.value===level));
  const visual=createAirwolf();
  visual.group.scale.setScalar(1.23);
  scene.add(visual.group);
  const player={lane:0,offset:0,progress:0,vLane:0,vProgress:PACE,advance:0,
    gun,rocket,hp:150,invulnerable:0,smokeTimer:0,hitSide:1,visual,altitude:3.2,bank:0};
  state={phase:'ready',level,route,score,entryScore:score,player,units:[],wrecks:[],plan:flightPlan(level),
    effects:[],enemyShots:[],rounds:[],missiles:[],gunCooldown:0,
    rocketCooldown:0,chain:0,chainTime:0,clock:0,scroll:0,messageTime:0,side:1,
    rescued:0,kills:0,radars:0,sector:0};
  fly(player,held,0,0,0,halfWidth());
  world.follow(0);
  updateHud();
}

function spawn({kind,lane,slot}){
  const offset=topEdge()+(kind==='boss'?13:airborne.has(kind)?5:10);
  const progress=state.scroll+offset;
  if(kind==='patrol')lane=road(progress,state.level);
  else if(!airborne.has(kind)){
    if(state.level===2 && kind==='mine')lane=canyon(progress).center+lane*.54;
    if(kind!=='mine'||state.level===2)
      lane=groundLane(state.level,progress,lane,kind==='radar'?2.55:kind==='turret'?1.65:1.1);
  }
  if(kind==='sweeper')lane=slot*(camera.right+3);
  let visual;
  if(supply(kind))visual=createSupply(scene,lane,progress,kind);
  else if(kind==='hunter'){
    visual=createHelicopter(0xc04832,true);
    scene.add(visual.group);
  }else if(airborne.has(kind))visual=createJet(scene,kind,state.level);
  else{
    const build={radar:createStation,turret:createTurret,patrol:createPatrol,pilot:createPilot,mine:createMine};
    visual=build[kind](scene,lane,progress);
  }
  if(!airborne.has(kind) && kind!=='patrol'){
    // The overpasses and roads are raised above the terrain mesh.
    const section=progress%tile;
    if(state.level===1 && (Math.abs(section-54)<3.5||Math.abs(section-136)<3.5))
      visual.group.position.y=Math.max(visual.group.position.y,1.35);
    else if(state.level!==3 && Math.abs(lane-road(progress,state.level))<3)
      visual.group.position.y+=.4;
  }
  const [hp,radius]=stats[kind];
  const unit={...visual,kind,hp,maxHp:hp,lane,progress,offset,slot,age:0,radius,
    vx:0,vy:0,shots:0,fire:kind==='hunter'?1.37:kind==='dart'?1.25:1.58};
  if(kind==='boss'){
    state.boss=unit;
    unit.maxHp=unit.hp=[150,205,255][state.level-1];
    unit.phase=0;
    unit.timer=1.5;
    status(state.route.boss.toUpperCase()+' · WATCH FOR THE GAPS',2);
  }
  state.units.push(unit);
}

function activeThreats(){
  return state.units.filter(o=>o.hp>0 && !supply(o.kind) && o.kind!=='pilot' && o.offset<topEdge()-4.5 && Math.abs(o.lane)<camera.right);
}
function missileTarget(){
  const p=state.player;
  let best=null,rank=Infinity;
  for(const obj of activeThreats()){
    const ahead=obj.progress-p.progress;
    const dx=Math.abs(obj.lane-p.lane);
    const cost=ahead+dx*2;
    if(ahead>0 && ahead<=36 && dx<3+ahead*.52 && cost<rank){
      best=obj;
      rank=cost;
    }
  }
  return best;
}
function targetPoint(obj){
  return obj.group.position.clone();
}
function explosion(point,color=0xf7a25f){state.effects.push(createExplosion(scene,point,color));}
function sparks(point){
  for(let n=0;n<5;n++){
    const end=point.clone();
    end.x+=Math.random()*1.7-.85;
    end.y+=Math.random()*.87;
    end.z+=Math.random()*1.7-.85;
    const spark=createTracer(scene,point,end,n%2?0xffc355:0xffffcb);
    spark.life=.07+Math.random()*.06;
    state.effects.push(spark);
  }
}

function award(points){
  state.chain=Math.min(state.chain+1,5);
  state.chainTime=5;
  state.score+=points*state.chain;
  saveBest();
}

function damageTarget(obj,amount,point=targetPoint(obj)){
  if(obj.hp<=0)return;
  obj.hp=Math.max(0,obj.hp-amount);
  obj.hit=true;

  if(obj.hp>0){
    sparks(point);
    sound(185,.06,'triangle',.02,78);
    return;
  }
  startWreck(obj,airborne.has(obj.kind),fx);
  state.wrecks.push(obj);
  sound(160,.45,'sawtooth',.045,45);
  state.kills++;
  award(stats[obj.kind][2]);
  if(obj.kind==='radar'){
    state.radars++;
    for(const other of state.units){
      if(other.kind==='turret' && distance(obj,other)<15){
        other.disabled=true;
        other.warning=0;
      }
    }
    status('RADAR DOWN · BATTERIES OFFLINE',1.5);
  }
  if(obj===state.boss){
    state.victory=3.65;
    for(const other of state.units){
      if(other!==obj && other.hp && airborne.has(other.kind)){
        other.hp=0;
        startWreck(other,true,fx);
        state.wrecks.push(other);
      }
    }
    for(const side of [-1,1])explosion(targetPoint(obj).add(toWorld(side*4,1)));
    for(const shot of state.enemyShots)removeEffect(shot);
    state.enemyShots.length=0;
    status(state.route.boss.toUpperCase()+' DOWN',2.8);
  }
}
function fireCannon(){
  if(state.gunCooldown>0)return;
  state.gunCooldown=.087;
  state.side*=-1;
  for(const side of volley(state.player.gun,state.side)){
    state.rounds.push(launchRound(scene,state.player,side));
  }
  if(soundOn)cannonSound(audioContext);
}

function fireMissile(){
  if(state.phase!=='playing'||state.victory||state.crash||state.rocketCooldown>0)return;
  const target=missileTarget();
  if(!target){status('NO FORWARD LOCK',1.2);return;}
  state.rocketCooldown=reload[state.player.rocket];
  state.missiles.push(launchMissile(scene,state.player,target));
  if(soundOn)missileAudio(audioContext);
}

function updateFire(dt){
  const targets=activeThreats();
  state.rounds=state.rounds.filter(round=>{
    if(stepRound(round,dt,targets,(obj,hit)=>damageTarget(obj,1,hit)))return true;
    scene.remove(round.mesh,round.flash);
    return false;
  });
  state.missiles=state.missiles.filter(m=>{
    if(stepMissile(m,dt,fx)){
      damageTarget(m.target,6);
      if(soundOn)missileAudio(audioContext,true);
    }
    if(m.life>0)return true;
    removeEffect(m);
    return false;
  });
  state.enemyShots=state.enemyShots.filter(shot=>{
    shot.lane+=shot.vx*dt;
    shot.offset+=shot.vy*dt;
    const p=state.player;
    shot.height=THREE.MathUtils.damp(shot.height,p.visual.group.position.y,9,dt);
    shot.mesh.position.copy(toWorld(shot.lane,state.scroll+shot.offset,shot.height));
    if(Math.hypot(shot.lane-p.lane,shot.offset-p.offset)<1.22){
      damagePlayer(shot.lane);
    }else if(shot.offset>-11 && shot.offset<topEdge()+2 && Math.abs(shot.lane)<camera.right+2)return true;
    removeEffect(shot);
    return false;
  });
}

function shoot(lane,offset,angle,speed,color=0xff5b3b,height=state.boss?.group.position.y??4){
  const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(.21,.62,3,7),
    new THREE.MeshBasicMaterial({color,toneMapped:false}));
  const vx=Math.sin(angle)*speed,vy=-Math.cos(angle)*speed;
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),toWorld(vx,vy).normalize());
  mesh.position.copy(toWorld(lane,state.scroll+offset,height));
  scene.add(mesh);
  state.enemyShots.push({mesh,lane,offset,vx,vy,height});
}

function damagePlayer(lane){
  const p=state.player;
  if(p.invulnerable>0||state.victory||state.phase!=='playing')return;
  state.chainTime=state.chain=0;
  p.hp=Math.max(0,p.hp-13);
  p.invulnerable=1;
  p.hitSide=lane<p.lane?-1:1;
  fx.burst(toWorld(p.lane+p.hitSide*.72,p.progress+.4,p.altitude),p.hp?1:2.3);
  if(soundOn)missileAudio(audioContext,true);
  if(!p.hp){
    p.visual.group.visible=false;
    state.crash=.83;
  }
}

function updateBoss(b,dt){
  const p=state.player;
  const rage=b.hp<=b.maxHp/2;
  for(const flare of b.vents)flare.scale.z=(rage?2.1:1.6)+.32*Math.sin(b.age*34);
  const width=halfWidth();
  const span=Math.min(width-5,16);
  b.offset=Math.max(21,b.offset-11*dt);
  if(b.offset>21)return;
  b.timer-=dt;
  // Alternating fans, marked dives and a moving opening through a curtain.
  const pattern=b.phase%3;
  const center=state.level===2?canyon(b.progress).center:0;
  const path=center+Math.sin(b.age*.86)*(state.level===2?6:span);
  const x=pattern===1 && b.mark!==undefined?b.mark:path;
  b.lane+=clamp(x-b.lane,-dt*14,dt*14);
  if(b.timer<=.9 && b.mark===undefined){
    const arrival=.9+(b.offset+3-p.offset)/(rage?16:12);
    b.mark=pattern===2?dodgeGap(state.level,width,p.progress+PACE*arrival,p.lane)
      :clamp(p.lane+p.vLane*.22,-width+4,width-4);
    b.warning=pattern===1;
  }
  if(b.timer>0)return;
  if(state.level===2 && b.phase%4===1){
    spawn({kind:'dart',lane:b.lane>0?-9:9,slot:b.lane>0?-1:1});
  }
  if(state.level===3 && b.phase%5===2){
    spawn({kind:'hunter',lane:-12,slot:-1});
  }
  if(pattern===0 && state.level===3){
    for(let i=0;i<16;i++)shoot(b.lane,b.offset,i*Math.PI/8+b.age,16,0xff9950);
  }else if(pattern===0){
    for(let i=-4;i<=4;i++)shoot(b.lane,b.offset-2,i*.25,rage?19:15);
  }else if(pattern===1){
    for(const dx of [-2.4,0,2.4]){
      for(let j=0;j<3;j++)shoot(b.mark+dx,b.offset+j*2.2,0,26);
    }
  }else{
    for(let x=-width;x<=width;x+=3.25){
      if(Math.abs(x-b.mark)>4.7)shoot(x,b.offset+3,0,rage?16:12,0xff9950);
    }
  }
  sound(146,.21,'square',.024,65);
  b.phase++;
  b.mark=undefined;
  b.warning=false;
  b.timer=(rage?1.45:1.98)-state.level*.04;
}

function engage(d,dt){
  const p=state.player;
  if(d.disabled||d.offset>topEdge()-6||Math.abs(d.lane)>camera.right-1||d.offset<p.offset-4)return;
  const kind=d.kind;
  const air=airborne.has(kind);
  if(air && d.shots>=(kind==='hunter'?2:1))return;
  d.fire-=dt;
  if(!d.warning && d.fire<.52){
    d.aim=clamp(p.lane+p.vLane*.42,-halfWidth(),halfWidth());
    d.aimY=p.offset;
    d.warning=true;
  }
  if(d.fire>0)return;
  const angle=Math.atan2(d.aim-d.lane,d.offset-d.aimY);
  const fan=kind==='hunter'||kind==='turret'?1:0;
  for(let i=-fan;i<=fan;i++){
    shoot(d.lane,d.offset,angle+i*.22,17+Math.min(state.level,6),0xff5b3b,d.group.position.y+(air?0:1.4));
  }
  sound(185,.11,'square',.014,105);
  d.shots++;
  d.fire=air?1.3:1.77;
  d.warning=false;
}

function updateEnemies(dt){
  const p=state.player;
  while(state.plan.length && state.clock>=state.plan[0].at)spawn(state.plan.shift());
  for(const d of state.units){
    if(state.crash)break;
    if(!d.hp)continue;
    d.age+=dt;
    const kind=d.kind;
    const air=airborne.has(kind);
    if(air){
      if(kind==='boss')updateBoss(d,dt);
      else attackRun(d,p,halfWidth(),dt);
      d.progress=state.scroll+d.offset;
      const yaw=kind==='hunter'?Math.atan2(p.lane-d.lane,p.offset-d.offset):Math.atan2(d.vx,d.vy||-1);
      d.group.rotation.set(0,Math.PI/4-yaw,-d.vx*.013,'YXZ');
      if(d.rotor){
        d.rotor.rotation.y+=dt*27;
        d.tailRotor.rotation.x+=dt*35;
      }
      const walls=state.level===2?canyon(d.progress):null;
      const aboveRim=walls && (d.lane<walls.left || d.lane>walls.right);
      const altitude=aboveRim?7.6:kind==='boss'?5:4;
      d.height=THREE.MathUtils.damp(d.height??altitude,altitude,6,dt);
      d.group.position.copy(toWorld(d.lane,d.progress,d.height));
    }else{
      if(kind==='patrol'){
        d.progress+=dt*3;
        d.lane=road(d.progress,state.level);
        d.group.position.copy(toWorld(d.lane,d.progress,groundHeight(d.lane,d.progress)+.42));
        d.group.rotation.y=Math.PI/4-Math.atan(road(d.progress+.5,state.level)-road(d.progress-.5,state.level));
      }
      if(d.head)d.head.rotation.y=Math.PI/4-Math.atan2(p.lane-d.lane,p.progress-d.progress)-d.group.rotation.y;
      d.offset=d.progress-state.scroll;
    }
    const gap=distance(p,d);
    if(supply(kind)){
      d.group.position.y=2.4+.25*Math.sin(d.age*4);
      if(gap<3.1){
        d.hp=0;
        status(collect(p,kind),1.8);
        if(kind==='rocket')state.rocketCooldown=0;
        award(stats[kind][2]);
        sound(560,.34,'triangle',.055,1320);
      }
    }else if(kind==='pilot'){
      d.ring.scale.setScalar(1+Math.sin(d.age*5)*.11);
      if(gap<3.4){
        d.hp=0;
        state.rescued++;
        p.hp=Math.min(150,p.hp+35);
        award(stats.pilot[2]);
        sound(450,.43,'triangle',.035,840);
        status('PILOT ABOARD · HULL REPAIRED',1.5);
      }
    }else if(kind==='radar'){
      d.dishPivot.rotation.y+=dt*1.7;
      d.light.visible=Math.sin(d.age*6)>0;
    }else if(kind==='mine'){
      if(!d.announced && d.offset<topEdge()-6){
        d.announced=true;
        status('MINES · SHOOT OR CLIMB TO 5 m',2);
      }
      d.light.visible=Math.sin(d.age*12)>0;
      if(gap<2.45 && p.altitude<5){
        d.hp=0;
        explosion(targetPoint(d));
        damagePlayer(d.lane);
      }
    }else{
      if(kind!=='boss')engage(d,dt);
      if(air && gap<d.radius+.7)damagePlayer(d.lane);
    }
  }
  state.units=state.units.filter(d=>{
    if(d.hp>0 && d.offset>-16 && (d.kind!=='sweeper'||d.lane*d.slot>-camera.right-4))return true;
    if(!d.parts)retire(d);
    d.hp=0;
    return false;
  });
}
const sight=$('sight');
const hud=$('sight').parentElement;
const hudBar=hud.querySelector('.hud-top');
const ctx=sight.getContext('2d');
function drawSight(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(2,devicePixelRatio||1);
  if(sight.width!==Math.round(w*scale)||sight.height!==Math.round(h*scale)){
    sight.width=Math.round(w*scale);
    sight.height=Math.round(h*scale);
  }
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,w,h);
  const unit=w/(2*camera.right);
  const x=lane=>w/2+lane*unit;
  const screenY=point=>(1-point.clone().project(camera).y)*h/2;
  const p=state.player;
  const ceiling=hudBar.offsetHeight;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,ceiling,w,h-ceiling);
  ctx.clip();
  ctx.shadowColor='#001417';
  ctx.shadowBlur=3;
  ctx.fillStyle='#ffebaa';
  for(let range=5;range<=20;range+=3){
    ctx.beginPath();
    ctx.arc(x(p.lane),screenY(sightPoint(p,range)),1.45,0,Math.PI*2);
    ctx.fill();
  }
  ctx.font='bold '+(w<600?10:12)+'px sans-serif';
  ctx.textAlign='center';
  const lock=state.rocketCooldown<=0?missileTarget():null;
  for(const d of state.units){
    if(!d.hp)continue;
    const anchor=d.group.position.clone();
    if(!airborne.has(d.kind) && !supply(d.kind)){
      anchor.y+=d.kind==='radar'?2.65:d.kind==='pilot' ? .32:1;
    }
    const cx=x(d.lane),cy=screenY(anchor),r=d.radius*unit;
    if(supply(d.kind)){
      const gold=d.kind==='gun';
      ctx.fillStyle=ctx.strokeStyle=gold?'#ffda69':'#87e6ff';
      const label=d.kind==='gun'?'CANNON':'MISSILE';
      ctx.fillText(p[d.kind]===2?'SUPPLY':label+' +',cx,cy-2.2*unit);
      ctx.beginPath();
      ctx.lineWidth=2;
      ctx.arc(cx,cy,(1.85+.1*Math.sin(d.age*6))*unit,0,Math.PI*2);
      ctx.stroke();
      continue;
    }
    if(d.kind==='pilot'){
      ctx.fillStyle='#a7ffdf';
      ctx.fillText('RESCUE +',cx,cy-2*unit);
      ctx.strokeStyle='#71ffd5';
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.arc(cx,cy,unit*2.2,0,Math.PI*2);
      ctx.stroke();
      continue;
    }
    if(d.kind==='mine'){
      ctx.strokeStyle=p.altitude>=5?'#86ffbe':'#ff714f';
      ctx.lineWidth=1.5;
      ctx.beginPath();
      ctx.arc(cx,cy,r*1.4,0,Math.PI*2);
      ctx.stroke();
    }
    if(d.kind==='boss' && d.phase%3===2 && d.mark!==undefined){
      ctx.strokeStyle='#8dffdf';
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.moveTo(x(d.mark-3),cy);
      ctx.lineTo(x(d.mark-3),cy+unit);
      ctx.lineTo(x(d.mark+3),cy+unit);
      ctx.lineTo(x(d.mark+3),cy);
      ctx.stroke();
    }
    if(d.warning && d.kind==='boss'){
      ctx.fillStyle='#ff523445';
      ctx.fillRect(x(d.mark-3.4),cy,6.8*unit,h-cy);
      ctx.strokeStyle='#ff6640';
      ctx.strokeRect(x(d.mark-3.4),cy,6.8*unit,h-cy);
    }else if(d.warning && d.offset>p.offset-4 && d.kind!=='dart' && d.kind!=='sweeper'){
      ctx.save();
      ctx.strokeStyle='#ff8067';
      ctx.setLineDash([6,5]);
      ctx.lineDashOffset=-state.clock*34;
      ctx.beginPath();
      ctx.moveTo(cx,cy);
      ctx.lineTo(x(d.aim),screenY(toWorld(d.aim,state.scroll+d.aimY,p.visual.group.position.y)));
      ctx.stroke();
      ctx.restore();
    }
    if(d===lock){
      ctx.strokeStyle='#ffdd74';
      ctx.lineWidth=2;
      for(let i=0;i<4;i++){
        ctx.beginPath();
        ctx.arc(cx,cy,r*1.28,i*Math.PI/2+.45,i*Math.PI/2+1.12);
        ctx.stroke();
      }
    }
    if(d.kind==='boss'||d.hp<d.maxHp||d.kind==='radar'){
      const width=d.kind==='boss'?Math.min(w*.35,225):32;
      const top=d.kind==='boss'?Math.max(ceiling+7,cy-r-16):cy-r-11;
      ctx.fillStyle='#0c1b24';
      ctx.fillRect(cx-width/2-1,top-1,width+2,6);
      ctx.fillStyle=d.kind==='boss'?'#ff7555':'#ffe7a9';
      ctx.fillRect(cx-width/2,top,width*d.hp/d.maxHp,4);
    }
  }
  if(p.invulnerable>.7){
    const edge=p.hitSide<0?0:w;
    const flash=ctx.createLinearGradient(edge,0,edge-p.hitSide*w*.35,0);
    flash.addColorStop(0,'rgba(255,76,32,'+(p.invulnerable-.7)*1.5+')');
    flash.addColorStop(1,'rgba(255,76,32,0)');
    ctx.fillStyle=flash;
    ctx.fillRect(0,ceiling,w,h-ceiling);
  }
  ctx.restore();
}

function updateHud(){
  const p=state.player;
  $('score').textContent=String(state.score).padStart(6,'0');
  $('best').textContent=state.chain?('×'+Math.min(5,state.chain+1)+' NEXT · '+state.chainTime.toFixed(1)+'s'):'BEST '+String(best).padStart(6,'0');
  $('health').textContent=p.hp+'/150';
  $('health-bar').style.backgroundColor=p.hp<45?'#ff6649':p.hp<90?'#f7bd51':'#9ce6d2';
  $('health-bar').style.width=(p.hp/150*100)+'%';
  $('guns').textContent=guns[p.gun].toUpperCase();
  $('missile-tier').textContent='MISSILE '+(p.rocket+1);
  $('radars').textContent=state.radars+'/3';
  $('pilots').textContent=state.rescued+'/3';
  $('altitude').textContent=p.altitude.toFixed(1)+' m';
  $('missile').textContent=state.rocketCooldown>0?state.rocketCooldown.toFixed(1)+'s':missileTarget()?'LOCK':'READY';
  const sector=Math.min(3,Math.floor(3*state.clock/state.route.duration));
  $('progress').style.width=Math.min(100,state.clock/state.route.duration*100)+'%';
  $('objective').textContent=sector===3?'BOSS · '+state.route.boss.toUpperCase():'0'+state.level+' · '+state.route.sectors[sector].toUpperCase();
}
function showOverlay(title,copy,button,kicker){clearInput();$('overlay-title').textContent=title;$('overlay-copy').textContent=copy;$('start').textContent=button;$('overlay-kicker').textContent=kicker;overlay.hidden=false;stage.classList.add('menu-open');syncEngine();}
function start(){
  const {level,phase,score,player,entryScore}=state;
  if(phase==='won'){
    if(level<stages.length)newMission(level+1,score,player.gun,player.rocket);
    else newMission();
  }else if(phase==='lost'){
    newMission(level,entryScore,player.gun,player.rocket);
  }
  state.phase='playing';
  $('routes').hidden=true;
  overlay.hidden=true;
  stage.classList.remove('menu-open');
  syncEngine();
  $('pause').disabled=false;
  $('pause').textContent='Pause';
  status(state.level===2?'STAY BETWEEN THE CLIFFS':'FLY OVER CRATES TO UPGRADE',3);
  canvas.focus({preventScroll:true});
  sound(320,.35,'triangle',.03,610);
}

function brief(level){
  newMission(level);
  const route=state.route;
  $('routes').hidden=false;
  showOverlay(route.name,route.brief,'Launch operation ↗','OPERATION 0'+level+' / BRIEFING');
}
for(const button of $('routes').children)button.addEventListener('click',()=>brief(+button.value));

function finish(won){
  if(state.phase!=='playing')return;
  state.phase=won?'won':'lost';
  $('pause').disabled=true;
  if(won){state.score+=1000+state.player.hp*8;saveBest();}
  const recap=state.kills+' targets down · '+state.rescued+'/3 pilots rescued · '+state.score+' points';
  const next=stages[state.level];
  const title=won?(next?'Mission complete.':'Campaign clear.'):'Aircraft lost.';
  const action=won?(next?'Next · '+next.name+' ↗':'Play again ↗'):'Retry '+state.route.name+' ↗';
  showOverlay(title,recap,action,won?'MISSION CLEAR':'MISSION FAILED');
  $('routes').hidden=false;
  sound(won?380:210,.6,won?'triangle':'sawtooth',.04,won?860:75);
  updateHud();
}
function togglePause(){if(state.phase==='playing'){state.phase='paused';$('pause').textContent='Resume';showOverlay('Flight paused.','The helicopter is holding position.','Resume flight ↗','OPERATION ON HOLD');}else if(state.phase==='paused'){state.phase='playing';overlay.hidden=true;stage.classList.remove('menu-open');syncEngine();$('pause').textContent='Pause';canvas.focus({preventScroll:true});}}

function update(dt){
  if(state.phase!=='playing')return;
  const p=state.player;
  fx.step(dt);
  if(state.crash){
    state.crash-=dt;
    if(state.crash<=0)finish(false);
    return;
  }
  state.clock+=dt;
  const sector=Math.min(3,Math.floor(3*state.clock/state.route.duration));
  if(state.sector!==sector){
    state.sector=sector;
    if(sector<3)status(state.route.sectors[sector].toUpperCase()+' · INCOMING WAVE',2);
  }
  state.chainTime=Math.max(0,state.chainTime-dt);
  if(!state.chainTime)state.chain=0;
  p.invulnerable=Math.max(0,p.invulnerable-dt);
  state.gunCooldown=Math.max(0,state.gunCooldown-dt);
  state.rocketCooldown=Math.max(0,state.rocketCooldown-dt);
  state.scroll=state.clock*PACE;
  world.follow(state.scroll);
  fly(p,held,dt,state.clock,state.scroll,halfWidth());
  const kick=Math.max(0,p.invulnerable-.58);
  p.visual.group.rotation.z+=p.hitSide*kick*Math.sin(kick*19)*.68;
  if(state.level===2){
    const walls=canyon(p.progress);
    const safe=clamp(p.lane,walls.left+1.4,walls.right-1.4);
    if(safe!==p.lane){
      const side=p.lane<safe?-1:1;
      damagePlayer(p.lane+side);
      p.lane=safe-side*.35;
      p.vLane=-side*6;
      p.visual.group.position.copy(toWorld(p.lane,p.progress,p.altitude));
    }
  }
  if(state.level===3)p.visual.group.position.y+=1;
  fx.trail(p,dt);
  world.downwash(p,dt);
  const firing=held.has('Space')||held.has('KeyJ')||mouse.down||mouse.tap;
  if(firing && !state.victory){fireCannon();mouse.tap=false;}

  state.wrecks=state.wrecks.filter(d=>{
    if(updateWreck(d,dt,state.scroll,fx,()=>{if(soundOn)missileAudio(audioContext,true)}))return true;
    retire(d);
    return false;
  });
  if(!state.victory)updateEnemies(dt);
  else state.units=state.units.filter(d=>d.hp>0);
  if(state.phase!=='playing'||state.crash)return;
  updateFire(dt);
  if(state.phase!=='playing'||state.crash)return;
  if(state.victory){
    state.victory-=dt;
    if(state.victory<=0){finish(true);return;}
  }
  for(const effect of state.effects){
    effect.life-=dt;
    if(effect.group){
      for(const particle of effect.particles){
        particle.mesh.position.addScaledVector(particle.v,dt);
        particle.v.y-=dt*7;
        particle.mesh.material.opacity=Math.max(0,effect.life/.65);
      }
    }else effect.mesh.material.opacity=Math.max(0,effect.life/.13);
  }
  state.effects=state.effects.filter(effect=>{
    if(effect.life>0)return true;
    removeEffect(effect);
    return false;
  });
  state.messageTime-=dt;
  if(state.messageTime<=0)$('stage-status').textContent='';
}

function frame(now){
  let elapsed=clamp((now-previous)/1000,0,.1);
  previous=now;
  while(elapsed>0){
    const dt=Math.min(1/60,elapsed);
    update(dt);
    elapsed-=dt;
  }
  if(soundOn && state.phase==='playing' && !document.hidden)rotor?.(state.player,true);
  renderer.render(scene,camera);
  if(state.phase==='playing'){updateHud();drawSight();}
  requestAnimationFrame(frame);
}
brief(1);
requestAnimationFrame(frame);

canvas.addEventListener('pointerdown',event=>{
  event.preventDefault();
  if(event.button===2)fireMissile();
  if(event.button===0){mouse.down=true;mouse.tap=true;}
  canvas.setPointerCapture(event.pointerId);
});
for(const type of ['pointerup','pointercancel','lostpointercapture']){
  canvas.addEventListener(type,()=>{mouse.down=false;});
}
canvas.addEventListener('contextmenu',event=>event.preventDefault());

$('start').addEventListener('click',()=>{if(state.phase==='paused')togglePause();else start();});
$('pause').addEventListener('click',togglePause);
$('sound').addEventListener('click',()=>{soundOn=!soundOn;syncEngine();$('sound').textContent=soundOn?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(soundOn));});
const controls=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyJ','KeyK','KeyQ','KeyE','KeyR','KeyF','PageUp','PageDown','ShiftLeft','ShiftRight']);
document.addEventListener('keydown',event=>{
  if(controls.has(event.code) && state.phase==='playing'){
    event.preventDefault();
    if(!event.repeat){
      held.add(event.code);
      if(event.code==='Space'||event.code==='KeyJ')mouse.tap=true;
      if(event.code==='KeyK')fireMissile();
    }
  }
  if(event.repeat)return;
  if(event.code==='KeyP')togglePause();
  if(event.code==='KeyM')$('sound').click();
  if(event.code==='Enter'&&!overlay.hidden && !event.target.closest?.('#routes')){
    event.preventDefault();
    $('start').click();
  }
});
document.addEventListener('keyup',event=>held.delete(event.code));
window.addEventListener('blur',clearInput);
for(const button of document.querySelectorAll('[data-control]')){
  const code=button.dataset.control;
  button.addEventListener('pointerdown',event=>{
    event.preventDefault();
    if(state.phase!=='playing')return;
    button.setPointerCapture(event.pointerId);
    if(code==='KeyK'){fireMissile();return;}
    if(code==='Space')mouse.tap=true;
    held.add(code);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    button.addEventListener(type,()=>held.delete(code));
  }
}
function fitFlightView(){
  world.resize();
  hud.style.left=canvas.offsetLeft+'px';
  hud.style.top=canvas.offsetTop+'px';
  hud.style.width=canvas.offsetWidth+'px';
  hud.style.height=canvas.offsetHeight+'px';
}
const resizeFlight=new ResizeObserver(fitFlightView);
resizeFlight.observe(canvas);
resizeFlight.observe(stage);
new MutationObserver(fitFlightView).observe(stage,{attributes:true,attributeFilter:['class']});
