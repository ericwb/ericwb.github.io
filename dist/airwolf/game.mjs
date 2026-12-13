import * as THREE from './vendor/three.module.js';
import {
  createScene, createAirwolf, createTruck, createHelicopter, createStation, createRelay, createPatrol, createTurret, createPilot,
  createPad, createBuilding, createExplosion, createTracer,
  toWorld, groundHeight,
} from './scene.mjs?v=manual-flight';
import { fly, forward, sightPoint, launchRound, stepRound, cannonSound } from './flight.mjs?v=manual-flight';

const $ = id => document.getElementById(id);
const canvas = $('game');
const overlay = $('overlay');
const stage = $('stage');
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const distance = (a,b) => Math.hypot(a.lane-b.lane,a.progress-b.progress);
const held = new Set();
const world = createScene(canvas);
const {scene,camera,renderer} = world;
const mouse={down:false,tap:false};
let audioContext, soundOn=true, best=0, state, previous=performance.now(), cameraLane=0, cameraProgress=0;
try {best=Number(localStorage.getItem('airwolf-best'))||0;} catch {}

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
const sizes = {
  radar:[1.6,0,5], turret:[1.38,0,1.85], patrol:[1.42,0,2.36],
  drone:[1.55,-1.08,1.08], relay:[1.53,0,2.94]
};
function addObject(kind,lane,progress,hp,visual){
  const [radius,bottom,top]=sizes[kind]||[1,0,1];
  return {kind,lane,progress,hp,maxHp:hp,radius,bottom,top,...visual,
    fire:1.4,burst:0,warning:0,clock:0};
}

function clearInput(){
  held.clear();
  mouse.down=false;
  mouse.tap=false;
}

function removeEffect(effect){
  const node=effect.group||effect.mesh;
  scene.remove(node);
  node.traverse(child=>{
    if(!child.isMesh && !child.isLine)return;
    child.geometry.dispose();
    child.material.dispose();
  });
}

function newMission(level=1,score=0){
  if(state){
    for(const object of [...state.radars,...state.turrets,...state.relays,...state.pilots,
      ...state.buildings,state.pad,state.convoy,...state.drones])scene.remove(object.group);
    for(const effect of [...state.effects,...state.enemyShots,...state.missiles])removeEffect(effect);
    for(const round of state.rounds)scene.remove(round.mesh,round.flash);
    scene.remove(state.player.visual.group,state.player.visual.shadow);
  }
  clearInput();
  const mirror=level%2===0?-1:1;
  const radars=[[0,30],[-4*mirror,76],[2*mirror,122]].map(([lane,progress],index)=>
    addObject('radar',lane,progress,8+index*2,createStation(scene,lane,progress)));
  const turrets=[[-8,36],[1,68],[-13,87],[13,115],[-5,134]].map(([lane,progress])=>
    addObject('turret',lane,progress,4,createTurret(scene,lane,progress)));
  for(const progress of [64,108]){
    const patrol=addObject('patrol',-9,progress,5,createPatrol(scene,-9,progress));
    patrol.origin=progress;
    turrets.push(patrol);
  }
  const relays=[[-5,112],[14,128]].map(([lane,progress])=>
    addObject('relay',lane,progress,5,createRelay(scene,lane,progress)));
  const shield=new THREE.Mesh(new THREE.SphereGeometry(3.6,32,16,0,Math.PI*2,0,Math.PI/2),
    new THREE.MeshBasicMaterial({color:0x44cfff,transparent:true,opacity:.24,depthWrite:false}));
  shield.scale.y=1.6;
  radars[2].group.add(shield);
  radars[2].shield=shield;
  const pilots=[[-6,52],[14,97]].map(([lane,progress])=>({
    ...addObject('pilot',lane,progress,1,createPilot(scene,lane,progress)),saved:false,hold:0
  }));
  const buildings=[[-15,59],[15,106],[-14,73],[0,131]].map(([lane,progress])=>
    addObject('building',lane,progress,1,createBuilding(scene,lane,progress)));
  const pad=addObject('pad',0,153,1,createPad(scene,0,153));
  const visual=createAirwolf();
  visual.group.scale.setScalar(1.35);
  scene.add(visual.group,visual.shadow);
  const player={lane:0,progress:0,vLane:0,vProgress:0,hp:150,invulnerable:0,visual,
    altitude:3.2,yaw:0,turnTime:0,bank:0};
  state={phase:'ready',level,score,player,radars,turrets,relays,pilots,buildings,pad,drones:[],
    effects:[],enemyShots:[],rounds:[],missiles:[],gunCooldown:0,gunHeat:0,overheated:false,
    rocketCooldown:0,spawnTimer:8,clock:0,messageTime:0,side:1};
  state.convoy={group:createTruck(),lane:-9,progress:119,hp:100,started:false,wave:0};
  scene.add(state.convoy.group);
  placeTruck(state.convoy);
  cameraLane=0;cameraProgress=4;
  fly(player,held,0,0);
  world.follow(0,4);
  updateHud();
}

