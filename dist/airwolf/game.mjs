import * as THREE from './vendor/three.module.js';
import {
  createScene, createAirwolf, createTruck, createHelicopter, createRadar, createTurret, createPilot,
  createPad, createBuilding, createExplosion, createTracer,
  toWorld, fromWorld, groundHeight,
} from './scene.mjs?v=blender-flight';

const $ = id => document.getElementById(id);
const canvas = $('game');
const overlay = $('overlay');
const stage = $('stage');
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const distance = (a,b) => Math.hypot(a.lane-b.lane,a.progress-b.progress);
const held = new Set();
const world = createScene(canvas);
const {scene,camera,renderer} = world;
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0,1,0),0);
const mouse = {active:false,down:false,aim:null};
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
function status(message,seconds=2.5){state.message=message;state.messageTime=seconds;$('stage-status').textContent=message;}
function saveBest(){if(state.score<=best)return;best=state.score;try{localStorage.setItem('airwolf-best',String(best));}catch{}}
function addObject(kind,lane,progress,hp,visual){return {kind,lane,progress,hp,...visual,fire:2+Math.random()*2};}

function newMission(level=1,score=0){
  if(state){for(const object of [...state.radars,...state.turrets,...state.pilots,...state.buildings,state.pad,state.convoy,...state.drones])if(object?.group)scene.remove(object.group);for(const effect of state.effects)scene.remove(effect.group||effect.mesh);for(const shot of state.enemyShots)scene.remove(shot.mesh);for(const missile of state.missiles)scene.remove(missile.mesh);scene.remove(state.player.visual.group,state.player.visual.shadow);}
  const radars=[[2,30],[-3,76],[3,122]].map(([lane,progress])=>addObject('radar',lane,progress,3,createRadar(scene,lane,progress)));
  const turrets=[[-8,43],[7,87],[-7,135]].map(([lane,progress])=>addObject('turret',lane,progress,2,createTurret(scene,lane,progress)));
  const pilots=[[-9,52],[9,100]].map(([lane,progress])=>({...addObject('pilot',lane,progress,1,createPilot(scene,lane,progress)),saved:false,hold:0}));
  const buildings=[[-15,59],[14,106]].map(([lane,progress])=>addObject('building',lane,progress,1,createBuilding(scene,lane,progress)));
  const pad=addObject('pad',0,153,1,createPad(scene,0,153));
  const visual=createAirwolf();visual.group.scale.setScalar(1.35);visual.shadow.scale.setScalar(1.35);scene.add(visual.group,visual.shadow);
  const player={lane:0,progress:0,vLane:0,vProgress:0,hp:150,invulnerable:0,visual};
  state={phase:'ready',level,score,player,radars,turrets,pilots,buildings,pad,drones:[],effects:[],enemyShots:[],missiles:[],gunCooldown:0,gunHeat:0,overheated:false,rocketCooldown:0,spawnTimer:12,clock:0,message:'',messageTime:0};
  state.convoy={group:createTruck(),lane:-9,progress:119,hp:100,started:false,wave:0};
  scene.add(state.convoy.group);
  placeTruck(state.convoy);
  cameraLane=player.lane;cameraProgress=player.progress;placePlayer();world.follow(cameraLane,cameraProgress);
  updateHud();
}
newMission();

