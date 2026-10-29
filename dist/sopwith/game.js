'use strict';
(()=>{
 const MAP=window.SOPWITH_ORIGINAL_MAP,SX=MAP.scaleX;
 const $=id=>document.getElementById(id),canvas=$('flight'),ctx=canvas.getContext('2d'),W=1200,H=620,WORLD=MAP.originalWidth*SX,held=new Set();
 // swinit.c selects the PLAYER1–PLAYER4 PLANE records as the four bases.
 // TARGET_HANGAR is a ground-target type and does not create an aircraft base.
 const originalSpawns=MAP.objects.filter(o=>o.type==='PLANE'&&/^PLAYER[1-4]$/.test(o.faction));
 const airfields=originalSpawns.map(o=>{
  const level=Math.max(...MAP.ground.slice(o.x,o.x+21));let left=o.x,right=o.x+20;
  while(left>0&&Math.abs(MAP.ground[left-1]-level)<=1)left--;
  while(right+1<MAP.ground.length&&Math.abs(MAP.ground[right+1]-level)<=1)right++;
  left=Math.max(left,o.x-100);right=Math.min(right,o.x+100);
  // Keep the visible strip clear of the source map's structures and oxen.
  for(const obstacle of MAP.objects)if(obstacle.type==='TARGET'||obstacle.type==='OX'){
   if(obstacle.x+16<=o.x)left=Math.max(left,obstacle.x+19);
   else if(obstacle.x>=o.x+16)right=Math.min(right,obstacle.x-3);
  }
  const nearby=MAP.objects.find(t=>t.type==='TARGET'&&t.orient===0&&t.faction===o.faction&&Math.abs(t.x-o.x)<=48);
  const friendly=o.faction==='PLAYER1',name=friendly?'HOME AIRFIELD':o.faction==='PLAYER3'?'WEST ENEMY AIRFIELD':o.faction==='PLAYER4'?'EAST ENEMY AIRFIELD':'ENEMY AIRFIELD';
  return {x:(o.x+8)*SX,spawnX:(o.x+8)*SX,originalSpawnX:o.x,left:left*SX,right:right*SX,hangarX:nearby?(nearby.x+8)*SX:null,takeoffDir:o.orient?-1:1,name,friendly,faction:o.faction,territory:{left:Math.max(0,o.territory_l)*SX,right:Math.min(MAP.originalWidth,o.territory_r)*SX}};
 });
 const HOME=airfields.find(f=>f.friendly),ENEMY=airfields.find(f=>f.faction==='PLAYER2');
 const handling=p=>.4+.6*clamp(p.health/100,0,1);
 const levels={practice:{enemy:0,accuracy:.11,damage:8,aa:Infinity},easy:{enemy:1,accuracy:.11,damage:8,aa:4},normal:{enemy:2,accuracy:.07,damage:12,aa:2.9},hard:{enemy:3,accuracy:.035,damage:16,aa:2.1}};
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rand=(a,b)=>a+Math.random()*(b-a),angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
 let state='ready',difficulty='normal',player,enemies=[],targets=[],homeStructures=[],foundations=[],bullets=[],bombs=[],particles=[],craters=[],blasts=[],birds=[],flocks=[],birdWait=7,flockSerial=0,cows=[],camera=0,time=0,score=0,lives=5,respawn=0,enemyWait=6,noticeAge=0,shake=0,muted=false,ac=null,engine=null,last=0,roll=0,returning=false,victory=null;
 let best=0;try{best=Number(localStorage.getItem('sopwith-best'))||0}catch{}
 function originalTerrain(x){
  const u=clamp(x/SX,0,MAP.ground.length-1),i=Math.floor(u),next=Math.min(i+1,MAP.ground.length-1);
  const height=MAP.ground[i]+(MAP.ground[next]-MAP.ground[i])*(u-i);
  return MAP.baseline-height*MAP.scaleY;
 }
 function foundationSize(t){return t.kind==='hangar'?52:t.kind==='factory'?44:t.kind==='radar'?31:t.kind==='tank'?46:39}
 function prepareFoundations(){
  foundations=structures().map(t=>{
   const radius=foundationSize(t);let high=Infinity,low=-Infinity;
   for(let x=t.x-radius;x<=t.x+radius;x+=2){const y=originalTerrain(x);high=Math.min(high,y);low=Math.max(low,y)}
   const headroom=t.kind==='radar'?92:t.kind==='factory'?87:t.kind==='hangar'?70:t.kind==='depot'?50:44;
   return {x:t.x,radius,y:Math.max(headroom,(high+low)/2),structure:t};
  });
  for(const pad of foundations)pad.structure.y=pad.y;
 }
 function baseTerrain(x){
  const raw=originalTerrain(x);let nearest=null,distance=Infinity;
  for(const pad of foundations){const d=Math.abs(x-pad.x)-pad.radius;if(d<=0)return pad.y;if(d<distance){distance=d;nearest=pad}}
  return nearest&&distance<14?raw+(nearest.y-raw)*(1-distance/14):raw;
 }
 function structures(){return [...homeStructures,...targets]}
 function terrain(x){
  const intact=foundations.find(p=>!p.structure.dead&&Math.abs(x-p.x)<=p.radius);if(intact)return intact.y;
  let depression=0;
  for(const crater of craters){const u=Math.abs(x-crater.x)/crater.radius;if(u<1)depression+=crater.depth*(1-u*u)**2}
  return Math.min(H-18,baseTerrain(x)+Math.min(85,depression));
 }
 function craterAt(x,speed,scale=1){
  craters.push({x,radius:clamp(36+speed*.07,40,65)*scale,depth:clamp(15+speed*.045,18,33)*scale});
  for(const target of structures())target.y=terrain(target.x);
  for(const cow of cows)cow.y=terrain(cow.x);
 }
 function makePlane(x,enemy=false,airfield=enemy?ENEMY:HOME){return {x,y:terrain(x)-12,vx:0,vy:0,a:enemy&&airfield.takeoffDir<0?Math.PI:0,dir:enemy?airfield.takeoffDir:1,airfield,territory:airfield.territory,throttle:enemy?.9:0,speed:0,health:100,fuel:100,ammo:160,bombs:5,ground:true,cool:0,bombCool:0,invulnerable:enemy?0:2,trail:0,enemy,roll:0,repair:0}}
 function tell(text,duration=3){$('notice').textContent=text;noticeAge=duration}
 function sound(kind){if(muted)return;try{ac??=new(window.AudioContext||window.webkitAudioContext)();ac.resume().catch(()=>{});const gain=ac.createGain(),now=ac.currentTime;gain.connect(ac.destination);let source,duration=kind==='bomb'?.9:kind==='fuel'?1.2:kind==='boom'?.7:kind==='fire'?.06:.22;gain.gain.setValueAtTime(kind==='fuel'?.2:kind==='boom'?.15:kind==='bomb'?.035:.04,now);gain.gain.exponentialRampToValueAtTime(.001,now+duration);
 if(kind==='boom'||kind==='fuel'||kind==='fire'){source=ac.createBufferSource();const buffer=ac.createBuffer(1,Math.ceil(ac.sampleRate*duration),ac.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/data.length*4);source.buffer=buffer;const filter=ac.createBiquadFilter();filter.type='lowpass';filter.frequency.value=kind==='fuel'?350:kind==='boom'?700:1900;source.connect(filter);filter.connect(gain);source.onended=()=>{filter.disconnect();gain.disconnect()}}
 else{source=ac.createOscillator();source.type=kind==='bomb'?'square':'triangle';if(kind==='bomb'){for(let i=0;i<=24;i++)source.frequency.setValueAtTime(900*Math.pow(110/900,i/24),now+duration*i/24)}else{source.frequency.setValueAtTime(500,now);source.frequency.exponentialRampToValueAtTime(760,now+duration)}source.connect(gain);source.onended=()=>gain.disconnect()}
 source.start();source.stop(now+duration)}catch{}}
 function stopFallSound(p){
  const voice=p?.fallAudio;if(!voice)return;p.fallAudio=null;
  try{voice.gain.gain.setTargetAtTime(0,ac.currentTime,.025);voice.osc.stop(ac.currentTime+.12)}catch{}
 }
 function syncFallSounds(){
  for(const p of [player,...enemies]){
   if(!p)continue;
   const audible=state==='playing'&&!muted&&p.shotDown&&!p.destroyed&&p.x>camera-250&&p.x<camera+W+250;
   if(!audible){stopFallSound(p);continue}
   try{
    ac??=new(window.AudioContext||window.webkitAudioContext)();ac.resume().catch(()=>{});
    if(!p.fallAudio){
     const osc=ac.createOscillator(),gain=ac.createGain(),filter=ac.createBiquadFilter();
     osc.type='triangle';filter.type='lowpass';filter.frequency.value=500;osc.connect(filter);filter.connect(gain);gain.connect(ac.destination);gain.gain.setValueAtTime(0,ac.currentTime);
     osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect()};osc.start();p.fallAudio={osc,gain};
    }
    const age=p.fallAge||0,pitch=Math.max(48,240*Math.exp(-age*.65))+Math.sin(age*17)*2;
    const distance=clamp(1-Math.abs(p.x-camera-W/2)/(W*.9),.1,1);
    p.fallAudio.osc.frequency.setTargetAtTime(pitch,ac.currentTime,.07);
    p.fallAudio.gain.gain.setTargetAtTime(.035*distance,ac.currentTime,.06);
   }catch{}
  }
 }
 function engineSound(){syncFallSounds();if(muted||!['playing','victory'].includes(state)||!player||respawn>0||player.shotDown){if(engine)engine.gain.gain.setTargetAtTime(0,ac.currentTime,.08);return}try{if(!ac)return;if(!engine){const osc=ac.createOscillator(),gain=ac.createGain(),filter=ac.createBiquadFilter();osc.type='sawtooth';filter.type='lowpass';filter.frequency.value=180;osc.connect(filter);filter.connect(gain);gain.connect(ac.destination);osc.start();engine={osc,gain}}engine.osc.frequency.setTargetAtTime(28+player.throttle*32,ac.currentTime,.12);engine.gain.gain.setTargetAtTime(.008+player.throttle*.014,ac.currentTime,.15)}catch{}}
 function reset(){
  for(const p of [player,...enemies])if(p)stopFallSound(p);
  time=0;score=0;lives=5;camera=HOME.x-W/2;respawn=0;enemyWait=7;roll=0;returning=false;victory=null;$('pause').disabled=false;$('home').disabled=false;$('home').textContent='Home · H';$('home').setAttribute('aria-pressed','false');shake=0;
  enemies=[];homeStructures=[];targets=[];foundations=[];bullets=[];bombs=[];particles=[];craters=[];blasts=[];birds=[];flocks=[];birdWait=rand(6,10);flockSerial=0;cows=[];held.clear();
  const structure=object=>{
   const friendly=object.faction==='PLAYER1';let kind=['hangar','factory','depot','tank'][object.orient];
   // Source positions are sprite left edges; render around the sprite center.
   const x=(object.x+8)*SX;return {x,y:terrain(x),originalX:object.x,kind,friendly,hp:100,maxHp:100,fire:rand(2,5),dead:false};
  };
  const objects=MAP.objects.filter(o=>o.type==='TARGET');homeStructures=objects.filter(o=>o.faction==='PLAYER1').map(structure);targets=objects.filter(o=>o.faction!=='PLAYER1').map(structure);
  prepareFoundations();
  cows=MAP.objects.filter(o=>o.type==='OX').map((o,i)=>({originalX:o.x,x:(o.x+8)*SX,homeX:(o.x+8)*SX,y:terrain((o.x+8)*SX),phase:i*2.3,dir:i%2?-1:1,dead:false}));
  player=makePlane(HOME.x);hud();
 }
 function start(){difficulty=$('difficulty').value;reset();state='playing';$('overlay').hidden=true;$('pause').textContent='Pause Ⅱ';canvas.focus();sound('ready');tell('Hold W to accelerate, then ↓ to lift off.',5)}
 function end(win){best=Math.max(best,score);try{localStorage.setItem('sopwith-best',best)}catch{}$('best').textContent='BEST '+best;state=win?'won':'lost';held.clear();engineSound();$('overlay').hidden=false;$('panel-label').textContent=win?'MISSION ACCOMPLISHED':'THE SORTIE IS OVER';$('heading').textContent=win?'Into the sunset.':'A brave flight.';$('message').textContent=win?`All ${targets.length} targets destroyed. Mission complete. Final score: ${score}.`:`${targets.filter(t=>t.dead).length} of ${targets.length} targets destroyed. Score: ${score}. Your next flight starts with a fresh aircraft.`;$('start').textContent='Fly another sortie ↗';$('status').textContent=win?'● MISSION COMPLETE':'● ALL AIRCRAFT LOST';sound('ready')}
 function burst(x,y,size=1,kind='boom'){shake=Math.max(shake,5*size);sound(kind);for(let i=0;i<32*size;i++){const a=rand(0,Math.PI*2),v=rand(25,160)*size;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:rand(.35,1.2),max:1.2,size:rand(2,7)*size,color:Math.random()<.55?'#efaa57':'#d7c69c',smoke:false})}for(let i=0;i<9;i++)particles.push({x:x+rand(-12,12),y,vx:rand(-17,17),vy:rand(-40,-10),life:rand(1.3,2.5),max:2.5,size:rand(10,24)*size,color:'#435653',smoke:true})}
 function destroyPlane(p,groundImpact=false){if(p.destroyed)return;stopFallSound(p);p.destroyed=true;p.autopilot=null;if(!p.enemy)cancelHome(p);if(groundImpact)craterAt(p.x,Math.hypot(p.vx,p.vy));p.shotDown=false;burst(p.x,p.y,1);if(p.enemy){enemies=enemies.filter(e=>e!==p);score+=50;return}lives--;respawn=2.2;held.clear();tell(lives?`Aircraft lost. ${lives} ${lives===1?'aircraft':'aircraft'} remaining.`:'No aircraft remaining.',3);if(!lives)end(false)}
 function ignitePlane(p,cause){
  if(p.destroyed||p.shotDown)return;
  p.autopilot=null;if(!p.enemy)cancelHome(p);
  p.health=0;p.shotDown=true;p.onFire=true;p.failureCause=cause;p.fallAge=0;p.throttle=0;p.highFlight=null;p.roll=0;p.ground=false;
  if(!p.enemy){held.clear();tell(cause==='bird'?'BIRD STRIKE — engine fire! Controls lost.':cause==='collision'?'AIRCRAFT COLLISION — critical damage! Controls lost.':'Shot down — engine fire! Controls lost.',5)}
  engineSound();
 }
 function hurt(p,damage,cause='gunfire'){
  if(p.invulnerable>0||p.health<=0)return;
  p.health-=damage;if(!p.enemy)shake=Math.max(shake,3);
  if(p.health<=0){
   if(!p.ground&&cause==='gunfire'){ignitePlane(p,'gunfire');
   }else destroyPlane(p);
  }
 }
 function fuelExplosion(t){
  const x=t.x,y=t.y-20,radius=210;
  burst(x,y,3.2,'fuel');affectBirds(x,y,radius);blasts.push({x,y,age:0,duration:1.6});craterAt(x,250,1.8);
  // The fuel fireball is dangerous, not just a larger particle effect.
  for(const other of structures())if(!other.dead){const distance=Math.hypot(other.x-x,other.y-20-y);if(distance<radius)destroyTarget(other,180*(1-distance/radius))}
  for(const e of [...enemies]){const distance=Math.hypot(e.x-x,e.y-y);if(distance<radius)hurt(e,180*(1-distance/radius),'explosion')}
  if(respawn<=0&&player.health>0){const distance=Math.hypot(player.x-x,player.y-y);if(distance<radius)hurt(player,180*(1-distance/radius),'explosion')}
 }
 function destroyTarget(t,damage){
  if(t.dead)return;t.hp-=damage;
  if(t.hp<=0){
   t.dead=true;score+=(t.friendly?-1:1)*(t.kind==='depot'?200:100);
   if(t.kind==='depot')fuelExplosion(t);else burst(t.x,t.y-20,1.25);
   t.y=terrain(t.x);
   if(t.friendly){tell(`Your ${t.kind==='depot'?'fuel depot':t.kind==='radar'?'radar tower':t.kind==='tank'?'defensive tank':'hangar'} was destroyed.`,4);return}
   const left=targets.filter(t=>!t.dead).length;
   tell(left?`${left} enemy ${left===1?'target':'targets'} remaining.`:'All targets destroyed. The skies are yours.',left?2:6);
   if(!left)returning=true;
  }
 }
 function fire(p){if(p.shotDown||p.destroyed||p.cool>0||p.ammo<=0)return;p.cool=p.enemy?.28:.095;p.ammo--;const spread=p.enemy?rand(-levels[difficulty].accuracy,levels[difficulty].accuracy):rand(-.012,.012),a=p.a+spread;bullets.push({x:p.x+Math.cos(a)*42,y:p.y+Math.sin(a)*42,vx:p.vx+Math.cos(a)*660,vy:p.vy+Math.sin(a)*660,life:1.35,enemy:p.enemy});if(!p.enemy)sound('fire')}
 function dropBomb(){if(player.ground||player.bombCool>0||player.bombs<=0)return;player.bombs--;player.bombCool=.5;bombs.push({x:player.x,y:player.y+13,vx:player.vx,vy:player.vy+28,spin:0,owner:player,age:0});sound('bomb')}
 function reverse(){if(state!=='playing'||respawn>0||player.ground||player.shotDown||player.roll>0)return;cancelHome();player.dir*=-1;player.a=Math.atan2(Math.sin(player.a),-Math.cos(player.a));player.vx=-player.vx;player.roll=.4;roll=.4;sound('ready')}
 function cancelHome(p=player){p.autopilot=null;$('home').textContent='Home · H';$('home').setAttribute('aria-pressed','false')}
 function toggleHome(){
  if(state!=='playing'||player.shotDown)return;
  if(player.autopilot){cancelHome();tell('Manual control restored.',2);return}
  if(player.ground){player.throttle=0;tell('Already at home. Stop to resupply.',3);return}
  player.autopilot={phase:'approach'};held.clear();$('home').textContent='Cancel home · H';$('home').setAttribute('aria-pressed','true');tell('Autopilot returning home. Pitch or throttle input cancels.',4);canvas.focus();
 }
 function homeControls(p,dt){
  if(p.ground){p.throttle=0;if(Math.abs(p.vx)<22){cancelHome(p);tell('Home safely. Repairing and rearming.',3)}return}
  const a=p.autopilot,cruise=Math.max(110,terrain(HOME.x)-180),approach=HOME.right+300;
  if(a.phase==='approach'&&p.x>approach-85&&Math.abs(p.y-cruise)<65)a.phase='final';
  if(a.phase==='final'&&p.x<HOME.right+140&&Math.cos(p.a)<-.7)a.phase='land';
  const target=a.phase==='approach'?{x:approach,y:cruise}:a.phase==='final'?{x:HOME.right-40,y:terrain(HOME.x)-45}:{x:HOME.left+45,y:terrain(HOME.x)-12};
  const desired=Math.atan2(target.y-p.y,target.x-p.x);let delta=angleDiff(desired,p.a);
  // Make reversal arcs above the field, rather than diving through its buildings.
  if(!a.turnSign&&Math.abs(delta)>Math.PI/2)a.turnSign=Math.cos(p.a)>=0?-1:1;
  if(a.turnSign){if(a.turnSign<0&&delta>0)delta-=Math.PI*2;else if(a.turnSign>0&&delta<0)delta+=Math.PI*2;if(Math.abs(delta)<.15)a.turnSign=0}
  p.a+=clamp(delta,-3.2*handling(p)*dt,3.2*handling(p)*dt);p.dir=Math.cos(p.a)>=0?1:-1;p.throttle=a.phase==='land'?.12:a.phase==='final'?.25:.55;
 }
 function controls(dt){const p=player;if(p.shotDown)return;if(p.autopilot){const manual=['ArrowUp','ArrowDown','KeyW','KeyS','KeyX','KeyZ','Comma','Slash'].some(k=>held.has(k));if(manual)cancelHome(p);else{homeControls(p,dt);return}}if(held.has('KeyW')||held.has('KeyX'))p.throttle=clamp(p.throttle+dt*.8,0,1);if(held.has('KeyS')||held.has('KeyZ'))p.throttle=clamp(p.throttle-dt*.65,0,1);const pitch=Number(held.has('ArrowUp')||held.has('Slash'))-Number(held.has('ArrowDown')||held.has('Comma'));
 if(p.ground){p.a=p.dir===1?0:Math.PI;if(pitch<0&&Math.abs(p.vx)>90){p.ground=false;p.a-=p.dir*.2;p.y-=3;p.vy=-35;tell('Airborne. Follow the red target markers.',3)}}else p.a+=pitch*p.dir*3.2*handling(p)*dt;
 if(held.has('Space'))fire(p);if(held.has('KeyB'))dropBomb();}
 // Sweep aircraft, bullets and bombs through the visible building and its chimneys.
 // Separate chimney bounds keep open sky above the factory's roof flyable.
 function structureImpact(p,oldX,oldY,t,radius=14){
  const boxes=t.kind==='cow'?[[-27,-34,31,0]]:t.kind==='radar'?[[-20,-84,20,0]]:t.kind==='hangar'?[[-34,-35,34,0]]:t.kind==='factory'?[[-34,-45,34,0],[13,-76,21,-43],[28,-76,36,-43]]:t.kind==='tank'?[[-31,-35,37,0]]:[[-30,-42,30,0]];
  let first=Infinity;
  for(const [left,top,right,bottom] of boxes){
   let enter=0,leave=1;
   for(const [start,delta,min,max] of [[oldX,p.x-oldX,t.x+left-radius,t.x+right+radius],[oldY,p.y-oldY,t.y+top-radius,t.y+bottom+radius]]){
    if(Math.abs(delta)<1e-8){if(start<min||start>max){enter=Infinity;break}}
    else{const a=(min-start)/delta,b=(max-start)/delta;enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b));if(enter>leave)break}
   }
   if(enter<=leave&&enter<=1&&leave>=0)first=Math.min(first,enter);
  }
  return first;
 }
 function movePlane(p,dt){const oldX=p.x,oldY=p.y;p.previousX=oldX;p.previousY=oldY;const field=p.airfield||(p.enemy?ENEMY:HOME);p.cool-=dt;p.bombCool-=dt;p.invulnerable=Math.max(0,p.invulnerable-dt);p.roll=Math.max(0,p.roll-dt);p.trail-=dt;
 if(p.fuel<=0)p.throttle=0;else if(!p.ground)p.fuel=Math.max(0,p.fuel-dt*(.045+p.throttle*.075));
 if(p.ground){const desired=p.throttle*255*p.dir;p.vx+=(desired-p.vx)*Math.min(1,dt*1.8);p.vy=0;p.x+=p.vx*dt;p.y=terrain(p.x)-12;
  if(p.x<field.left||p.x>field.right){if(Math.abs(p.vx)>90){p.ground=false;p.a=p.dir===1?-.16:Math.PI+.16;p.vy=-25}else{p.x=clamp(p.x,field.left+5,field.right-5);p.vx=0}}
  if(Math.abs(p.vx)<22&&p.throttle<.12){p.repair+=dt;if(homeStructures.some(t=>t.kind==='hangar'&&!t.dead)){p.health=Math.min(100,p.health+dt*24);if(p.repair>=1){p.ammo=160;p.bombs=5}}if(homeStructures.some(t=>t.kind==='depot'&&!t.dead))p.fuel=Math.min(100,p.fuel+dt*14)}
  else p.repair=0;
 }else{
  // Above the visible playfield, coast on the existing velocity. Thrust
  // cannot pin the plane above the screen; gravity carries it through a stall.
  if(!p.shotDown&&!p.highFlight&&p.y<-30){p.highFlight={stalled:false};if(!p.enemy)tell('Above the screen — coasting on momentum.',2)}
  if(p.shotDown){
   p.fallAge=(p.fallAge||0)+dt;
   // An unpowered wreck retains forward momentum and cannot be steered.
   p.vx*=Math.exp(-.12*dt);p.vy=Math.min(260,p.vy+110*dt);
   const glideAngle=Math.atan2(p.vy,p.vx);
   p.a+=angleDiff(glideAngle,p.a)*(1-Math.exp(-2.5*dt));
  }else if(p.highFlight){
   p.vx*=Math.exp(-.12*dt);p.vy+=190*dt;
   if(!p.highFlight.stalled&&p.vy>=0){p.highFlight.stalled=true;if(!p.enemy)tell('STALL — falling back into view. Pull back (↓) to recover.',4)}
   if(p.highFlight.stalled)p.a+=clamp(angleDiff(Math.PI/2,p.a),-2.4*dt,2.4*dt);
  }else{
   // Thrust sets speed; aerodynamic grip turns momentum with the nose.
   const thrust=p.throttle*285,drag=.38+Math.hypot(p.vx,p.vy)*.0012;
   p.vx+=(Math.cos(p.a)*thrust-p.vx*drag)*dt;
   p.vy+=(Math.sin(p.a)*thrust-p.vy*drag+Math.max(0,62-Math.abs(p.vx)*.43))*dt;
   // Rotate velocity without adding speed. Grip fades at low airspeed.
   const airspeed=Math.hypot(p.vx,p.vy),authority=clamp((airspeed-45)/100,0,1);
   const heading=Math.atan2(p.vy,p.vx);
   const flightPath=heading+angleDiff(p.a,heading)*(1-Math.exp(-12*authority*dt));
   p.vx=Math.cos(flightPath)*airspeed;p.vy=Math.sin(flightPath)*airspeed;
  }
  p.x+=p.vx*dt;p.y+=p.vy*dt;
  if(p.highFlight&&p.highFlight.stalled&&p.y>35&&p.vy>0)p.highFlight=null;
  if(p.x<35||p.x>WORLD-35){p.x=clamp(p.x,35,WORLD-35);p.health=0;destroyPlane(p,true);return}
  for(const cow of cows)if(!cow.dead){const u=cowImpact(p,oldX,oldY,cow);if(Number.isFinite(u)){p.x=oldX+(p.x-oldX)*u;p.y=oldY+(p.y-oldY)*u;harmCow(cow,!p.enemy);p.health=0;destroyPlane(p,true);return}}
  if(!p.enemy){
   let hit=null,impact=Infinity;
   for(const t of structures())if(!t.dead){const u=structureImpact(p,oldX,oldY,t);if(u<impact){impact=u;hit=t}}
   if(hit){p.x=oldX+(p.x-oldX)*impact;p.y=oldY+(p.y-oldY)*impact;destroyTarget(hit,hit.hp);p.health=0;destroyPlane(p);return}
  }
  const floor=terrain(p.x)-12;
  if(p.y>=floor){const level=Math.min(Math.abs(angleDiff(p.a,0)),Math.abs(angleDiff(p.a,Math.PI)))<.32;
   if(!p.enemy&&!p.shotDown&&p.x>HOME.left&&p.x<HOME.right&&level&&Math.abs(terrain(p.x+16)-terrain(p.x-16))<5&&p.vy<72&&Math.abs(p.vx)<150){p.y=floor;p.ground=true;p.vy=0;p.a=p.dir===1?0:Math.PI;tell('Safe landing. Reduce throttle to stop and resupply.',4);sound('ready')}
   else{p.health=0;destroyPlane(p,true);return}
  }
 }
 p.speed=Math.hypot(p.vx,p.vy);
 if(!p.ground&&p.trail<=0){p.trail=.08;if(p.onFire)particles.push({x:p.x+Math.cos(p.a)*24,y:p.y+Math.sin(p.a)*24-4,vx:-p.vx*.18+rand(-15,15),vy:rand(-30,-10),life:.4,max:.4,size:rand(4,9),color:'#ee9b43',smoke:false});particles.push({x:p.x-Math.cos(p.a)*38,y:p.y-Math.sin(p.a)*38,vx:-10,vy:-5,life:p.health<40?1.8:.55,max:p.health<40?1.8:.55,size:p.health<40?8:2,color:p.health<40?'#3b4746':'#e9e5cf',smoke:true})}
 }
 function enemyAI(e,dt){
  if(e.shotDown){e.throttle=0;return}
  if(e.ground){e.dir=(e.airfield||ENEMY).takeoffDir;e.a=e.dir<0?Math.PI:0;e.throttle=1;if(Math.abs(e.vx)>100){e.ground=false;e.a-=e.dir*.35;e.vy=-45;e.y-=3}return}
  const dx=player.x-e.x,dy=player.y-e.y,distance=Math.hypot(dx,dy);
  const rvx=player.vx-e.vx,rvy=player.vy-e.vy,relativeSpeed2=rvx*rvx+rvy*rvy;
  const closestIn=relativeSpeed2>1?-(dx*rvx+dy*rvy)/relativeSpeed2:Infinity;
  const missDistance=Math.hypot(dx+rvx*closestIn,dy+rvy*closestIn);
  // Bullets inherit our velocity: lead relative motion, not the player's
  // absolute motion. The nose lines up with the shot instead of the aircraft.
  const qa=relativeSpeed2-660*660,qb=2*(dx*rvx+dy*rvy),qc=distance*distance;
  let intercept=distance/660;
  const discriminant=qb*qb-4*qa*qc;
  if(Math.abs(qa)>1&&discriminant>=0){const root=Math.sqrt(discriminant),times=[(-qb-root)/(2*qa),(-qb+root)/(2*qa)].filter(t=>t>0);if(times.length)intercept=Math.min(...times)}
  intercept=clamp(intercept,0,1);
  const aim=Math.atan2(dy+rvy*intercept,dx+rvx*intercept);
  const low=e.y>terrain(e.x)-110;
  const inTerritory=!e.airfield||e.airfield.friendly||!e.territory||(player.x>=e.territory.left&&player.x<=e.territory.right);
  const collisionRisk=distance<235||(distance<500&&closestIn>0&&closestIn<.85&&missDistance<115);
  if(respawn<=0&&!low&&collisionRisk&&time>=(e.breakUntil||0)){
   // Commit to a passing maneuver; do not immediately turn back at the player.
   const choices=[e.a-1.05,e.a+1.05];
   const safety=a=>{const x=e.x+Math.cos(a)*220,y=e.y+Math.sin(a)*220;return Math.hypot(x-(player.x+player.vx*.65),y-(player.y+player.vy*.65))-(y<110||y>terrain(x)-100?1500:0)};
   e.breakHeading=safety(choices[0])>safety(choices[1])?choices[0]:choices[1];e.breakUntil=time+1.3;
  }
  const breaking=time<(e.breakUntil||0);let desired;
  if(low)desired=e.dir===1?-.85:Math.PI+.85;
  else if(breaking)desired=e.breakHeading;
  else if(inTerritory&&distance<1100&&respawn<=0)desired=aim;
  else{const base=e.airfield||ENEMY,goal=base.x+Math.sin(time*.15)*140;desired=Math.atan2(Math.min(240,terrain(base.x)-145)-e.y,goal-e.x)}
  const turnRate=(low||breaking?2.8:1.6)*handling(e);
  let turn=angleDiff(desired,e.a);
  if(breaking||low)e.reverseTurn=0;
  if(!breaking&&!low&&!e.reverseTurn&&Math.abs(turn)>Math.PI/2)e.reverseTurn=Math.cos(e.a)>=0?-1:1;
  if(e.reverseTurn){if(e.reverseTurn<0&&turn>0)turn-=Math.PI*2;else if(e.reverseTurn>0&&turn<0)turn+=Math.PI*2;if(Math.abs(turn)<.15)e.reverseTurn=0}
  e.a+=clamp(turn,-turnRate*dt,turnRate*dt);e.dir=Math.cos(e.a)>=0?1:-1;
  if(inTerritory&&!low&&distance<700&&distance>140&&Math.abs(angleDiff(aim,e.a))<.18&&respawn<=0)fire(e);
  const following=Math.cos(e.a-player.a)>.7&&distance<430;
  e.throttle=breaking?.62:following?.55:.8;
  if(e.ammo<=0)e.ammo=160;
 }
 function sweptImpact(x,y,endX,endY,radius){
  const dx=endX-x,dy=endY-y,c=x*x+y*y-radius*radius;if(c<=0)return 0;
  const a=dx*dx+dy*dy;if(a<1e-8)return Infinity;
  const q=2*(x*dx+y*dy),discriminant=q*q-4*a*c;
  if(discriminant<0)return Infinity;
  const u=(-q-Math.sqrt(discriminant))/(2*a);return u>=0&&u<=1?u:Infinity;
 }
 function bombPlaneImpact(b,oldX,oldY,p){
  // A short release clearance keeps a newly dropped bomb out of its owner.
  if(p.destroyed||(p.health<=0&&!p.shotDown)||(b.owner===p&&b.age<.4))return Infinity;
  return sweptImpact(oldX-(p.previousX??p.x),oldY-(p.previousY??p.y),b.x-p.x,b.y-p.y,24);
 }
 function detonateBombInAir(b,x,y,victim=null){
  if(b.dead)return;b.dead=true;b.x=x;b.y=y;burst(x,y,.8);affectBirds(x,y,90);
  if(victim){victim.health=0;destroyPlane(victim)}
  for(const p of [...(respawn<=0?[player]:[]),...enemies]){
   const distance=Math.hypot(p.x-x,p.y-y);if(distance<90)hurt(p,180*(1-distance/90),'explosion');
  }
 }
 function updateCows(dt){for(const cow of cows){if(cow.dead){cow.deathAge=(cow.deathAge||0)+dt;cow.y=terrain(cow.x)}else{cow.x=cow.homeX+Math.sin(time*.18+cow.phase)*8;cow.y=terrain(cow.x)}}}
 function harmCow(cow,playerCaused=false){
  if(cow.dead)return;cow.dead=true;cow.deathAge=0;if(playerCaused){score-=200;tell('Cow hit · −200 points',3)}
  for(let i=0;i<7;i++)particles.push({x:cow.x+rand(-14,14),y:cow.y-8,vx:rand(-20,20),vy:rand(-22,-4),life:.65,max:.65,size:rand(2,4),color:'#b8ad8c',smoke:true});
 }
 function cowImpact(p,oldX,oldY,cow,radius=14){return structureImpact(p,oldX,oldY,{x:cow.x,y:cow.y,kind:'cow'},radius)}
 function drawCows(){
  for(const cow of cows){
   ctx.save();ctx.translate(cow.x,cow.y);ctx.scale(cow.dir,1);
   const age=cow.deathAge||0,collapse=cow.dead?clamp(age/.65,0,1):0,motion=cow.dead?0:time;
   if(cow.dead){const flinch=age<.15?Math.sin(age/.15*Math.PI)*4:0;ctx.translate(-flinch,-1);ctx.rotate(-collapse*.12);ctx.scale(1,1-collapse*.64);ctx.globalAlpha=.85}
   const graze=cow.dead?1:(Math.sin(motion*.8+cow.phase)+1)/2,head=-25+graze*14;
   for(const x of [-13,-5,10,16]){line(x,-13,x+Math.sin(motion*.7+cow.phase+x)*1.5,-2,'#4d4b3e',3);line(x-2,-2,x+3,-2,'#333e35',2)}
   ellipse(0,-20,21,10,cow.dead?'#b3ad98':'#d8d2b9');ellipse(-7,-23,7,5,'#72634c');ellipse(10,-18,5,6,'#78684e');line(-20,-24,-25,-17+Math.sin(motion*2+cow.phase)*3,'#6d624b',1.5);
   line(16,-25,22,head+2,'#bcb194',7);ellipse(24,head,7,6,'#cfc4a5');ellipse(29,head+2,4,3,'#9b8a6c');if(!cow.dead)ellipse(25,head-2,1,1,'#303d33');else line(24,head-2,26,head-2,'#303d33',1);line(20,head-4,17,head-9,'#e4dec6',2);line(25,head-5,28,head-10,'#e4dec6',2);ctx.restore();
  }
 }
 function spawnBirds(){
  const dir=Math.random()<.5?1:-1,x=dir>0?camera-90:camera+W+90,y=rand(145,330);
  const flock=Math.random()<.65,count=flock?Math.floor(rand(6,10)):1;
  const group=flock?{id:++flockSerial,x,y,vx:dir*rand(55,78)}:null;
  if(group)flocks.push(group);
  for(let i=0;i<count;i++){
   const rank=Math.ceil(i/2),dx=-dir*rank*22,dy=i===0?0:(i%2?1:-1)*rank*12;
   birds.push({x:x+dx,y:y+dy,previousX:x+dx,previousY:y+dy,vx:group?group.vx:dir*rand(60,85),vy:0,dx,dy,group,phase:rand(0,6),life:30});
  }
 }
 function advanceBirds(dt,ambient=false){
  if(!ambient){birdWait-=dt;if(birdWait<=0){if(birds.length<14)spawnBirds();birdWait=rand(9,16)}}
  for(const group of flocks)group.x+=group.vx*dt;
  for(const bird of birds){
   bird.previousX=bird.x;bird.previousY=bird.y;bird.life-=dt;
   if(bird.group){bird.x=bird.group.x+bird.dx;bird.y=bird.group.y+bird.dy+Math.sin(time*2+bird.phase)*2}
   else{bird.x+=bird.vx*dt;bird.y+=bird.vy*dt+Math.sin(time*4+bird.phase)*dt*6;if(bird.scattered)bird.vy*=Math.exp(-.25*dt)}
  }
  birds=birds.filter(b=>b.life>0&&b.x>-220&&b.x<WORLD+220&&b.y>-150&&b.y<terrain(b.x)-25);
  flocks=flocks.filter(g=>birds.some(b=>b.group===g));
 }
 function scatterFlock(group){
  for(const bird of birds)if(bird.group===group){bird.group=null;bird.scattered=true;bird.vx=group.vx+rand(-95,95);bird.vy=rand(-125,90);bird.life=rand(5,9)}
 }
 function scatterBird(hit){
  if(hit.group)scatterFlock(hit.group);
  hit.life=0;
  for(let i=0;i<7;i++)particles.push({x:hit.x,y:hit.y,vx:rand(-35,35),vy:rand(-30,10),life:.8,max:.8,size:rand(1,2),color:'#d5d4bd',smoke:false});
 }
 function affectBirds(x,y,radius){
  for(const bird of birds){if(bird.life<=0)continue;const d=Math.hypot(bird.x-x,bird.y-y);
   if(d<radius)scatterBird(bird);
   else if(d<radius+85&&bird.group)scatterFlock(bird.group);
  }
 }
 function birdStrike(p){if(p.destroyed||p.shotDown||p.ground)return;ignitePlane(p,'bird');sound('fire')}
 function checkBirdStrikes(){
  for(const bird of birds){
   if(bird.life<=0)continue;
   for(const p of [...(respawn<=0?[player]:[]),...enemies]){
    if(p.destroyed||p.shotDown||p.ground)continue;
    const u=sweptImpact(bird.previousX-(p.previousX??p.x),bird.previousY-(p.previousY??p.y),bird.x-p.x,bird.y-p.y,21);
    if(Number.isFinite(u)){scatterBird(bird);birdStrike(p);break}
   }
  }
  birds=birds.filter(b=>b.life>0);
 }
 function drawBirds(){
  for(const b of birds){const wing=Math.sin(time*11+b.phase)*5;ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.vx<0?-1:1,1);line(-8,-wing,-1,0,'#394b47',1.8);line(-1,0,6,-wing,'#394b47',1.8);ellipse(0,0,3,1.6,'#344540');ellipse(4,-1,1.7,1.7,'#344540');line(5,-1,8,-1,'#bcac81',1);ctx.restore()}
 }
 function beginVictory(){
  state='victory';cancelHome();$('home').disabled=true;held.clear();bullets=[];score+=lives*25;victory={bonus:lives*25,age:0,x:player.x-camera,y:player.y,a:player.a,camera};
  player.ground=false;player.highFlight=null;player.roll=0;player.invulnerable=0;player.throttle=.65;
  $('pause').disabled=true;$('status').textContent='● MISSION COMPLETE · INTO THE SUNSET';
  tell('All targets destroyed. Flying into the sunset…',6);sound('ready');
 }
 function updateEffects(dt){
  for(const blast of blasts)blast.age+=dt;blasts=blasts.filter(b=>b.age<b.duration);
  for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;if(!p.smoke)p.vy+=100*dt}particles=particles.filter(p=>p.life>0);
 }
 function updateVictory(dt){
  const v=victory;v.age+=dt;const u=clamp(v.age/5,0,1),q=1-u;
  const x0=v.x,y0=v.y,x1=x0+Math.cos(v.a)*180,y1=clamp(y0+Math.sin(v.a)*180,65,460),x2=900,y2=75,x3=W+170,y3=80;
  const x=q*q*q*x0+3*q*q*u*x1+3*q*u*u*x2+u*u*u*x3;
  const y=q*q*q*y0+3*q*q*u*y1+3*q*u*u*y2+u*u*u*y3;
  const dx=3*q*q*(x1-x0)+6*q*u*(x2-x1)+3*u*u*(x3-x2),dy=3*q*q*(y1-y0)+6*q*u*(y2-y1)+3*u*u*(y3-y2);
  player.x=v.camera+x;player.y=y;player.a=Math.atan2(dy,dx);player.dir=dx>=0?1:-1;player.vx=dx/5;player.vy=dy/5;player.speed=Math.hypot(player.vx,player.vy);player.throttle=.65-.4*u;
  if(u<1){player.trail-=dt;if(player.trail<=0){player.trail=.06;particles.push({x:player.x-Math.cos(player.a)*38,y:player.y-Math.sin(player.a)*38,vx:-8,vy:-3,life:1.1,max:1.1,size:2,color:'#f3e5cf',smoke:true})}}
  for(const e of enemies){e.x+=e.vx*dt;e.y-=25*dt}
  advanceBirds(dt,true);updateCows(dt);
  for(const b of bombs){b.vy+=210*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.y>=terrain(b.x)){b.dead=true;burst(b.x,terrain(b.x),.8);affectBirds(b.x,terrain(b.x),95);craterAt(b.x,Math.hypot(b.vx,b.vy),.75)}}bombs=bombs.filter(b=>!b.dead);
  shake*=Math.exp(-dt*7);updateEffects(dt);if(v.age>4.5)$('notice').textContent='';hud();engineSound();
  if(v.age>=5.6)end(true);
 }
 function mixColor(a,b,u){const rgb=[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-u)+parseInt(b.slice(i,i+2),16)*u));return `rgb(${rgb.join(',')})`}
 function update(dt){if(state==='victory'){time+=dt;updateVictory(dt);return}if(state!=='playing'){engineSound();return}time+=dt;shake*=Math.exp(-dt*7);noticeAge-=dt;if(noticeAge<=0)$('notice').textContent='';
 if(respawn>0){respawn-=dt;if(respawn<=0){player=makePlane(HOME.x);camera=HOME.x-W/2;tell('Fresh aircraft. Throttle up when ready.',3)}}else{controls(dt);movePlane(player,dt);if(state!=='playing')return}
 enemyWait-=dt;const cfg=levels[difficulty];if(enemyWait<=0&&enemies.length<cfg.enemy&&targets.some(t=>!t.dead)){
  const bases=airfields.filter(f=>!f.friendly&&!enemies.some(e=>!e.destroyed&&e.airfield===f)).sort((a,b)=>Math.abs(a.x-player.x)-Math.abs(b.x-player.x));
  if(bases.length){const base=bases[0];enemies.push(makePlane(base.spawnX,true,base))}enemyWait=rand(12,19);
 }
 for(const e of [...enemies]){enemyAI(e,dt);movePlane(e,dt)}
 const aircraft=[...(respawn<=0?[player]:[]),...enemies];
 for(let i=0;i<aircraft.length;i++)for(let j=i+1;j<aircraft.length;j++){const a=aircraft[i],b=aircraft[j];if(!a.destroyed&&!b.destroyed&&(!a.shotDown||!b.shotDown)&&Math.hypot(a.x-b.x,a.y-b.y)<31){ignitePlane(a,'collision');ignitePlane(b,'collision');sound('fire')}}
 advanceBirds(dt);updateCows(dt);
 for(const t of targets){if(difficulty==='practice'||t.dead||t.kind!=='tank'||respawn>0)continue;t.fire-=dt;const distance=Math.hypot(player.x-t.x,player.y-(t.y-20));if(t.fire<=0&&distance<620){const a=Math.atan2(player.y-(t.y-20),player.x-t.x)+rand(-.16,.16);bullets.push({x:t.x,y:t.y-20,vx:Math.cos(a)*260,vy:Math.sin(a)*260,life:2.5,enemy:true});t.fire=cfg.aa}}
 for(const b of bullets){const oldX=b.x,oldY=b.y;b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;const hit=(x,y,r)=>{const dx=b.x-oldX,dy=b.y-oldY,u=clamp(((x-oldX)*dx+(y-oldY)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(oldX+dx*u-x,oldY+dy*u-y)<r};
  let hitBomb=null,bombImpact=Infinity;
  for(const bomb of bombs)if(!bomb.dead){
   const u=sweptImpact(oldX-bomb.x,oldY-bomb.y,b.x-(bomb.x+bomb.vx*dt),b.y-(bomb.y+(bomb.vy+210*dt)*dt),10);
   if(u<bombImpact){bombImpact=u;hitBomb=bomb}
  }
  if(hitBomb){b.life=0;detonateBombInAir(hitBomb,hitBomb.x+hitBomb.vx*dt*bombImpact,hitBomb.y+(hitBomb.vy+210*dt)*dt*bombImpact)}
  if(b.life>0){
   let hitBird=null,birdImpact=Infinity;
   for(const bird of birds)if(bird.life>0){const u=sweptImpact(oldX-bird.previousX,oldY-bird.previousY,b.x-bird.x,b.y-bird.y,8);if(u<birdImpact){birdImpact=u;hitBird=bird}}
   if(hitBird){b.life=0;scatterBird(hitBird)}
  }
  if(b.life>0)for(const cow of cows)if(!cow.dead&&Number.isFinite(cowImpact(b,oldX,oldY,cow,2))){b.life=0;harmCow(cow,!b.enemy);break}
  if(b.life>0){if(b.enemy){if(respawn<=0&&hit(player.x,player.y,20)){b.life=0;hurt(player,cfg.damage)}for(const t of homeStructures)if(!t.dead&&b.life>0&&Number.isFinite(structureImpact(b,oldX,oldY,t,2))){b.life=0;destroyTarget(t,12)}}else{for(const e of [...enemies])if(b.life>0&&hit(e.x,e.y,20)){b.life=0;hurt(e,28)}for(const t of structures())if(!t.dead&&b.life>0&&Number.isFinite(structureImpact(b,oldX,oldY,t,2))){b.life=0;destroyTarget(t,12)}}}
  if(b.y>terrain(b.x)||b.x<0||b.x>WORLD)b.life=0;
 }
 bullets=bullets.filter(b=>b.life>0);
 checkBirdStrikes();
 for(const b of bombs){
  if(b.dead)continue;
  const oldX=b.x,oldY=b.y;b.age=(b.age||0)+dt;b.vy+=210*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.spin+=dt*2;
  let victim=null,structure=null,hitBird=null,impact=Infinity;
  for(const p of [...(respawn<=0?[player]:[]),...enemies]){const u=bombPlaneImpact(b,oldX,oldY,p);if(u<impact){impact=u;victim=p}}
  for(const t of structures())if(!t.dead){const u=structureImpact(b,oldX,oldY,t,5);if(u<impact){impact=u;structure=t;victim=null;hitBird=null}}
  for(const bird of birds)if(bird.life>0){const u=sweptImpact(oldX-(bird.previousX??bird.x),oldY-(bird.previousY??bird.y),b.x-bird.x,b.y-bird.y,11);if(u<impact){impact=u;hitBird=bird;structure=null;victim=null}}
  if(Number.isFinite(impact)){
   if(hitBird)scatterBird(hitBird);
   detonateBombInAir(b,oldX+(b.x-oldX)*impact,oldY+(b.y-oldY)*impact,victim);
   if(structure)destroyTarget(structure,150);
   continue;
  }
  if(b.y>=terrain(b.x)){
   b.y=terrain(b.x);b.dead=true;burst(b.x,b.y,.8);affectBirds(b.x,b.y,95);craterAt(b.x,Math.hypot(b.vx,b.vy),.75);
   for(const cow of cows)if(!cow.dead&&Math.abs(cow.x-b.x)<85)harmCow(cow,true);
   for(const t of structures())if(!t.dead&&Math.abs(t.x-b.x)<110)destroyTarget(t,150);
   for(const e of [...enemies])if(Math.hypot(e.x-b.x,e.y-b.y)<95)hurt(e,100,'explosion');
   if(respawn<=0&&Math.hypot(player.x-b.x,player.y-b.y)<65)hurt(player,65,'explosion');
  }
 }
 bombs=bombs.filter(b=>!b.dead&&b.x>-200&&b.x<WORLD+200);
 updateEffects(dt);
 camera+=(clamp(player.x-W*(player.vx< -20?.62:.38),0,WORLD-W)-camera)*Math.min(1,dt*4);if(returning&&state==='playing'&&respawn<=0&&player.health>0&&!player.destroyed&&!player.shotDown)beginVictory();hud();engineSound();
 }
 function hud(){if(!player)return;$('best').textContent='BEST '+best;$('score').textContent=(score<0?'-':'')+String(Math.abs(score)).padStart(4,'0');$('targets').textContent=targets.filter(t=>t.dead).length+' / '+targets.length;$('lives').textContent=Array(lives).fill('✈').join(' ')||'—';$('fuel').value=player.fuel;$('health').value=Math.max(0,player.health);$('throttle').textContent=Math.round(player.throttle*100)+'%';$('ammo').textContent=player.ammo;$('bombs').textContent=player.bombs;$('speed').textContent=Math.round(player.speed);if(state==='playing')$('status').textContent=respawn>0?'● PREPARING ANOTHER AIRCRAFT':player.autopilot?'● AUTOPILOT · RETURNING HOME':player.shotDown?(player.onFire?(player.failureCause==='bird'?'● BIRD STRIKE · ENGINE FIRE · CONTROLS LOST':player.failureCause==='collision'?'● COLLISION · CRITICAL DAMAGE · CONTROLS LOST':'● SHOT DOWN · ENGINE FIRE · CONTROLS LOST'):'● SHOT DOWN · ENGINE OUT · CONTROLS LOST'):player.highFlight?(player.highFlight.stalled?'● ABOVE VIEW · STALLED':'● ABOVE VIEW · COASTING'):player.ground?(player.throttle<.12&&player.speed<22?'● HOME AIRFIELD · RESUPPLYING':'● ON THE RUNWAY'):returning?'● TARGETS CLEAR · VICTORY FLIGHT':player.health<40?'● DAMAGED AIRFRAME · SLUGGISH CONTROLS':player.fuel<18?'● LOW FUEL · RETURN HOME':player.speed<70?'● LOW AIRSPEED · LOWER YOUR NOSE':'● AIRBORNE · WATCH YOUR SIX'}
 function ellipse(x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,Math.abs(rx),Math.abs(ry),0,0,Math.PI*2);ctx.fill()}
 function line(x1,y1,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
 function plane(p){
  ctx.save();ctx.translate(p.x,p.y);
  if(p===player&&victory){const scale=1-.5*clamp(victory.age/5,0,1);ctx.scale(scale,scale)}
  ctx.rotate(p.a);ctx.scale(1,Math.cos(p.a)<0?-1:1);
  const bank=p.roll>0?Math.cos(p.roll/.4*Math.PI*2):1;ctx.scale(1,.4+Math.abs(bank)*.6);
  const body=p.enemy?'#a75949':'#d8b675',light=p.enemy?'#d48268':'#f0d397';
  // Shape guide: the original project's 16 × 9 side-view sprite.
  // https://fragglet.github.io/sdl-sopwith/img/big-sopwith.png
  // Preserve its tall rear fin, forward wing stack and approximately 1.78:1 outline.
  ctx.fillStyle=body;ctx.beginPath();ctx.moveTo(-40,-10);ctx.lineTo(-11,-10);ctx.quadraticCurveTo(14,-12,34,-7);ctx.lineTo(38,-5);ctx.lineTo(38,6);ctx.quadraticCurveTo(18,8,-4,4);ctx.lineTo(-27,5);ctx.lineTo(-35,0);ctx.closePath();ctx.fill();
  ellipse(-4,-10,5.5,3.5,'#263e44');ellipse(-5,-13,3,3,'#c9b08b');
  // The tail fin reaches slightly above the top wing, as in the DOS silhouette.
  ctx.fillStyle=body;ctx.beginPath();ctx.moveTo(-40,-10);ctx.lineTo(-40,-25);ctx.lineTo(-28,-25);ctx.quadraticCurveTo(-23,-22,-21,-17);ctx.lineTo(-15,-10);ctx.closePath();ctx.fill();
  ctx.fillStyle=light;ctx.fillRect(-40,-10,25,3);
  // Short, forward-set wings with a narrower interplane gap.
  ctx.fillRect(0,-20,35,4);ctx.fillRect(0,1,31,4);
  line(10,-16,10,1,'#75664a',1.4);line(22,-16,22,1,'#75664a',1.4);line(10,-16,22,1,'#6b664c',.7);line(22,-16,10,1,'#6b664c',.7);
  line(8,5,15,16,'#6d6955',1.8);line(24,5,15,16,'#6d6955',1.8);ellipse(15,16,4.5,4.5,'#293a3a');ellipse(15,16,1.7,1.7,'#8c9686');
  const spin=Math.sin(time*(p.throttle*85+12));line(39,-13*spin,39,13*spin,'#f4e5b7',2);ellipse(39,0,2,14,'#f1ecd525');
  ellipse(27,-1,3.5,3.5,'#ecdfb8');ellipse(27,-1,1.8,1.8,p.enemy?'#713e38':'#4d7885');
  if(p.onFire){ellipse(26,-5,10+Math.sin(time*28)*3,5,'#e67c33');ellipse(29,-5,5,3,'#ffe29a')}
  ctx.restore();
 }
 function building(t){ctx.save();ctx.translate(t.x,t.y);if(t.dead){ctx.fillStyle='#4c5344';for(let i=0;i<5;i++)ctx.fillRect(-26+i*11,-8-i%2*5,9,8+i%2*5);if(time%4<3)ellipse(0,-18,11,15,'#42555055');ctx.restore();return}const factory=t.kind==='factory',tank=t.kind==='tank';
 if(t.kind==='radar'){
  const color=t.friendly?'#9cb6a7':'#b3a683';line(-17,0,-7,-62,color,3);line(17,0,7,-62,color,3);for(let y=-12;y>=-54;y-=14){line(-14,y,14,y,color,1);line(-14,y,12,y-14,color,1)}
  ctx.save();ctx.translate(0,-68);ctx.rotate(Math.sin(time*.7)*.45);ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,0,20,7,0,0,Math.PI);ctx.fill();line(-18,0,18,0,'#455b53',2);line(0,0,0,-13,color,2);ellipse(0,-15,2,2,t.friendly?'#c3e7b7':'#e2a18b');ctx.restore();
 }else if(t.kind==='hangar'){
  ctx.fillStyle=t.friendly?'#879a7c':'#a09376';ctx.fillRect(-32,-33,64,33);line(-34,-34,34,-34,'#b8b18e',3);
  ctx.fillStyle='#3f5347';ctx.fillRect(-25,-25,50,25);ctx.strokeStyle='#b2ac89';ctx.lineWidth=2;ctx.strokeRect(-25,-25,50,25);
  for(let x=-15;x<=15;x+=10)line(x,-24,x,0,'#6f7b60',1);
  line(12,-34,12,-63,'#d1c9a1',1.6);ctx.fillStyle=t.friendly?'#a9d2bf':'#d1a17f';ctx.beginPath();ctx.moveTo(13,-62);ctx.lineTo(32,-61+Math.sin(time*3)*2);ctx.lineTo(31,-53+Math.sin(time*3)*2);ctx.lineTo(13,-54);ctx.fill();
 }else if(factory){
  ctx.fillStyle='#777364';ctx.fillRect(-32,-44,64,44);line(-34,-45,34,-45,'#a29a7e',2);
  for(const chimney of [13,28]){ctx.fillStyle='#656a5c';ctx.fillRect(chimney,-76,8,36);for(let i=0;i<3;i++){const age=(time*.25+i/3)%1;ellipse(chimney+4-age*22,-80-age*30,4+age*8,4+age*6,`rgba(72,87,81,${(1-age)*.25})`)}}
  ctx.fillStyle='#b0ad87';for(const y of [-33,-19])for(const x of [-23,-8,7])ctx.fillRect(x,y,7,7);ctx.fillStyle='#414e46';ctx.fillRect(-5,-12,12,12);
 }
 else if(tank){ellipse(0,-8,31,10,'#394b3e');ctx.fillStyle='#727d52';ctx.fillRect(-24,-22,48,16);ellipse(2,-25,17,10,'#879062');line(5,-29,36,-35,'#6c7650',5);for(let i=0;i<5;i++)ellipse(-20+i*10,-7,4,4,'#6f7962')}
 else{for(const x of [-20,-8,8,20])line(x,-17,x,0,'#616d58',3);ellipse(0,-28,30,14,'#92977b');ellipse(-6,-32,21,8,'#aab094');line(-7,-40,-7,-1,'#626e57',1);line(7,-40,7,-1,'#626e57',1);for(let y=-34;y<-3;y+=7)line(-7,y,7,y,'#626e57',1)}
 if(t.friendly){line(36,0,36,-30,'#b5c8ad',1);ctx.fillStyle='#a6d6c2';ctx.fillRect(36,-30,12,7);ctx.restore();return}
 const bob=Math.sin(time*2)*3;ctx.fillStyle='#df9c76';ctx.beginPath();ctx.moveTo(0,-96+bob);ctx.lineTo(5,-90+bob);ctx.lineTo(0,-84+bob);ctx.lineTo(-5,-90+bob);ctx.closePath();ctx.fill();if(t.hp<100){ctx.fillStyle='#203b35';ctx.fillRect(-23,-108,46,3);ctx.fillStyle='#e1b57c';ctx.fillRect(-23,-108,46*t.hp/100,3)}ctx.restore()}
 function drawMountains(){
  const leftFoot=MAP.ground.findIndex(h=>h<110)*SX,rightFoot=(MAP.ground.length-1-[...MAP.ground].reverse().findIndex(h=>h<110))*SX;
  for(const side of [-1,1]){
   const edge=side<0?0:WORLD,foot=side<0?leftFoot:rightFoot;
   ctx.fillStyle='#697565';ctx.beginPath();ctx.moveTo(edge,H);for(let i=0;i<=45;i++){const x=edge+(foot-edge)*i/45;ctx.lineTo(x,terrain(x))}ctx.lineTo(foot,H);ctx.fill();
   for(let i=1;i<9;i++){const x=edge+(foot-edge)*i/10;line(x,terrain(x)+10,x+(foot-edge)*.1,terrain(x)+70,'#92947b',2)}
  }
 }
 function drawAirfield(field){
  ctx.strokeStyle=field.friendly?'#b3b28b':'#ad9b80';ctx.lineWidth=6;ctx.beginPath();for(let x=field.left;x<=field.right;x+=4){if(x===field.left)ctx.moveTo(x,terrain(x));else ctx.lineTo(x,terrain(x))}ctx.stroke();
  for(let x=field.left+15;x<field.right;x+=42){ctx.strokeStyle='#e8debb';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,terrain(x));for(let dx=3;dx<=23;dx+=3)ctx.lineTo(x+dx,terrain(x+dx));ctx.stroke()}
  const pole=field.right+15,ground=terrain(pole);line(pole,ground,pole,ground-47,'#d2c69d',2);ctx.fillStyle=field.friendly?'#b4d6bd':'#dca27e';ctx.beginPath();ctx.moveTo(pole,ground-46);ctx.lineTo(pole+31,ground-43+Math.sin(time*4)*2);ctx.lineTo(pole+30,ground-36+Math.sin(time*4)*2);ctx.lineTo(pole,ground-39);ctx.fill();ctx.font='10px sans-serif';ctx.fillStyle=field.friendly?'#cae5c8':'#f3c2a5';ctx.textAlign='center';ctx.fillText(field.name,field.x,terrain(field.x)+30);ctx.textAlign='left';
 }
 function map(){
  const x=355,y=574,w=490,h=24;ctx.fillStyle='#193b3bbd';ctx.beginPath();ctx.roundRect(x-12,y-10,w+24,h+20,9);ctx.fill();line(x,y+12,x+w,y+12,'#c4c5a74f',1);
  for(const field of airfields){ctx.fillStyle=field.friendly?'#b9d5a6':'#d69e82';ctx.fillRect(x+field.left/WORLD*w,y+8,(field.right-field.left)/WORLD*w,7)}
  for(const t of structures()){ctx.fillStyle=t.dead?'#667e72':t.friendly?'#a6d6c2':'#e6a187';ctx.fillRect(x+t.x/WORLD*w-2,y+6,4,9)}
  for(const e of enemies)ellipse(x+e.x/WORLD*w,y+2,2,2,'#db8d7a');ellipse(x+player.x/WORLD*w,y+2,3,3,'#f8ecc4');
  ctx.fillStyle='#adbfab';for(const edge of [x,x+w]){ctx.beginPath();ctx.moveTo(edge-6,y+15);ctx.lineTo(edge,y+2);ctx.lineTo(edge+6,y+15);ctx.fill()}
  ctx.font='8px sans-serif';ctx.textAlign='center';ctx.fillText('HOME',x+HOME.x/WORLD*w,y+30);ctx.fillText('ENEMY AIRFIELD',x+ENEMY.x/WORLD*w,y+30);ctx.textAlign='left';
 }
 function draw(){const sunset=victory?clamp(victory.age/2.4,0,1):0;const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,mixColor('#5e91aa','#5c4d73',sunset));sky.addColorStop(.65,mixColor('#b2c6bd','#cc897a',sunset));sky.addColorStop(1,mixColor('#e5d5ae','#f2c08b',sunset));ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);ellipse((1010-camera*.03)*(1-sunset)+1050*sunset,115+sunset*65,46+sunset*12,46+sunset*12,'#f5cf91');for(let i=0;i<12;i++){const x=((i*313-camera*.15+time*2)%(W+350)+W+350)%(W+350)-100,y=125+i%3*45;ellipse(x,y,65,12,'#f4efdc38');ellipse(x+31,y-5,48,13,'#f4efdc38')}
 for(let layer=0;layer<2;layer++){ctx.fillStyle=layer?'#6e917c':'#8da697';ctx.beginPath();ctx.moveTo(0,H);for(let x=0;x<=W+20;x+=20){const wx=x+camera*(layer?.35:.15);ctx.lineTo(x,385+layer*45+Math.sin(wx*.004+layer)*30+Math.sin(wx*.009)*12)}ctx.lineTo(W,H);ctx.fill()}
 ctx.save();if(shake>.1)ctx.translate(rand(-shake,shake),rand(-shake,shake));ctx.translate(-camera,0);
 ctx.fillStyle='#617653';ctx.beginPath();ctx.moveTo(camera,H);for(let x=Math.floor(camera/12)*12;x<=camera+W+12;x+=12)ctx.lineTo(x,terrain(x));ctx.lineTo(camera+W,H);ctx.fill();ctx.strokeStyle='#a2ac74';ctx.lineWidth=3;ctx.beginPath();for(let x=Math.floor(camera/12)*12;x<=camera+W+12;x+=12){if(x===Math.floor(camera/12)*12)ctx.moveTo(x,terrain(x));else ctx.lineTo(x,terrain(x))}ctx.stroke();
 drawMountains();
 for(const crater of craters){ctx.strokeStyle='#454d3a';ctx.lineWidth=5;ctx.beginPath();for(let i=0;i<=24;i++){const x=crater.x-crater.radius+crater.radius*2*i/24,y=terrain(x)+3;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.stroke()}
 for(const field of airfields)drawAirfield(field);
 for(const t of structures())if(Math.abs(t.x-camera-W/2)<W)building(t);
 drawCows();
 for(const b of bombs){ctx.save();ctx.translate(b.x,b.y);ctx.rotate(Math.atan2(b.vy,b.vx)-Math.PI/2);ellipse(0,0,5.5,12,'#35433e');ctx.fillStyle='#c0bd8c';ctx.fillRect(-7,-12,14,5);ctx.fillStyle='#d2ad69';ctx.fillRect(-4,3,8,3);ctx.restore()}
 for(const b of bullets){line(b.x-b.vx*.012,b.y-b.vy*.012,b.x,b.y,b.enemy?'#eebb91':'#fff0a3',2)}
 drawBirds();
 for(const e of enemies)plane(e);if(respawn<=0&&(player.health>0||player.shotDown)){ctx.globalAlpha=player.invulnerable>0&&Math.floor(time*10)%2?.55:1;plane(player);ctx.globalAlpha=1}
 for(const blast of blasts){
  const grow=1-Math.exp(-blast.age*14),fade=1-blast.age/blast.duration,r=110*grow,y=blast.y-35-blast.age*55;
  ctx.save();ctx.globalAlpha=fade*.75;
  for(let i=0;i<5;i++){const angle=i*Math.PI*2/5;ellipse(blast.x+Math.cos(angle)*r*.32,y+Math.sin(angle)*r*.26,r*.72,r*.66,'#d86b34')}
  ellipse(blast.x,y,r*.73,r*.7,'#f4ad4c');ellipse(blast.x,y+10,r*.45,r*.44,'#ffe4a0');
  if(blast.age<.45){ctx.globalAlpha=(1-blast.age/.45)*.65;ctx.strokeStyle='#ffe5ae';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(blast.x,blast.y+20,blast.age*430,blast.age*155,0,0,Math.PI*2);ctx.stroke()}
  ctx.restore();
 }
 for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1)*(p.smoke?.4:1);ellipse(p.x,p.y,p.size*(p.smoke?1+(1-p.life/p.max):1),p.size,p.color)}ctx.globalAlpha=1;ctx.restore();
 map();if(state==='playing'&&respawn<=0){
 if(player.y<-25){const markerX=clamp(player.x-camera,40,W-40);ctx.fillStyle='#f3d7a0';ctx.beginPath();ctx.moveTo(markerX,109);ctx.lineTo(markerX-6,119);ctx.lineTo(markerX+6,119);ctx.fill();ctx.font='9px sans-serif';ctx.textAlign='center';ctx.fillText(player.highFlight?.stalled?'STALLED':'ABOVE VIEW',markerX,132);ctx.textAlign='left'}
 const homeDirection=Math.abs(player.x-HOME.x)>450;if(homeDirection){ctx.fillStyle='#f0dfaf';ctx.font='11px sans-serif';ctx.fillText(`${player.x>HOME.x?'←':'→'} HOME  ${Math.round(Math.abs(player.x-HOME.x)/10)} m`,26,548)}if(player.speed<70&&!player.ground&&!player.shotDown){ctx.fillStyle='#f0c596';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText('LOW AIRSPEED · LOWER YOUR NOSE',600,145);ctx.textAlign='left'}}
 }
 function pause(){if(state!=='playing'&&state!=='paused')return;state=state==='playing'?'paused':'playing';held.clear();$('pause').textContent=state==='paused'?'Resume ▶':'Pause Ⅱ';if(state==='paused')tell('Flight paused. Press Esc or Resume to continue.',1e6);else tell('Back in the air.',2);engineSound()}
 const keys=new Set(['ArrowUp','ArrowDown','Space','KeyW','KeyS','KeyX','KeyZ','KeyR','Period','Comma','Slash','KeyB','KeyH','KeyM']);
 window.addEventListener('keydown',e=>{if(['SELECT','INPUT','TEXTAREA','SUMMARY','BUTTON'].includes(e.target.tagName))return;if(e.ctrlKey&&e.code==='KeyR'&&!e.repeat){e.preventDefault();start();return}if(e.code==='KeyH'&&!e.repeat){e.preventDefault();toggleHome();return}if(e.code==='KeyM'&&!e.repeat){e.preventDefault();$('sound').onclick();return}if(e.code==='Escape'&&!e.repeat){pause();return}if(keys.has(e.code)){e.preventDefault();if(state!=='playing')return;held.add(e.code);if((e.code==='KeyR'||e.code==='Period')&&!e.repeat)reverse()}});window.addEventListener('keyup',e=>held.delete(e.code));window.addEventListener('blur',()=>{held.clear();if(state==='playing')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause()});
 $('start').onclick=start;$('home').onclick=toggleHome;$('pause').onclick=pause;$('sound').onclick=()=>{muted=!muted;$('sound').textContent=muted?'Sound off':'Sound on';$('sound').setAttribute('aria-pressed',String(!muted));if(!muted)sound('ready');engineSound()};$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('.game').requestFullscreen()}catch{tell('Full screen is not available in this browser.',3)}};
 document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(state!=='playing')return;held.add(b.dataset.key);if(b.dataset.key==='KeyR')reverse()};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>held.delete(b.dataset.key)});
 function frame(now){const dt=Math.min(.033,(now-last)/1000||.016);last=now;update(dt);draw();requestAnimationFrame(frame)}reset();draw();requestAnimationFrame(frame);
 // Small read-only surface for deterministic flight and mission checks.
 window.Sopwith={get snapshot(){return {state,player,enemies,targets,homeStructures,foundations,airfields,bullets,bombs,craters,blasts,birds,flocks,cows,score,lives,respawn,victory,worldWidth:WORLD}},start,pause,groundHeight:terrain,originalGroundHeight:originalTerrain};
})();