function activeThreats(){
  return [...state.radars,...state.turrets,...state.relays,...state.drones].filter(o=>o.hp>0);
}

function missileTarget(){
  const p=state.player;
  const heading=forward(p);
  let best=null,rank=Infinity;
  for(const obj of activeThreats()){
    if(obj.shield?.visible)continue;
    const range=distance(p,obj);
    if(range>22 || range<.1)continue;
    const alignment=heading.dot(toWorld(obj.lane-p.lane,obj.progress-p.progress))/range;
    const cost=range+40*(1-alignment);
    if(alignment>.87 && cost<rank){best=obj;rank=cost;}
  }
  return best;
}

function targetPoint(obj){
  const point=obj.group.position.clone();
  point.y+=(obj.bottom+obj.top)/2;
  return point;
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

function damageTarget(obj,amount,point=targetPoint(obj)){
  if(obj.hp<=0)return;
  if(obj.shield?.visible){
    obj.shield.material.opacity=.72;
    if(state.messageTime<.6)status('SHIELD ACTIVE · DESTROY BOTH RELAYS',1.4);
    return;
  }
  obj.hp=Math.max(0,obj.hp-amount);
  if(obj.hp>0){
    if(amount===1)sparks(point);else explosion(point,0xffd08b);
    sound(185,.06,'triangle',.02,78);
    return;
  }
  obj.group.visible=false;
  explosion(targetPoint(obj),0xff9640);
  sound(160,.45,'sawtooth',.045,45);
  const rewards={radar:600,drone:300,patrol:450,relay:400,turret:350};
  state.score+=rewards[obj.kind];
  saveBest();
  const remaining=state.relays.filter(r=>r.hp>0).length;
  state.radars[2].shield.visible=remaining>0;
  const messages={radar:'RADAR SILENCED',drone:'GUNSHIP DOWN',patrol:'PATROL STOPPED',
    turret:'BATTERY DOWN',relay:remaining?'ONE RELAY LEFT':'SHIELD DOWN · RADAR EXPOSED'};
  status(messages[obj.kind],1.6);
}

function fireCannon(){
  if(state.gunCooldown>0 || state.overheated)return;
  state.gunCooldown=.087;
  state.gunHeat=Math.min(1,state.gunHeat+.064);
  if(state.gunHeat>=1){
    state.overheated=true;
    status('CANNON COOLING',1.5);
  }
  state.side*=-1;
  state.rounds.push(launchRound(scene,state.player,state.side));
  if(soundOn)cannonSound(audioContext);
}

function fireMissile(){
  if(state.phase!=='playing'||state.rocketCooldown>0)return;
  const target=missileTarget();
  if(!target){status('FACE A TARGET WITHIN 22 m',1.2);return;}
  state.rocketCooldown=4.2;
  const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(.12,.48,3,8),
    new THREE.MeshStandardMaterial({color:0xf5e8c8,emissive:0xc87831,emissiveIntensity:.55}));
  mesh.position.copy(sightPoint(state.player,1));
  scene.add(mesh);
  state.missiles.push({mesh,target,life:2});
  sound(630,.32,'sawtooth',.025,170);
}