function placePlayer(){
  const p=state.player,ground=groundHeight(p.lane,p.progress),hover=Math.sin(state.clock*5)*.08;
  p.visual.group.position.copy(toWorld(p.lane,p.progress,ground+3.6+hover));
  p.visual.shadow.position.copy(toWorld(p.lane,p.progress,ground+.055));
  p.visual.shadow.visible=true;
}
function activeThreats(){return [...state.radars,...state.turrets,...state.drones].filter(object=>object.hp>0);}
function currentTarget(){
  const p=state.player,options=activeThreats().filter(object=>distance(object,p)<19);
  if(mouse.active&&mouse.aim){const pointed=options.filter(object=>distance(object,mouse.aim)<3.4).sort((a,b)=>distance(a,mouse.aim)-distance(b,mouse.aim))[0];if(pointed)return pointed;}
  return options.sort((a,b)=>distance(a,p)-distance(b,p)-(a.kind==='radar'?1.5:0))[0]||null;
}
function targetPoint(object){return toWorld(object.lane,object.progress,groundHeight(object.lane,object.progress)+(object.kind==='drone'?3.7:object.kind==='radar'?2.7:1));}
function explosion(point,color=0xf7a25f){state.effects.push(createExplosion(scene,point,color));}
function destroy(object){
  object.hp=0;object.group.visible=false;explosion(targetPoint(object),object.kind==='drone'?0xff7457:0xffbe6e);
  state.score+=object.kind==='radar'?600:object.kind==='turret'?350:250;saveBest();
  sound(170,.42,'sawtooth',.045,55);
  status(object.kind==='radar'?'RADAR SILENCED':object.kind==='turret'?'FLAK BATTERY DESTROYED':'HOSTILE HELICOPTER DOWN');
}
function damageTarget(object,amount){if(!object||object.hp<=0)return;object.hp-=amount;if(object.hp<=0)destroy(object);else{explosion(targetPoint(object),0xffdc96);sound(240,.08,'square',.015,150);}}
function fireCannon(){
  if(state.gunCooldown>0||state.overheated||state.phase!=='playing')return;
  state.gunCooldown=.17;
  state.gunHeat=Math.min(1,state.gunHeat+.14);
  if(state.gunHeat>=1){
    state.overheated=true;
    status('CANNON COOLING · MISSILE AVAILABLE IF READY',2);
  }
  const p=state.player,target=currentTarget(),start=p.visual.group.localToWorld(new THREE.Vector3(0,-.08,-1.9));
  let end;if(target){end=targetPoint(target);damageTarget(target,1);}else if(mouse.active&&mouse.aim&&distance(mouse.aim,p)<23){end=toWorld(mouse.aim.lane,mouse.aim.progress,groundHeight(mouse.aim.lane,mouse.aim.progress)+.5);}else end=toWorld(p.lane,p.progress+18,groundHeight(p.lane,p.progress+18)+1);
  state.effects.push(createTracer(scene,start,end));sound(430,.07,'sawtooth',.009,180);
}
function fireMissile(){
  if(state.phase!=='playing'||state.rocketCooldown>0)return;
  const target=currentTarget();if(!target){status('NO LOCK · MOVE CLOSER TO AN ENEMY',1.8);sound(160,.11,'square',.012,110);return;}
  state.rocketCooldown=3.8;
  const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(.12,.48,3,8),new THREE.MeshStandardMaterial({color:0xf5e8c8,emissive:0xc87831,emissiveIntensity:.55,metalness:.35}));mesh.position.copy(state.player.visual.group.position);mesh.castShadow=true;scene.add(mesh);
  state.missiles.push({mesh,target,life:2});sound(630,.32,'sawtooth',.025,170);status('MISSILE LOCKED · AWAY',1);
}
function orientTo(lane,progress){const p=state.player,origin=toWorld(p.lane,p.progress),point=toWorld(lane,progress);const dx=point.x-origin.x,dz=point.z-origin.z,desired=Math.atan2(-dx,-dz),current=p.visual.group.rotation.y;const turn=Math.atan2(Math.sin(desired-current),Math.cos(desired-current));p.visual.group.rotation.y=current+turn*.18;}
function shootEnemy(object){
  const origin=targetPoint(object),p=state.player;
  const aim=toWorld(p.lane+p.vLane*.45,p.progress+p.vProgress*.45,groundHeight(p.lane,p.progress)+3.6);
  const velocity=aim.sub(origin).normalize().multiplyScalar(16+state.level*.8);
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(.23,8,6),new THREE.MeshBasicMaterial({color:0xff8d63}));mesh.position.copy(origin);scene.add(mesh);
  state.enemyShots.push({mesh,velocity,life:2.2});sound(185,.11,'square',.009,105);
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
    status('CONVOY ROLLING · INTERCEPT THE GUNSHIPS',3);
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
    const raider=addObject('drone',truck.lane+side*15,truck.progress+10,6,visual);
    Object.assign(raider,{clock:0,raider:true,fire:2.8});
    state.drones.push(raider);
    status(side>0?'INTERCEPTOR FROM THE RIGHT':'INTERCEPTOR FROM THE LEFT',2);
  }
}
function missionObjective(){return [...state.radars.filter(o=>o.hp>0),...state.pilots.filter(o=>!o.saved)].sort((a,b)=>a.progress-b.progress)[0]||(state.convoy.progress<153?state.convoy:state.pad);}
function updateHud(){
  const p=state.player;
  $('score').textContent=String(state.score).padStart(6,'0');$('best').textContent=String(best).padStart(6,'0');
  $('health').textContent=p.hp+'/150';$('health-bar').style.width=(p.hp/150*100)+'%';
  $('radars').textContent=state.radars.filter(o=>o.hp<=0).length+'/3';
  $('pilots').textContent=state.pilots.filter(o=>o.saved).length+'/2';
  $('missile').textContent=state.rocketCooldown>0?state.rocketCooldown.toFixed(1)+'s':'READY';
  const goal=missionObjective(),direction=goal.lane-p.lane,forward=goal.progress-p.progress;
  const angle=Math.atan2(direction,forward),arrows=['↑','↗','→','↘','↓','↙','←','↖'];
  const arrow=arrows[(Math.round(angle/(Math.PI/4))+8)%8];
  $('objective').textContent=`${arrow} ${goal===state.convoy?(goal.started?'ESCORT · '+goal.hp+'%':'RENDEZVOUS'):goal===state.pad?'EXTRACT':goal.kind==='pilot'?'RESCUE PILOT':'SILENCE RADAR'} · ${Math.ceil(distance(goal,p))}m`;
}
function showOverlay(title,copy,button,kicker){$('overlay-title').textContent=title;$('overlay-copy').textContent=copy;$('start').textContent=button;$('overlay-kicker').textContent=kicker;overlay.hidden=false;stage.classList.add('menu-open');}
function start(){if(state.phase==='won')newMission(state.level+1,state.score);else if(state.phase==='lost')newMission(state.level);state.phase='playing';overlay.hidden=true;stage.classList.remove('menu-open');$('pause').disabled=false;$('pause').textContent='Pause';status('HOVER TO AIM · MOVE WITH WASD OR ARROWS',3);canvas.focus({preventScroll:true});sound(320,.35,'triangle',.03,610);}
function finish(won){if(state.phase!=='playing')return;state.phase=won?'won':'lost';$('pause').disabled=true;if(won){state.score+=1000+state.player.hp*8;saveBest();showOverlay('Mission complete.','Both pilots and the convoy made it to extraction. Ready for the next operation?','Next operation ↗','MISSION CLEAR');sound(380,.7,'triangle',.04,860);}else{showOverlay(state.convoy.hp?'Aircraft lost.':'Convoy lost.',state.convoy.hp?'Your crew can make another run.':'Intercept the gunships before they close on the truck.','Retry operation ↗','MISSION FAILED');sound(210,.6,'sawtooth',.04,75);}updateHud();}
function togglePause(){if(state.phase==='playing'){state.phase='paused';$('pause').textContent='Resume';showOverlay('Flight paused.','The helicopter is holding position.','Resume flight ↗','OPERATION ON HOLD');}else if(state.phase==='paused'){state.phase='playing';overlay.hidden=true;stage.classList.remove('menu-open');$('pause').textContent='Pause';canvas.focus({preventScroll:true});}}

function update(dt){
  if(state.phase!=='playing')return;
  const p=state.player;state.clock+=dt;p.invulnerable=Math.max(0,p.invulnerable-dt);state.gunCooldown=Math.max(0,state.gunCooldown-dt);state.rocketCooldown=Math.max(0,state.rocketCooldown-dt);
  const lateral=Number(held.has('KeyD')||held.has('ArrowRight'))-Number(held.has('KeyA')||held.has('ArrowLeft'));
  const forward=Number(held.has('KeyW')||held.has('ArrowUp'))-Number(held.has('KeyS')||held.has('ArrowDown'));
  const scale=Math.hypot(lateral,forward)||1,speed=held.has('ShiftLeft')||held.has('ShiftRight')?14:9.5;
  p.vLane+=(lateral/scale*speed-p.vLane)*Math.min(1,dt*8);
  p.vProgress+=(forward/scale*speed-p.vProgress)*Math.min(1,dt*8);
  p.lane=clamp(p.lane+p.vLane*dt,-17,17);p.progress=clamp(p.progress+p.vProgress*dt,-7,162);
  placePlayer();
  const firing=held.has('Space')||held.has('KeyJ')||mouse.down;
  const cooling=firing && !state.overheated ? .13 : .52;
  state.gunHeat=Math.max(0,state.gunHeat-dt*cooling);
  if(state.gunHeat<.12)state.overheated=false;
  $('gun-heat').value=state.gunHeat;
  const sight=firing?currentTarget():null;
  if(sight)orientTo(sight.lane,sight.progress);
  else if(Math.hypot(p.vLane,p.vProgress)>.4&&!mouse.active)orientTo(p.lane+p.vLane,p.progress+p.vProgress);
  p.visual.group.rotation.z=clamp(-p.vLane*.025,-.16,.16);
  p.visual.rotor.rotation.y+=dt*30;p.visual.tailRotor.rotation.x+=dt*40;
  if(firing)fireCannon();
  if(held.has('KeyK')){held.delete('KeyK');fireMissile();}
  state.spawnTimer-=dt;if(state.spawnTimer<=0&&state.drones.filter(o=>o.hp>0).length<2){state.spawnTimer=10+Math.random()*4;const lane=clamp(p.lane+(Math.random()-.5)*13,-15,15),progress=clamp(p.progress+15,4,155);const visual=createHelicopter(0xa75f4e,true);scene.add(visual.group);state.drones.push({...addObject('drone',lane,progress,2,visual),clock:Math.random()*6});}
  escort(dt);
  for(const drone of state.drones){if(drone.hp<=0)continue;drone.clock+=dt;
    if(drone.raider){
      const truck=state.convoy;
      drone.lane+=(truck.lane-drone.lane)*dt*.27;
      drone.progress+=(truck.progress+4-drone.progress)*dt*.48;
      drone.fire-=dt;
      if(drone.fire<=0 && distance(drone,truck)<10 && truck.progress<153){
        drone.fire=1.6;
        state.effects.push(createTracer(scene,targetPoint(drone),truck.group.position.clone(),0xff5533));
        truck.hp=Math.max(0,truck.hp-14);
        if(!truck.hp){finish(false);return;}
      }
    }
    drone.lane=clamp(drone.lane+Math.sin(drone.clock*1.5)*dt*1.3,-16,16);drone.progress-=dt*.5;drone.group.position.copy(toWorld(drone.lane,drone.progress,groundHeight(drone.lane,drone.progress)+3.8+Math.sin(drone.clock*6)*.1));drone.rotor.rotation.y+=dt*27;drone.tailRotor.rotation.x+=dt*35;if(!drone.raider)drone.fire-=dt;if(!drone.raider&&drone.fire<=0&&distance(drone,p)<14){drone.fire=3.6+Math.random()*1.7;shootEnemy(drone);}}
  for(const turret of state.turrets){if(turret.hp<=0)continue;turret.fire-=dt;if(distance(turret,p)<17&&turret.fire<=0){turret.fire=2.7+Math.random()*.9;shootEnemy(turret);}if(distance(turret,p)<19){const a=toWorld(turret.lane,turret.progress),b=toWorld(p.lane,p.progress);turret.head.rotation.y=Math.atan2(-(b.x-a.x),-(b.z-a.z));}}
  for(const radar of state.radars)if(radar.hp>0){radar.dishPivot.rotation.y+=dt*.65;radar.light.visible=Math.sin(state.clock*5)>0;}
  for(const pilot of state.pilots){if(pilot.saved)continue;pilot.ring.scale.setScalar(1+Math.sin(state.clock*4)*.08);pilot.beacon.intensity=1.8+Math.sin(state.clock*5)*.5;if(distance(pilot,p)<4.9){pilot.hold+=dt;if(pilot.hold>.25)rescue(pilot);else if(state.messageTime<=0)status('PILOT IN PICKUP RANGE',.5);}else pilot.hold=0;}
  for(const missile of state.missiles){missile.life-=dt;const goal=missile.target;if(goal.hp<=0){missile.life=0;continue;}const end=targetPoint(goal),delta=end.sub(missile.mesh.position),length=delta.length();if(length<.75){damageTarget(goal,4);missile.life=0;explosion(missile.mesh.position.clone(),0xffd48c);}else{missile.mesh.position.addScaledVector(delta.normalize(),dt*32);missile.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta);}}
  for(const shot of state.enemyShots){shot.life-=dt;shot.mesh.position.addScaledVector(shot.velocity,dt);if(shot.mesh.position.distanceTo(p.visual.group.position)<1.8){shot.life=0;damagePlayer();}}
  state.missiles=state.missiles.filter(m=>{if(m.life>0)return true;scene.remove(m.mesh);m.mesh.geometry.dispose();m.mesh.material.dispose();return false;});
  state.enemyShots=state.enemyShots.filter(s=>{if(s.life>0)return true;scene.remove(s.mesh);s.mesh.geometry.dispose();s.mesh.material.dispose();return false;});
  state.drones=state.drones.filter(d=>{if(d.hp>0&&(d.raider||d.progress>p.progress-22))return true;scene.remove(d.group);return false;});
  for(const effect of state.effects){effect.life-=dt;if(effect.group){for(const particle of effect.particles){particle.mesh.position.addScaledVector(particle.v,dt);particle.v.y-=dt*7;particle.mesh.material.opacity=Math.max(0,effect.life/.65);}}else effect.mesh.material.opacity=Math.max(0,effect.life/.13);}
  state.effects=state.effects.filter(effect=>{if(effect.life>0)return true;scene.remove(effect.group||effect.mesh);return false;});
  if(distance(p,state.pad)<3.7){if(state.convoy.progress>=153)finish(true);else if(state.messageTime<=0)status('EXTRACTION LOCKED · COMPLETE OBJECTIVES',1.8);}
  state.messageTime-=dt;if(state.messageTime<=0)$('stage-status').textContent='';
  cameraLane+=(p.lane-cameraLane)*Math.min(1,dt*5);cameraProgress+=(p.progress-cameraProgress)*Math.min(1,dt*5);world.follow(cameraLane,cameraProgress);
  updateHud();
}
function frame(now){const dt=clamp((now-previous)/1000,0,.05);previous=now;update(dt);renderer.render(scene,camera);requestAnimationFrame(frame);}requestAnimationFrame(frame);