function updateFire(dt){
  const targets=activeThreats();
  state.rounds=state.rounds.filter(round=>{
    if(stepRound(round,dt,targets,(obj,hit)=>damageTarget(obj,1,hit),pos=>explosion(pos,0xba9862)))return true;
    scene.remove(round.mesh,round.flash);
    return false;
  });
  state.missiles=state.missiles.filter(m=>{
    m.life-=dt;
    const delta=targetPoint(m.target).sub(m.mesh.position);
    if(m.target.hp>0 && m.life>0){
      if(delta.length()>dt*32+.4){
        delta.normalize();
        m.mesh.position.addScaledVector(delta,dt*32);
        m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta);
        return true;
      }
      damageTarget(m.target,6);
    }
    removeEffect(m);
    return false;
  });
  state.enemyShots=state.enemyShots.filter(shot=>{
    shot.life-=dt;
    shot.mesh.position.addScaledVector(shot.velocity,dt);
    const delta=shot.mesh.position.clone().sub(state.player.visual.group.position);
    if(Math.abs(delta.y)<1.02 && Math.hypot(delta.x,delta.z)<1.58){
      damagePlayer();
    }else if(shot.life>0 && shot.mesh.position.y>0)return true;
    removeEffect(shot);
    return false;
  });
}

function shootEnemy(obj){
  const origin=targetPoint(obj);
  const p=state.player;
  const speed=15+Math.min(state.level,6);
  const lead=Math.min(.8,distance(p,obj)/speed)*.8;
  const aim=p.visual.group.position.clone().add(toWorld(p.vLane*lead,p.vProgress*lead));
  const velocity=aim.sub(origin).normalize().multiplyScalar(speed);
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(.19,8,6),
    new THREE.MeshBasicMaterial({color:0xff5426,toneMapped:false}));
  mesh.position.copy(origin);
  scene.add(mesh);
  state.enemyShots.push({mesh,velocity,life:1.85});
  sound(185,.11,'square',.015,105);
}

function damagePlayer(){const p=state.player;if(p.invulnerable>0)return;p.hp=Math.max(0,p.hp-11);p.invulnerable=.55;explosion(p.visual.group.position.clone(),0xff8f67);sound(280,.3,'sawtooth',.035,95);status('HULL HIT · '+p.hp+'/150');if(p.hp<=0)finish(false);}
function rescue(pilot){pilot.saved=true;pilot.group.visible=false;state.score+=850;state.player.hp=Math.min(150,state.player.hp+25);saveBest();explosion(targetPoint(pilot),0x8cf2d8);sound(450,.43,'triangle',.035,840);status('PILOT ABOARD · HULL REPAIRED',2.7);}
function placeTruck(truck){
  truck.group.position.copy(toWorld(truck.lane,truck.progress,groundHeight(truck.lane,truck.progress)));
  truck.group.rotation.y=Math.PI/4;
}
function escort(dt){
  const truck=state.convoy;
  if(state.pilots.some(pilot=>!pilot.saved)||state.radars.some(radar=>radar.hp>0))return;
  if(!truck.started){
    if(distance(state.player,truck)>7)return;
    truck.started=true;
    state.player.hp=Math.min(150,state.player.hp+35);
    status('FIELD REPAIR · GUARD THE TRUCK',3);
  }
  if(truck.progress>=153)return;
  truck.progress=Math.min(153,truck.progress+dt*2.6);
  truck.lane=-9*(153-truck.progress)/34;
  placeTruck(truck);
  if(truck.wave<3 && truck.progress>=120+truck.wave*11){
    const side=truck.wave%2===0?1:-1;
    truck.wave++;
    const visual=createHelicopter(0xa75f4e,true);
    scene.add(visual.group);
    const raider=addObject('drone',clamp(truck.lane+side*15,-17,17),truck.progress+10,6,visual);
    Object.assign(raider,{clock:0,raider:true,side,altitude:3.5,fire:2.8});
    state.drones.push(raider);
    status(side>0?'INTERCEPTOR FROM THE RIGHT':'INTERCEPTOR FROM THE LEFT',2);
  }
}
function missionObjective(){
  const todo=[...state.radars.filter(o=>o.hp>0 && !o.shield?.visible),
    ...state.pilots.filter(o=>!o.saved),...state.relays.filter(o=>o.hp>0)];
  return todo.sort((a,b)=>a.progress-b.progress)[0]||(state.convoy.progress<153?state.convoy:state.pad);
}