function aimFromPointer(event){const rect=canvas.getBoundingClientRect(),ndc=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height*2-1));raycaster.setFromCamera(ndc,camera);const point=new THREE.Vector3();if(raycaster.ray.intersectPlane(groundPlane,point)){mouse.aim=fromWorld(point);mouse.active=true;}}
canvas.addEventListener('pointermove',aimFromPointer);
canvas.addEventListener('pointerleave',()=>{mouse.active=false;mouse.down=false;});
canvas.addEventListener('pointerdown',event=>{event.preventDefault();aimFromPointer(event);if(event.button===2)fireMissile();else mouse.down=true;canvas.setPointerCapture(event.pointerId);});
canvas.addEventListener('pointerup',()=>{mouse.down=false;});canvas.addEventListener('contextmenu',event=>event.preventDefault());
$('start').addEventListener('click',()=>{if(state.phase==='paused')togglePause();else start();});
$('pause').addEventListener('click',togglePause);
$('sound').addEventListener('click',()=>{soundOn=!soundOn;$('sound').textContent=soundOn?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(soundOn));});
const controls=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyJ','KeyK','ShiftLeft','ShiftRight']);
document.addEventListener('keydown',event=>{if(controls.has(event.code)){event.preventDefault();held.add(event.code);}if(event.code==='KeyP'&&!event.repeat&&state.phase!=='ready')togglePause();if(event.code==='KeyM'&&!event.repeat)$('sound').click();if(event.code==='Enter'&&!overlay.hidden)$('start').click();});
document.addEventListener('keyup',event=>held.delete(event.code));window.addEventListener('blur',()=>{held.clear();mouse.down=false;});
for(const button of document.querySelectorAll('[data-control]')){const code=button.dataset.control;button.addEventListener('pointerdown',event=>{event.preventDefault();button.setPointerCapture(event.pointerId);held.add(code);if(code==='KeyK'){fireMissile();held.delete(code);}});for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>held.delete(code));}
new ResizeObserver(()=>world.resize()).observe(canvas);