const sight=$('sight');
const hud=$('sight').parentElement;
const hudBar=hud.querySelector('.hud-top');
const ctx=sight.getContext('2d');
function drawSight(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w || !h)return;
  const scale=Math.min(2,devicePixelRatio||1);
  if(sight.width!==Math.round(w*scale)||sight.height!==Math.round(h*scale)){
    sight.width=Math.round(w*scale);
    sight.height=Math.round(h*scale);
  }
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.shadowColor='#001417';
  ctx.shadowBlur=3;
  const project=point=>{
    const v=point.project(camera);
    return [(v.x+1)*w/2,(1-v.y)*h/2];
  };
  const p=state.player,goal=missionObjective();
  const ceiling=hudBar.offsetHeight+18;
  const lock=state.rocketCooldown<=0?missileTarget():null;
  ctx.fillStyle='#ffebaa';
  for(const range of [5,8,11,14,17,20]){
    const [x,y]=project(sightPoint(p,range));
    ctx.beginPath();
    ctx.arc(x,y,range===11?5:1.6,0,Math.PI*2);
    ctx.strokeStyle='#ffebaa';
    ctx.lineWidth=1.6;
    if(range===11)ctx.stroke();else ctx.fill();
  }
  ctx.font='bold '+(w<600?10:12)+'px sans-serif';
  ctx.textAlign='center';
  for(const obj of [...activeThreats(),...state.pilots.filter(a=>!a.saved),state.convoy,state.pad]){
    if(!obj.maxHp && obj!==goal)continue;
    if(obj.kind==='pad' && goal!==obj)continue;
    const point=obj.group.position.clone();
    point.y+=(obj.top??2)+.7;
    const [x,rawY]=project(point);
    if(x<0||x>w||rawY< -46||rawY>h)continue;
    const y=Math.max(rawY,ceiling);
    const color=obj.warning?'#ff8051':obj===goal?'#92ffdb':obj===lock?'#ffe489':'#fff5e0';
    ctx.fillStyle='#102128c9';
    const width=w<600?28:42;
    ctx.fillRect(x-width/2-1,y-1,width+2,6);
    ctx.fillStyle=color;
    ctx.fillRect(x-width/2,y,width*obj.hp/(obj.maxHp||100),4);
    const tip=obj.shield?.visible?'SHIELD':obj===goal?objectiveName(obj):'';
    const label=obj.warning ? '⚠ BURST' : obj===lock ? (tip ? '◆ '+tip : '◆ LOCK') : tip;
    if(label)ctx.fillText(label,x,y-5);
    if(!obj.maxHp || obj.kind==='pilot' || obj.kind==='pad')continue;
    const range=distance(obj,p);
    const yShot=sightPoint(p,range).y-obj.group.position.y;
    if(range<23 && (obj===goal||obj===lock) && (yShot>obj.top||yShot<obj.bottom)){
      ctx.fillText(yShot>obj.top?'↓ LOWER':'↑ CLIMB',x,y+17);
    }
  }
}

function objectiveName(obj){
  if(obj===state.convoy)return obj.started?'ESCORT':'RENDEZVOUS';
  if(obj===state.pad)return 'EXTRACT';
  if(obj.kind==='pilot')return 'RESCUE';
  return obj.kind==='relay'?'RELAY':'RADAR';
}

function updateHud(){
  const p=state.player;
  $('score').textContent=String(state.score).padStart(6,'0');
  $('best').textContent=String(best).padStart(6,'0');
  $('health').textContent=p.hp+'/150';
  $('health-bar').style.width=(p.hp/150*100)+'%';
  $('radars').textContent=state.radars.filter(o=>o.hp<=0).length+'/3';
  $('pilots').textContent=state.pilots.filter(o=>o.saved).length+'/2';
  $('altitude').textContent=p.altitude.toFixed(1)+' m';
  $('gun-heat').value=state.gunHeat;
  $('missile').textContent=state.rocketCooldown>0?state.rocketCooldown.toFixed(1)+'s':missileTarget()?'LOCK':'READY';
  const goal=missionObjective();
  const angle=Math.atan2(goal.lane-p.lane,goal.progress-p.progress);
  const arrows=['↑','↗','→','↘','↓','↙','←','↖'];
  const arrow=arrows[(Math.round(angle/(Math.PI/4))+8)%8];
  const health=goal===state.convoy && goal.started?' '+goal.hp+'%':'';
  $('objective').textContent=arrow+' '+objectiveName(goal)+health+' · '+Math.ceil(distance(goal,p))+' m';
}

function showOverlay(title,copy,button,kicker){clearInput();$('overlay-title').textContent=title;$('overlay-copy').textContent=copy;$('start').textContent=button;$('overlay-kicker').textContent=kicker;overlay.hidden=false;stage.classList.add('menu-open');}
function start(){if(state.phase==='won')newMission(state.level+1,state.score);else if(state.phase==='lost')newMission(state.level);state.phase='playing';overlay.hidden=true;stage.classList.remove('menu-open');$('pause').disabled=false;$('pause').textContent='Pause';status('FOLLOW THE GOLD DOTS · FIRE IN BURSTS',3);canvas.focus({preventScroll:true});sound(320,.35,'triangle',.03,610);}
function finish(won){if(state.phase!=='playing')return;state.phase=won?'won':'lost';$('pause').disabled=true;if(won){state.score+=1000+state.player.hp*8;saveBest();showOverlay('Mission complete.','Both pilots and the convoy made it to extraction. Ready for the next operation?','Next operation ↗','MISSION CLEAR');sound(380,.7,'triangle',.04,860);}else{showOverlay(state.convoy.hp?'Aircraft lost.':'Convoy lost.',state.convoy.hp?'Your crew can make another run.':'Intercept the gunships before they close on the truck.','Retry operation ↗','MISSION FAILED');sound(210,.6,'sawtooth',.04,75);}updateHud();}
function togglePause(){if(state.phase==='playing'){state.phase='paused';$('pause').textContent='Resume';showOverlay('Flight paused.','The helicopter is holding position.','Resume flight ↗','OPERATION ON HOLD');}else if(state.phase==='paused'){state.phase='playing';overlay.hidden=true;stage.classList.remove('menu-open');$('pause').textContent='Pause';canvas.focus({preventScroll:true});}}

function engage(obj,dt){
  const range=distance(state.player,obj);
  // Low flight shortens ground units' acquisition range, but puts the
  // helicopter at the height of the batteries. Airborne patrols still follow.
  const detection=obj.kind==='drone'?19:Math.min(19,8+state.player.altitude*2.8);
  if(range>detection){
    obj.burst=0;
    obj.fire=1.25;
    obj.warning=0;
    return;
  }
  obj.fire-=dt;
  obj.warning=obj.burst===0 && obj.fire<.65;
  if(obj.fire>0)return;
  if(!obj.burst)obj.burst=obj.kind==='drone'?2:3;
  shootEnemy(obj);
  obj.burst--;
  obj.fire=obj.burst ? .21 : Math.max(1.7,3.3-state.level*.2)+Math.random()*.55;
}

function spawnInterceptor(side){
  const p=state.player;
  const lane=clamp(p.lane+side*14,-17,17);
  const progress=p.progress+(p.progress>134?-15:15);
  const visual=createHelicopter(0xb45539,true);
  scene.add(visual.group);
  state.drones.push({...addObject('drone',lane,progress,4,visual),side,altitude:4.3});
}

function updateEnemies(dt){
  const p=state.player;
  const shield=state.radars[2].shield;
  shield.material.opacity=THREE.MathUtils.damp(shield.material.opacity,.21+.06*Math.sin(state.clock*4),7,dt);
  for(const radar of state.radars){
    if(radar.hp<=0)continue;
    radar.dishPivot.rotation.y+=dt*1.1;
    radar.light.visible=Math.sin(state.clock*5)>0;
    if(radar===state.radars[1] && !radar.alerted && distance(p,radar)<24){
      radar.alerted=true;
      spawnInterceptor(p.lane>0?-1:1);
      status('RADAR CONTACT · INTERCEPTOR INBOUND',1.8);
    }
  }
  for(const unit of state.turrets){
    if(unit.hp<=0)continue;
    if(unit.kind==='patrol'){
      unit.clock+=dt*.48;
      unit.progress=unit.origin+Math.sin(unit.clock)*8;
      unit.lane=-10+2*Math.sin(unit.progress/32);
      unit.group.position.copy(toWorld(unit.lane,unit.progress,groundHeight(unit.lane,unit.progress)+.39));
      unit.group.rotation.y=Math.PI/4+(Math.cos(unit.clock)<0?Math.PI:0);
    }
    unit.head.rotation.y=Math.PI/4-Math.atan2(p.lane-unit.lane,p.progress-unit.progress)-unit.group.rotation.y;
    engage(unit,dt);
  }
  state.spawnTimer-=dt;
  if(state.spawnTimer<=0 && !state.convoy.started && state.drones.filter(d=>d.hp>0).length<2){
    spawnInterceptor(p.lane>0?-1:1);
    state.spawnTimer=Math.max(8,16-state.level);
  }
  for(const d of state.drones){
    if(d.hp<=0)continue;
    d.clock+=dt;
    const truck=state.convoy;
    const attacking=d.raider && truck.progress<153;
    if(!d.raider && (truck.started || d.clock>14)){
      // A missed pass ends with a visible breakaway instead of an endless chase.
      d.progress+=dt*10;
      d.lane+=dt*d.side*7;
      d.group.position.copy(toWorld(d.lane,d.progress,d.altitude));
      d.group.rotation.y=Math.PI/4-Math.atan2(d.side*7,10);
      d.rotor.rotation.y+=dt*27;
      d.tailRotor.rotation.x+=dt*35;
      d.warning=false;
      continue;
    }
    const target=attacking?truck:p;
    const side=d.side;
    // Sweep across the player's course, break away, and return on the flank.
    const phase=d.clock*.69;
    const lateral=attacking?side*(5+3*Math.cos(phase)):side*11*Math.cos(phase);
    const ahead=attacking?5+4*Math.sin(phase):9*Math.sin(phase)+p.vProgress*.48;
    const dx=clamp(target.lane+lateral,-17,17)-d.lane;
    const dz=clamp(target.progress+ahead,-7,162)-d.progress;
    const step=Math.min(1,dt*1.6,dt*8/Math.max(.01,Math.hypot(dx,dz)));
    d.lane+=dx*step;
    d.progress+=dz*step;
    const desired=attacking?3.5:clamp(p.altitude+.75*Math.sin(phase*2),2.2,6.8);
    d.altitude=THREE.MathUtils.damp(d.altitude,desired,1.5,dt);
    d.group.position.copy(toWorld(d.lane,d.progress,groundHeight(d.lane,d.progress)+d.altitude));
    const yaw=Math.PI/4-Math.atan2(target.lane-d.lane,target.progress-d.progress);
    const diff=yaw-d.group.rotation.y;
    d.group.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*6);
    d.group.rotation.z=.16*Math.sin(phase);
    d.rotor.rotation.y+=dt*27;
    d.tailRotor.rotation.x+=dt*35;
    if(!attacking){engage(d,dt);continue;}
    d.fire-=dt;
    d.warning=d.fire<.7;
    if(d.fire<=0 && distance(d,truck)<11){
      d.fire=2.1;
      state.effects.push(createTracer(scene,targetPoint(d),truck.group.position.clone(),0xff5533));
      truck.hp=Math.max(0,truck.hp-12);
      if(!truck.hp){finish(false);return;}
    }
  }
  state.drones=state.drones.filter(d=>{
    if(d.hp>0 && (d.raider || (d.clock<24 && distance(d,p)<41)))return true;
    scene.remove(d.group);
    return false;
  });
}

function pickups(dt){
  const p=state.player;
  for(const pilot of state.pilots){
    if(pilot.saved)continue;
    pilot.ring.scale.setScalar(1+Math.sin(state.clock*4)*.08);
    pilot.beacon.intensity=1.8+Math.sin(state.clock*5)*.5;
    if(distance(pilot,p)>4.2){pilot.hold=0;continue;}
    const low=p.altitude<=3;
    const steady=Math.hypot(p.vLane,p.vProgress)<4;
    pilot.hold=low && steady ? pilot.hold+dt : 0;
    if(pilot.hold>=.8){rescue(pilot);continue;}
    status(!low?'DESCEND TO 3 m':!steady?'HOVER TO RESCUE':'WINCH · '+Math.floor(pilot.hold*125)+'%',.25);
  }
  if(distance(p,state.pad)<3.7 && state.convoy.progress>=153){
    if(p.altitude<=3)finish(true);
    else status('DESCEND TO 3 m TO EXTRACT',.4);
  }
}

function update(dt){
  if(state.phase!=='playing')return;
  const p=state.player;
  state.clock+=dt;
  p.invulnerable=Math.max(0,p.invulnerable-dt);
  state.gunCooldown=Math.max(0,state.gunCooldown-dt);
  state.rocketCooldown=Math.max(0,state.rocketCooldown-dt);
  fly(p,held,dt,state.clock);
  const firing=held.has('Space')||held.has('KeyJ')||mouse.down||mouse.tap;
  const cooling=firing && !state.overheated ? .09 : .56;
  state.gunHeat=Math.max(0,state.gunHeat-dt*cooling);
  if(state.gunHeat<.12)state.overheated=false;
  if(firing){fireCannon();mouse.tap=false;}

  escort(dt);
  updateEnemies(dt);
  if(state.phase!=='playing')return;
  updateFire(dt);
  if(state.phase!=='playing')return;
  pickups(dt);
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
  cameraLane=THREE.MathUtils.damp(cameraLane,p.lane+Math.sin(p.yaw)*4,5,dt);
  cameraProgress=THREE.MathUtils.damp(cameraProgress,p.progress+Math.cos(p.yaw)*6-2,5,dt);
  world.follow(cameraLane,cameraProgress);
  updateHud();
}

function frame(now){
  let elapsed=clamp((now-previous)/1000,0,.1);
  previous=now;
  while(elapsed>0){
    const dt=Math.min(1/60,elapsed);
    update(dt);
    elapsed-=dt;
  }
  renderer.render(scene,camera);
  if(state.phase==='playing')drawSight();
  requestAnimationFrame(frame);
}
newMission();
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
$('sound').addEventListener('click',()=>{soundOn=!soundOn;$('sound').textContent=soundOn?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(soundOn));});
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
  if(event.code==='Enter'&&!overlay.hidden){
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
