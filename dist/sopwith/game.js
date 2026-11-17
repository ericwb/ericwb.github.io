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
 let state='ready',difficulty='normal',player,enemies=[],targets=[],homeStructures=[],foundations=[],bullets=[],bombs=[],particles=[],craters=[],blasts=[],birds=[],flocks=[],birdWait=7,flockSerial=0,cows=[],scenery=[],debris=[],wrecks=[],flashes=[],film=false,camera=0,time=0,score=0,lives=5,respawn=0,enemyWait=6,noticeAge=0,shake=0,muted=false,ac=null,engine=null,last=0,roll=0,returning=false,victory=null;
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
  const crater={x,radius:clamp(36+speed*.07,40,65)*scale,depth:clamp(15+speed*.045,18,33)*scale};craters.push(crater);
  for(const o of scenery)if(Math.abs(o.x+o.len/2-x)<crater.radius+o.len/2&&(o.kind==='poplar'||o.kind==='oak'||Math.abs(o.x-x)<crater.radius))o.blasted=true;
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
  time=0;score=0;lives=5;camera=HOME.x-W/2;respawn=0;enemyWait=7;roll=0;returning=false;victory=null;$('home').disabled=false;$('home').textContent='Home · H';$('home').setAttribute('aria-pressed','false');shake=0;
  enemies=[];homeStructures=[];targets=[];foundations=[];bullets=[];bombs=[];particles=[];craters=[];blasts=[];birds=[];flocks=[];birdWait=rand(6,10);flockSerial=0;cows=[];debris=[];wrecks=[];flashes=[];held.clear();
  const structure=object=>{
   const friendly=object.faction==='PLAYER1';let kind=['hangar','factory','depot','tank'][object.orient];
   // Source positions are sprite left edges; render around the sprite center.
   const x=(object.x+8)*SX;return {x,y:terrain(x),originalX:object.x,kind,friendly,hp:100,maxHp:100,fire:rand(2,5),dead:false};
  };
  const objects=MAP.objects.filter(o=>o.type==='TARGET');homeStructures=objects.filter(o=>o.faction==='PLAYER1').map(structure);targets=objects.filter(o=>o.faction!=='PLAYER1').map(structure);
  prepareFoundations();buildScenery();
  cows=MAP.objects.filter(o=>o.type==='OX').map((o,i)=>({originalX:o.x,x:(o.x+8)*SX,homeX:(o.x+8)*SX,y:terrain((o.x+8)*SX),phase:i*2.3,dir:i%2?-1:1,dead:false}));
  player=makePlane(HOME.x);hud();
 }
 function start(){difficulty=$('difficulty').value;reset();state='playing';$('pause').disabled=false;$('overlay').hidden=true;$('pause').textContent='Pause';canvas.focus();sound('ready');tell('Hold W to accelerate, then ↓ to lift off.',5)}
 function end(win){$('pause').disabled=true;best=Math.max(best,score);try{localStorage.setItem('sopwith-best',best)}catch{}$('best').textContent='BEST '+best;state=win?'won':'lost';held.clear();engineSound();$('overlay').hidden=false;$('panel-label').textContent=win?'MISSION ACCOMPLISHED':'THE SORTIE IS OVER';$('heading').textContent=win?'Into the sunset.':'A brave flight.';$('message').textContent=win?`All ${targets.length} targets destroyed. Mission complete. Final score: ${score}.`:`${targets.filter(t=>t.dead).length} of ${targets.length} targets destroyed. Score: ${score}. Your next flight starts with a fresh aircraft.`;$('start').textContent='Fly another sortie ↗';$('status').textContent=win?'● MISSION COMPLETE':'● ALL AIRCRAFT LOST';sound('ready')}
 function burst(x,y,size=1,kind='boom'){shake=Math.max(shake,5*size);sound(kind);flashes.push({x,y,r:95*size,life:.3,max:.3});for(let i=0;i<32*size;i++){const a=rand(0,Math.PI*2),v=rand(25,160)*size;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:rand(.35,1.2),max:1.2,size:rand(2,7)*size,color:Math.random()<.55?'#efaa57':'#d7c69c',smoke:false})}for(let i=0;i<9;i++)particles.push({x:x+rand(-12,12),y,vx:rand(-17,17),vy:rand(-40,-10),life:rand(1.3,2.5),max:2.5,size:rand(10,24)*size,color:'#435653',smoke:true})}
 function destroyPlane(p,groundImpact=false){if(p.destroyed)return;stopFallSound(p);p.destroyed=true;p.autopilot=null;if(!p.enemy)cancelHome(p);if(groundImpact)craterAt(p.x,Math.hypot(p.vx,p.vy));p.shotDown=false;burst(p.x,p.y,1);
 scatterDebris(p.x,p.y,p.enemy?['#5d5470','#8fa3b4','#c25a46','#2a2a27']:['#7b6a42','#d3c59d','#b9b6a6','#2a2a27'],11,p.vx*.4,p.vy*.3);
 if(groundImpact||p.y>terrain(p.x)-70){wrecks.push({x:p.x,dir:Math.cos(p.a)>=0?1:-1,enemy:p.enemy,age:0});if(wrecks.length>10)wrecks.shift()}if(p.enemy){enemies=enemies.filter(e=>e!==p);score+=50;return}lives--;respawn=2.2;held.clear();tell(lives?`Aircraft lost. ${lives} ${lives===1?'aircraft':'aircraft'} remaining.`:'No aircraft remaining.',3);if(!lives)end(false)}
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
 function scatterDebris(x,y,colors,count,vx=0,vy=0){
  for(let i=0;i<count;i++){const a=rand(-Math.PI,0),v=rand(60,230);debris.push({x:x+rand(-10,10),y:y+rand(-6,6),vx:vx+Math.cos(a)*v,vy:vy+Math.sin(a)*v,rot:rand(0,6),vr:rand(-12,12),w:rand(3,9),h:rand(1.5,3.5),color:colors[i%colors.length],life:rand(8,12)})}
  if(debris.length>220)debris.splice(0,debris.length-220);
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
   scatterDebris(t.x,t.y-20,t.kind==='factory'?['#94604a','#673f30','#4a4c47','#3a2c24']:t.kind==='hangar'?['#d2c9a6','#8b8064','#4a432f']:t.kind==='tank'?['#6f7350','#3c4130','#8f8e63']:['#a8ae8e','#5c634d','#4a5242'],16,0,-60);
   t.y=terrain(t.x);
   if(t.friendly){tell(`Your ${t.kind==='depot'?'fuel depot':t.kind==='radar'?'radar tower':t.kind==='tank'?'defensive tank':'hangar'} was destroyed.`,4);return}
   const left=targets.filter(t=>!t.dead).length;
   tell(left?`${left} enemy ${left===1?'target':'targets'} remaining.`:'All targets destroyed. The skies are yours.',left?2:6);
   if(!left)returning=true;
  }
 }
 function fire(p){if(p.shotDown||p.destroyed||p.cool>0||p.ammo<=0)return;p.cool=p.enemy?.28:.095;p.ammo--;p.shots=(p.shots||0)+1;p.flashAt=time;const spread=p.enemy?rand(-levels[difficulty].accuracy,levels[difficulty].accuracy):rand(-.012,.012),a=p.a+spread;bullets.push({x:p.x+Math.cos(a)*42,y:p.y+Math.sin(a)*42,vx:p.vx+Math.cos(a)*660,vy:p.vy+Math.sin(a)*660,life:1.35,enemy:p.enemy,tracer:p.shots%(p.enemy?3:4)===0});if(!p.enemy){sound('fire');if(p.shots%2)particles.push({x:p.x+Math.cos(p.a)*10,y:p.y+Math.sin(p.a)*10,vx:p.vx*.85+rand(-15,15),vy:p.vy*.85+rand(-10,20),life:.7,max:.7,size:1.1,color:'#c9a24e',smoke:false})}}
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
  for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;if(p.smoke){p.vx+=(WIND-p.vx)*Math.min(1,dt*.6);p.vy*=Math.exp(-.35*dt)}else p.vy+=100*dt}particles=particles.filter(p=>p.life>0);
  for(const f of flashes)f.life-=dt;flashes=flashes.filter(f=>f.life>0);
  for(const d of debris){d.life-=dt;if(d.rest)continue;d.vy+=260*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.rot+=d.vr*dt;const g=terrain(d.x)-d.h/2;if(d.y>=g){d.y=g;if(d.vy>60){d.vy*=-.3;d.vx*=.5;d.vr*=.5}else d.rest=true}}
  debris=debris.filter(d=>d.life>0);
  for(const w of wrecks)w.age+=dt;wrecks=wrecks.filter(w=>w.age<45);
  const smoke=(x,y,dark,size)=>particles.push({x,y,vx:rand(-6,6),vy:rand(-34,-16),life:rand(1.8,3),max:3,size,color:dark?'#262b29':'#59615c',smoke:true});
  const near=x=>Math.abs(x-camera-W/2)<W*.75;
  if(particles.length<450){
   for(const w of wrecks)if(w.age<28&&near(w.x)&&Math.random()<dt*(w.age<12?8:2.5))smoke(w.x+rand(-8,8),terrain(w.x)-10,Math.random()<.65,rand(5,9));
   for(const t of structures()){if(!near(t.x))continue;const dmg=t.dead?1:1-t.hp/t.maxHp;if(dmg>.35&&Math.random()<dt*(t.dead?2.2:dmg*3))smoke(t.x+rand(-16,16),t.y-(t.dead?8:26),dmg>.6,rand(5,10))}
   for(const p of [...(player&&respawn<=0?[player]:[]),...enemies]){
    const dust=n=>{for(let i=0;i<n;i++)particles.push({x:p.x-p.dir*rand(4,16),y:terrain(p.x)-2,vx:-p.vx*.12+rand(-12,12),vy:rand(-18,-4),life:rand(.6,1.2),max:1.2,size:rand(3,6),color:'#b9ad87',smoke:true})};
    if(p.ground&&Math.abs(p.vx)>40&&Math.random()<dt*Math.abs(p.vx)*.1)dust(1);
    if(p.ground&&p.wasAirborne)dust(10);p.wasAirborne=!p.ground;
   }
  }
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
 function mixColor(a,b,u){return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-u)+parseInt(b.slice(i,i+2),16)*u).toString(16).padStart(2,'0')).join('')}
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
 for(const t of targets){if(difficulty==='practice'||t.dead||t.kind!=='tank'||respawn>0)continue;t.fire-=dt;const distance=Math.hypot(player.x-t.x,player.y-(t.y-20));if(t.fire<=0&&distance<620){const a=Math.atan2(player.y-(t.y-20),player.x-t.x)+rand(-.16,.16);bullets.push({x:t.x,y:t.y-20,vx:Math.cos(a)*260,vy:Math.sin(a)*260,life:2.5,enemy:true,tracer:true});t.fire=cfg.aa}}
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
 // ---- Rendering. Light comes from the sun at the upper right, so lit faces
 // ---- point up and to the right and shadows fall down and to the left.
 const WIND=14,FRONTS=[4130,5640],GLOW=new Set(['#efaa57','#ee9b43','#ffd27a','#f4ad4c']);
 const hash=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
 function lin(x0,y0,x1,y1,stops){const g=ctx.createLinearGradient(x0,y0,x1,y1);if(!g||!g.addColorStop)return stops[0][1];for(const [o,c] of stops)g.addColorStop(o,c);return g}
 function rad(x,y,r0,r1,stops){const g=ctx.createRadialGradient?.(x,y,r0,x,y,r1);if(!g||!g.addColorStop)return stops[0][1];for(const [o,c] of stops)g.addColorStop(o,c);return g}
 // Offscreen canvases are an optional speed-up; every caller has a plain fallback.
 function surface(w,h){try{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');return x?{c,x}:null}catch{return null}}
 const puffs=new Map();
 function puff(color){
  if(puffs.has(color))return puffs.get(color);const s=surface(64,64);let img=null;
  if(s){const g=s.x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,color);g.addColorStop(.5,color+'b0');g.addColorStop(1,color+'00');s.x.fillStyle=g;s.x.fillRect(0,0,64,64);img=s.c}
  puffs.set(color,img);return img;
 }
 function softDot(x,y,r,color,alpha){const img=puff(color);ctx.globalAlpha=clamp(alpha,0,1);if(img)ctx.drawImage(img,x-r*1.5,y-r*1.5,r*3,r*3);else ellipse(x,y,r,r,color);ctx.globalAlpha=1}
 function glow(on){ctx.globalCompositeOperation=on?'lighter':'source-over'}
 let cloudSprites,grain,grainPattern,vignette;
 function makeClouds(){
  cloudSprites=[];
  for(let k=0;k<5;k++){
   const w=320,h=130,s=surface(w,h);if(!s){cloudSprites=null;return}const x=s.x,blobs=[];
   for(let i=0;i<10+k*2;i++){const u=hash(k*31+i),r=16+hash(k*17+i*3)*30*(1-Math.abs(u-.5));blobs.push([50+u*(w-100),h-34-r*.5-hash(i*7+k)*18,r])}
   // Shaded underside first, then sunlit tops offset toward the sun.
   for(const [bx,by,r] of blobs){const g=x.createRadialGradient(bx,by+r*.3,0,bx,by+r*.3,r*1.15);g.addColorStop(0,'#aeb9bd');g.addColorStop(.65,'#aeb9bdcc');g.addColorStop(1,'#aeb9bd00');x.fillStyle=g;x.beginPath();x.arc(bx,by+r*.3,r*1.15,0,7);x.fill()}
   for(const [bx,by,r] of blobs){const g=x.createRadialGradient(bx+r*.35,by-r*.4,r*.1,bx,by,r);g.addColorStop(0,'#fffdf4');g.addColorStop(.82,'#eceee6');g.addColorStop(1,'#e2e7e400');x.fillStyle=g;x.beginPath();x.arc(bx,by,r,0,7);x.fill()}
   // Flatten the base, as fair-weather cumulus are.
   x.globalCompositeOperation='destination-out';const cut=x.createLinearGradient(0,h-40,0,h-20);cut.addColorStop(0,'#0000');cut.addColorStop(1,'#000f');x.fillStyle=cut;x.fillRect(0,h-40,w,40);
   cloudSprites.push(s.c);
  }
 }
 function drawClouds(sunset){
  if(cloudSprites===undefined)makeClouds();
  for(let layer=0;layer<2;layer++){
   const par=layer?.2:.07,scale=layer?1:.5,span=W+700,count=layer?6:8;
   for(let i=0;i<count;i++){
    const seed=layer*50+i,x=((hash(seed)*span*.5+i*span/count-camera*par+time*(layer?3:1.2))%span+span)%span-350,y=(layer?175:105)+hash(seed+9)*(layer?110:60);
    if(cloudSprites){ctx.globalAlpha=(layer?.95:.6)*(1-sunset*.3);ctx.drawImage(cloudSprites[seed%cloudSprites.length],x,y-130*scale,320*scale,130*scale)}
    else{ellipse(x+160*scale,y-30*scale,65*scale,12*scale,'#f4efdc38');ellipse(x+190*scale,y-35*scale,48*scale,13*scale,'#f4efdc38')}
   }
  }
  ctx.globalAlpha=1;
 }
 function balloon(x,y,tint){
  // A tethered observation balloon, hazed by distance.
  ellipse(x,y,24,8,mixColor('#9d947b',tint,.45));ellipse(x+5,y-3,14,3,mixColor('#c3bb9f',tint,.45));
  ctx.fillStyle=mixColor('#8a826b',tint,.45);ctx.beginPath();ctx.moveTo(-20+x,y);ctx.lineTo(-30+x,y-8);ctx.lineTo(-28+x,y);ctx.lineTo(-30+x,y+7);ctx.fill();
  line(x-2,y+8,x,y+16,mixColor('#5c5747',tint,.4),.8);ctx.fillStyle=mixColor('#5c5747',tint,.4);ctx.fillRect(x-1.5,y+16,3,3);line(x,y+19,x+40,y+170,mixColor('#6d6a5a',tint,.6),.5);
 }
 function drawHills(horizon){
  const layers=[{par:.06,base:345,amp:44,f1:.0023,f2:.0061,color:'#7890a0',haze:.5,trees:0},{par:.15,base:392,amp:30,f1:.004,f2:.009,color:'#7f9c86',haze:.32,trees:26},{par:.35,base:440,amp:28,f1:.0035,f2:.011,color:'#5f8068',haze:.1,trees:34}];
  layers.forEach((L,n)=>{
   const col=mixColor(L.color,horizon,L.haze),off=camera*L.par,ridge=x=>{const wx=x+off;return L.base+Math.sin(wx*L.f1+n)*L.amp+Math.sin(wx*L.f2+n*2)*L.amp*.4};
   ctx.fillStyle=lin(0,L.base-L.amp,0,H,[[0,col],[1,mixColor(col,'#2e3b33',.3)]]);ctx.beginPath();ctx.moveTo(0,H);for(let x=0;x<=W+20;x+=16)ctx.lineTo(x,ridge(x));ctx.lineTo(W,H);ctx.fill();
   if(n===0)for(const [bx,phase] of [[2400,0],[5600,2]]){const span=W+900,x=((bx-off)%span+span)%span-300;balloon(x,205+Math.sin(time*.4+phase)*4,horizon)}
   if(!L.trees)return;
   // Hedgerow trees along the ridge, hazed with distance.
   ctx.fillStyle=mixColor(n===1?'#55705c':'#3b5841',horizon,L.haze*.8);const step=L.trees,first=Math.floor(off/step);
   for(let k=first;k<first+W/step+3;k++){const h=hash(k*1.7+n*99);if(h<.4)continue;const x=k*step-off+hash(k+n)*step*.6,y=ridge(x)+2,tall=(n===1?6:9)+h*(n===1?8:12);ctx.beginPath();if(h>.78)ctx.ellipse(x,y-tall*.7,tall*.2,tall*.7,0,0,7);else ctx.ellipse(x,y-tall*.38,tall*.55,tall*.42,0,0,7);ctx.fill()}
  });
 }
 const onRunway=x=>airfields.some(f=>x>f.left-10&&x<f.right+10),inCrater=x=>craters.some(c=>Math.abs(x-c.x)<c.radius);
 function surfacePath(x0,x1,step,dy){ctx.beginPath();for(let x=x0;x<=x1;x+=step){const y=terrain(x)+dy;x===x0?ctx.moveTo(x,y):ctx.lineTo(x,y)}}
 function drawGround(){
  const x0=Math.floor(camera/12)*12,x1=camera+W+12;ctx.lineJoin='round';ctx.lineCap='round';
  ctx.fillStyle=lin(0,200,0,H,[[0,'#6c8452'],[.55,'#53683f'],[1,'#323f2b']]);ctx.beginPath();ctx.moveTo(camera,H);for(let x=x0;x<=x1;x+=12)ctx.lineTo(x,terrain(x));ctx.lineTo(camera+W,H);ctx.fill();
  // Turf: a shaded topsoil band, a grass edge and a sunlit lip.
  ctx.strokeStyle='#44553688';ctx.lineWidth=16;surfacePath(x0,x1,12,9);ctx.stroke();
  ctx.strokeStyle='#7f9150';ctx.lineWidth=4;surfacePath(x0,x1,12,1);ctx.stroke();
  ctx.strokeStyle='#b5bd7c';ctx.lineWidth=1.4;surfacePath(x0,x1,12,-.6);ctx.stroke();
  ctx.strokeStyle='#8a9b58';ctx.lineWidth=1;ctx.beginPath();
  for(let x=Math.floor(camera/7)*7;x<x1;x+=7){const h=hash(x*.37);if(h<.5||onRunway(x)||inCrater(x))continue;const y=terrain(x),t=2+h*4;ctx.moveTo(x,y);ctx.lineTo(x-1.5,y-t);ctx.moveTo(x,y);ctx.lineTo(x+1.5,y-t*.8)}
  ctx.stroke();
 }
 function drawMountains(){
  const leftFoot=MAP.ground.findIndex(h=>h<110)*SX,rightFoot=(MAP.ground.length-1-[...MAP.ground].reverse().findIndex(h=>h<110))*SX;
  for(const side of [-1,1]){
   const edge=side<0?0:WORLD,foot=side<0?leftFoot:rightFoot;if(side<0?camera>foot+20:camera+W<foot-20)continue;
   ctx.fillStyle=lin(edge,0,foot,0,[[0,side<0?'#55604f':'#7d8774'],[1,side<0?'#7d8774':'#55604f']]);ctx.beginPath();ctx.moveTo(edge,H);for(let i=0;i<=45;i++){const x=edge+(foot-edge)*i/45;ctx.lineTo(x,terrain(x))}ctx.lineTo(foot,H);ctx.fill();
   // Rock strata and scree, then snow on the high ground.
   for(let i=1;i<14;i++){const x=edge+(foot-edge)*i/15,u=hash(i+side*7);line(x,terrain(x)+8,x+(foot-edge)*.06,terrain(x)+50+u*40,'#4a5444',1.5);line(x+3,terrain(x)+6,x+(foot-edge)*.05+4,terrain(x)+30,'#a3a891',1)}
   ctx.strokeStyle='#eef0e6';ctx.lineWidth=5;ctx.beginPath();let on=false;for(let i=0;i<=60;i++){const x=edge+(foot-edge)*i/60,y=terrain(x);if(y<70){on?ctx.lineTo(x,y+1.5):ctx.moveTo(x,y+1.5);on=true}else on=false}ctx.stroke();
  }
 }
 function drawCraters(){
  for(const c of craters){
   if(c.x+c.radius<camera-30||c.x-c.radius>camera+W+30)continue;
   const a=c.x-c.radius*.92,b=c.x+c.radius*.92;
   ctx.strokeStyle='#3e3426';ctx.lineWidth=12;surfacePath(a,b,c.radius/10,6);ctx.stroke();
   ctx.strokeStyle='#2a251d';ctx.lineWidth=2.5;surfacePath(a,b,c.radius/10,1);ctx.stroke();
   ellipse(c.x,terrain(c.x)+1,c.radius*.25,2,'#4b5551');
   for(const side of [-1,1]){const x=c.x+side*c.radius*.92,y=terrain(x);ellipse(x,y-1,c.radius*.22,4.5,'#6b5a40');ellipse(x+side*2,y-3,c.radius*.12,2.5,'#85704f')}
   for(let i=0;i<6;i++){const u=hash(c.x+i*13),x=c.x+(u-.5)*c.radius*2.7;ellipse(x,terrain(x)-1,1.5+u*2,1.2+u,'#5c4d36')}
  }
 }
 function buildScenery(){
  scenery=[];
  const blocked=x=>x<300||x>WORLD-300||originalTerrain(x)<150||airfields.some(f=>x>f.left-70&&x<f.right+70)||foundations.some(p=>Math.abs(x-p.x)<p.radius+30)||FRONTS.some(f=>Math.abs(x-f)<280);
  let x=200;
  for(let i=1;x<WORLD-200;i++){
   const h=hash(i*3.1);x+=55+h*150;if(blocked(x))continue;
   const kind=h<.35?'poplar':h<.62?'oak':h<.8?'hedge':'fence',len=40+hash(i*5.3)*70;
   if((kind==='hedge'||kind==='fence')&&blocked(x+len))continue;
   scenery.push({x,kind,s:.75+hash(i*7.7)*.5,len:kind==='hedge'||kind==='fence'?len:0,blasted:false});
   if(kind==='poplar'&&hash(i*9)>.45){const n=2+Math.floor(hash(i)*3);for(let k=1;k<=n;k++){const px=x+k*15;if(!blocked(px))scenery.push({x:px,kind:'poplar',s:.8+hash(i*k)*.35,len:0,blasted:false})}x+=n*15}
  }
 }
 function drawScenery(){
  for(const o of scenery){
   if(o.x<camera-140||o.x>camera+W+40)continue;const y=terrain(o.x),s=o.s;
   if(o.blasted){line(o.x,y,o.x+1,y-8*s,'#2f2a22',3);line(o.x+1,y-8*s,o.x+4,y-12*s,'#2f2a22',1.5);continue}
   if(o.kind==='poplar'){const h=58*s,w=8*s;line(o.x,y,o.x,y-12*s,'#4a3f30',2.5);ellipse(o.x,y-h*.55,w,h*.5,'#3a5334');ellipse(o.x+w*.35,y-h*.6,w*.55,h*.4,'#52703d');ellipse(o.x+w*.45,y-h*.75,w*.28,h*.18,'#6c8a4a')}
   else if(o.kind==='oak'){const r=13*s;line(o.x,y,o.x,y-r*1.4,'#4a3f30',4*s);for(const [dx,dy,k] of [[-r*.8,-r*1.6,.8],[r*.8,-r*1.7,.85],[0,-r*2.3,1],[-r*.2,-r*1.5,.9]])ellipse(o.x+dx,y+dy,r*k,r*k*.85,'#38512f');for(const [dx,dy,k] of [[r*.7,-r*2,.55],[r*.2,-r*2.55,.55],[r*1.05,-r*1.55,.4]])ellipse(o.x+dx,y+dy,r*k,r*k*.8,'#57733f');ellipse(o.x+r*.45,y-r*2.65,r*.25,r*.18,'#77924f')}
   else if(o.kind==='hedge'){for(let x=o.x;x<o.x+o.len;x+=7){const yy=terrain(x),u=hash(x*.13);ellipse(x,yy-5-u*2,6,6+u*2,'#3c5534');ellipse(x+2,yy-8-u*2,3.5,3,'#58723f')}}
   else{ctx.strokeStyle='#6e5f45';ctx.lineWidth=1.3;ctx.beginPath();for(let x=o.x;x<=o.x+o.len;x+=14){const yy=terrain(x);ctx.moveTo(x,yy);ctx.lineTo(x,yy-11)}for(const dy of [-9,-5]){for(let x=o.x;x<=o.x+o.len;x+=14){const yy=terrain(x)+dy;x===o.x?ctx.moveTo(x,yy):ctx.lineTo(x,yy)}}ctx.stroke()}
  }
 }
 // Two opposing trench lines with no man's land, mud and wire between them.
 function drawFronts(){
  for(const fx of FRONTS){
   if(Math.abs(fx-camera-W/2)>W)continue;
   ctx.strokeStyle='#5b4d38';ctx.lineWidth=8;surfacePath(fx-250,fx+250,6,3);ctx.stroke();
   for(let i=0;i<8;i++){const x=fx-230+hash(fx+i)*460;ellipse(x,terrain(x)+2,8+hash(i+fx)*10,3.5,'#3b3125')}
   for(let i=0;i<3;i++){const x=fx-150+hash(fx*3+i)*300,y=terrain(x),h=24+hash(i)*20;line(x,y,x+2,y-h,'#2e2a23',3);line(x+2,y-h*.6,x+9,y-h*.85,'#2e2a23',1.5)}
   for(const side of [-1,1]){
    const tx=fx+side*85;ctx.fillStyle='#2a241b';ctx.beginPath();ctx.moveTo(tx-26,terrain(tx-26));for(let k=0;k<=8;k++){const x=tx-26+k*6.5;ctx.lineTo(x,terrain(x)+(k%2?13:9))}ctx.lineTo(tx+26,terrain(tx+26));ctx.fill();
    for(const lip of [-1,1])for(let j=0;j<6;j++){const x=tx+lip*(28+(j%3)*5),y=terrain(x)-2-Math.floor(j/3)*3.5;ellipse(x,y,4.5,2.3,'#9d8e69');line(x-4,y+1.8,x+4,y+1.8,'#6f6348',.8)}
   }
   // Barbed wire on crossed stakes.
   ctx.strokeStyle='#4b4a44';ctx.lineWidth=.8;ctx.beginPath();
   for(let x=fx-50;x<=fx+50;x+=16){const y=terrain(x);ctx.moveTo(x-3,y);ctx.lineTo(x+3,y-12);ctx.moveTo(x+3,y);ctx.lineTo(x-3,y-12)}
   for(let x=fx-50;x<=fx+50;x+=4.5){const y=terrain(x)-6;ctx.moveTo(x+4,y);ctx.ellipse(x,y,4,5,0,0,7)}
   ctx.stroke();
  }
 }
 function drawShadow(p){
  // A soft shadow under each aircraft: the strongest cue for its height.
  const h=terrain(p.x)-p.y;if(h<0||h>640)return;const gx=p.x-h*.32,gy=terrain(gx),k=clamp(h/640,0,1);
  ctx.fillStyle=`rgba(22,32,20,${(.38*(1-k)).toFixed(3)})`;ctx.beginPath();ctx.ellipse(gx,gy+1,38*(1-k*.55),3.6*(1-k*.4),0,0,7);ctx.fill();
 }
 // Side-view aircraft drawn in light 3D: phi rolls the airframe about its
 // long axis, so wings open into planform views during a reversal roll.
 function plane(p){
  ctx.save();ctx.translate(p.x,p.y);
  if(p===player&&victory){const scale=1-.5*clamp(victory.age/5,0,1);ctx.scale(scale,scale)}
  const flip=Math.cos(p.a)<0?-1:1;ctx.rotate(p.a);ctx.scale(1,flip);
  const phi=p.roll>0?(1-p.roll/.4)*Math.PI*2:0,c=Math.cos(phi),s=Math.sin(phi),Y=y=>y*c,F=y=>y*(c<0?-1:1)*(.6+.4*Math.abs(c));
  const da=angleDiff(p.a,p.drawA??p.a)*flip;p.drawA=p.a;p.elev=(p.elev||0)+(clamp(da*45,-1,1)-(p.elev||0))*.25;
  const fokker=p.enemy,top=fokker?'#5d5470':'#7b6a42',under=fokker?'#8fa3b4':'#d3c59d';
  const wing=(x0,x1,y,th,span)=>{
   const yc=Y(y),half=Math.max(th/2,th/2*Math.abs(c)+span*Math.abs(s));
   ctx.fillStyle=Math.abs(s)<.15?lin(0,yc-half,0,yc+half,[[0,mixColor(top,'#ffffff',.18)],[1,under]]):(s>0?top:under);
   ctx.beginPath();ctx.roundRect(x0,yc-half,x1-x0,2*half,fokker?1:Math.min(4,half));ctx.fill();
   if(Math.abs(s)>.35){
    for(let k=1;k<8;k++)line(x0+1,yc-half+2*half*k/8,x1-1,yc-half+2*half*k/8,'#00000018',1);
    const xm=(x0+x1)/2,r=Math.min(7,(x1-x0)*.2);
    for(const sign of [-1,1]){const yy=yc+sign*span*.72*Math.abs(s);if(fokker){ctx.fillStyle='#f0ede2';ctx.fillRect(xm-r,yy-r*Math.abs(s),r*2,r*2*Math.abs(s));ctx.fillStyle='#1d1d1d';ctx.fillRect(xm-r*.8,yy-r*.25*Math.abs(s),r*1.6,r*.5*Math.abs(s));ctx.fillRect(xm-r*.25,yy-r*.8*Math.abs(s),r*.5,r*1.6*Math.abs(s))}else for(const [rr,col] of [[1,'#2d4f8c'],[.66,'#f2eee0'],[.33,'#b63a32']])ellipse(xm,yy,r*rr,r*rr*Math.abs(s),col)}
   }
  };
  const strut=(x,y0,y1,z,w,col)=>line(x,Y(y0)-z*s,x,Y(y1)-z*s,col,w);
  // Tailplane and elevator.
  wing(-41,-30,-4,2,17);line(-40,Y(-4),-48,Y(-4)+p.elev*4*c,mixColor(top,'#000000',.15),2);
  // Undercarriage: V struts, wheels, and on the Fokker its axle wing.
  line(8,Y(6),15,Y(15),'#4a4436',1.8);line(23,Y(6),15,Y(15),'#4a4436',1.8);
  if(fokker){ctx.fillStyle=top;ctx.fillRect(9,Y(15)-1.5,13,3)}
  ellipse(15,Y(15),4.6,4.6*Math.max(.35,Math.abs(c)),'#262722');ellipse(15,Y(15),1.7,1.7,'#9a9a8a');
  wing(1,32,7.5,3,48);
  // Interplane and cabane struts with rigging wires.
  for(const z of Math.abs(s)>.05?[44,-44]:[0]){strut(7,-20,7.5,z,1.6,'#5d4f39');strut(27,-20,7.5,z,1.6,'#5d4f39');line(7,Y(-20)-z*s,27,Y(7.5)-z*s,'#3d3a33',.6);line(27,Y(-20)-z*s,7,Y(7.5)-z*s,'#3d3a33',.6)}
  strut(12,-20,-8,0,1.3,'#5d4f39');strut(20,-20,-9,0,1.3,'#5d4f39');
  // Fin and rudder: RFC tricolour on the Camel, white with a cross on the Fokker.
  ctx.fillStyle=top;ctx.beginPath();ctx.moveTo(-30,F(-6));ctx.lineTo(-38,Y(-14));ctx.lineTo(-40,F(-4));ctx.fill();
  ctx.beginPath();ctx.moveTo(-38,Y(-15));ctx.quadraticCurveTo(-47,Y(-16),-47,Y(-6));ctx.lineTo(-46,Y(2));ctx.lineTo(-39,F(1));ctx.closePath();
  ctx.fillStyle=fokker?'#ece9de':lin(-47,0,-38,0,[[0,'#b63a32'],[.36,'#b63a32'],[.36,'#f2eee0'],[.68,'#f2eee0'],[.68,'#2d4f8c'],[1,'#2d4f8c']]);ctx.fill();
  if(fokker){ctx.fillStyle='#1d1d1d';ctx.fillRect(-44.5,Y(-9)-1.2,5,2.4);ctx.fillRect(-43.2,Y(-11.5),2.4,5*c)}
  // Fuselage, lit from above with a pale doped underside.
  ctx.beginPath();
  if(fokker){ctx.moveTo(-41,F(-4));ctx.lineTo(-14,F(-10));ctx.lineTo(30,F(-10));ctx.lineTo(37,F(-9));ctx.lineTo(37,F(6));ctx.lineTo(30,F(7));ctx.lineTo(-14,F(5));ctx.lineTo(-41,F(1))}
  else{ctx.moveTo(-41,F(-4));ctx.lineTo(-12,F(-9));ctx.lineTo(9,F(-10));ctx.quadraticCurveTo(13,F(-15),18,F(-15));ctx.quadraticCurveTo(24,F(-15),27,F(-10));ctx.lineTo(30,F(-10));ctx.quadraticCurveTo(39,F(-8),39,F(-1));ctx.quadraticCurveTo(39,F(7),30,F(7));ctx.lineTo(8,F(7));ctx.lineTo(-12,F(5));ctx.lineTo(-41,F(1))}
  ctx.closePath();const lo=Math.min(F(-15),F(7)),hi=Math.max(F(-15),F(7)),up=c>=0;
  ctx.fillStyle=lin(0,lo,0,hi,up?[[0,mixColor(top,'#ffffff',.22)],[.5,top],[.82,mixColor(top,'#000000',.2)],[1,under]]:[[0,under],[.18,mixColor(top,'#000000',.2)],[.5,top],[1,mixColor(top,'#ffffff',.22)]]);ctx.fill();
  if(fokker){
   // Printed lozenge camouflage, a red Jasta nose and a car-style radiator.
   ctx.save();ctx.clip();const lz=['#4e4563','#6e5a4c','#45523f','#6b6a8a','#7d5a52'];for(let i=0;i<9;i++)for(let j=-2;j<2;j++){ctx.fillStyle=lz[(i*3+j*7+20)%5]+'88';ctx.beginPath();const x=-40+i*6+(j&1)*3,y=F(j*5);ctx.moveTo(x,y-3);ctx.lineTo(x+3,y);ctx.lineTo(x,y+3);ctx.lineTo(x-3,y);ctx.fill()}
   ctx.fillStyle=lin(0,lo,0,hi,[[0,'#c25a46'],[1,'#7d3328']]);ctx.fillRect(16,-20,24,40);ctx.restore();
   ctx.fillStyle='#3a3b38';ctx.fillRect(36,Math.min(F(-9),F(6)),2,Math.abs(F(6)-F(-9)));for(let k=0;k<4;k++)line(36,F(-7+k*4),38,F(-7+k*4),'#7d807a',.6);
   line(22,F(-10),27,F(-13),'#2f2f2c',1.6);
   ctx.fillStyle='#f0ede2';ctx.fillRect(-25,F(-1)-5,10,10*Math.abs(F(1)));ctx.fillStyle='#1d1d1d';ctx.fillRect(-24,F(-1)-1.4,8,2.8);ctx.fillRect(-21.4,F(-1)-4*Math.abs(F(1)),2.8,8*Math.abs(F(1)))
  }else{
   // Aluminium rotary cowling and the Vickers guns on the hump.
   ctx.fillStyle=lin(0,F(-10),0,F(7),[[0,'#d9d6c8'],[.45,'#a9a698'],[1,'#6e6c63']]);ctx.beginPath();ctx.moveTo(30,F(-10));ctx.quadraticCurveTo(39,F(-8),39,F(-1));ctx.quadraticCurveTo(39,F(7),30,F(7));ctx.closePath();ctx.fill();
   line(31,F(-9),31,F(6),'#5b5a52',.8);
   const k=Math.abs(F(1));for(const [rr,col] of [[5.5,'#2d4f8c'],[3.7,'#f2eee0'],[1.9,'#b63a32']])ellipse(-20,F(-2),rr,rr*k,col);
  }
  line(12,F(-13),27,F(-12),'#2a2a27',1.4);
  // Stitching along the longeron.
  line(-38,F(-1.5),26,F(-3.5),'#00000022',.8);
  // Pilot: leather helmet, goggles and a scarf streaming in the slipstream.
  ctx.strokeStyle='#ebe6d6';ctx.lineWidth=1.6;ctx.beginPath();const len=8+clamp(p.speed,0,260)*.05;ctx.moveTo(-6,F(-10));for(let i=1;i<=4;i++)ctx.lineTo(-6-len*i/4,F(-10.5+Math.sin(time*16+i*1.7)*1.3*i/4));ctx.stroke();
  ellipse(-3,F(-12.5),4.2,3.6*Math.abs(F(1)),'#5a4030');ellipse(-.5,F(-13),1.5,1.1,'#c9d4d0');line(3,F(-10),5,F(-14),'#c8d8d4',1);
  if(p.health<40)for(let i=0;i<5;i++)ellipse(-32+hash(i*5+(p.enemy?1:0))*52,F(-6+hash(i+3)*9),1.4,1.1,'#1d1b17');
  wing(-1,34,-20,3.5,52);
  // Propeller: a translucent disc when running, a blade when idling or dead.
  const running=!p.shotDown&&p.fuel>0,rpm=running?p.throttle:0;
  ellipse(39.5,0,2.2,2.6,'#4d3f2e');
  if(running&&rpm>.05){ctx.fillStyle=lin(0,-16,0,16,[[0,'#f5efd800'],[.2,`rgba(225,215,190,${.1+rpm*.22})`],[.8,`rgba(225,215,190,${.1+rpm*.22})`],[1,'#f5efd800']]);ctx.beginPath();ctx.ellipse(40.5,0,2.4,16,0,0,7);ctx.fill();line(40.5,-15,40.5,15,`rgba(120,95,60,${(.35-rpm*.25).toFixed(3)})`,1)}
  else{const spin=running?Math.sin(time*14):.75;line(40,-14*spin,40,14*spin,'#6b4c2e',2.2)}
  if(time-(p.flashAt??-9)<.05){glow(true);ellipse(43,F(-13),8,3,'#ffcf6a');ellipse(45,F(-13),3.5,1.5,'#fff3c4');glow(false)}
  if(p.onFire){glow(true);const f=Math.sin(time*28);ellipse(26,F(-5),12+f*3,6,'#e8742c');ellipse(30,F(-6),7,4,'#ffd27a');ellipse(16,F(-6),7+f*2,4,'#b9481c');glow(false)}
  ctx.restore();
 }
 // Smoke, scorch and fire overlays for a structure that has taken hits.
 function scorch(t,w,h){
  if(t.hp>=t.maxHp)return;const dmg=1-t.hp/t.maxHp,n=1+Math.floor(dmg*5);
  for(let i=0;i<n;i++){const u=hash(t.originalX*3+i),v=hash(t.originalX*7+i*5);softDot(-w*.4+u*w*.8,-h*.15-v*h*.65,3+dmg*5,'#262420',.35+dmg*.25)}
  if(dmg>.5){const f=.65+.35*Math.sin(time*19+t.x);glow(true);ellipse(-w*.2+hash(t.originalX)*w*.4,-h*.35,6*f,9*f,'#c8641e');ellipse(-w*.2+hash(t.originalX)*w*.4,-h*.3,3*f,4*f,'#ffcf7a');glow(false)}
 }
 function building(t){
  ctx.save();ctx.translate(t.x,t.y);
  if(t.dead){
   ctx.fillStyle=lin(0,-18,0,0,[[0,'#5d5b4c'],[1,'#2f322a']]);ctx.beginPath();ctx.moveTo(-34,0);for(let i=0;i<=8;i++)ctx.lineTo(-30+i*7.5,-4-hash(t.originalX+i)*14);ctx.lineTo(34,0);ctx.fill();
   for(let i=0;i<3;i++){const x=-20+i*18,a=hash(t.originalX*2+i)-.5;line(x,-2,x+Math.sin(a)*22,-6-Math.cos(a)*16,'#1f1d19',2.5)}
   glow(true);for(let i=0;i<3;i++){const f=.5+.5*Math.sin(time*(5+i)+i*2);ellipse(-18+i*17,-3,4*f,2*f,'#d0541c')}glow(false);ctx.restore();return;
  }
  const factory=t.kind==='factory',tank=t.kind==='tank';
  if(t.kind==='hangar'){
   // A Bessonneau canvas hangar on a timber frame, open to show a parked aircraft.
   const cv=t.friendly?'#d2c9a6':'#bcae8c',dk=mixColor(cv,'#3a3424',.35);
   line(-31,-21,-42,0,'#8b8064',.8);line(31,-21,42,0,'#8b8064',.8);
   ctx.fillStyle=lin(-34,0,34,0,[[0,dk],[.6,cv],[1,mixColor(cv,'#ffffff',.15)]]);ctx.beginPath();ctx.moveTo(-33,0);ctx.lineTo(-32,-21);ctx.lineTo(32,-21);ctx.lineTo(33,0);ctx.closePath();ctx.fill();
   ctx.fillStyle=lin(0,-33,0,-21,[[0,mixColor(cv,'#ffffff',.3)],[1,cv]]);ctx.beginPath();ctx.moveTo(-32,-21);ctx.lineTo(-24,-33);ctx.lineTo(24,-33);ctx.lineTo(32,-21);ctx.closePath();ctx.fill();
   line(-32,-21,32,-21,dk,1.2);for(let x=-24;x<=24;x+=8)line(x,-32,x*1.1,0,'#4a432f30',1);
   ctx.fillStyle='#24251f';ctx.fillRect(-14,-19,28,19);
   ctx.fillStyle='#62594a';ctx.beginPath();ctx.moveTo(-11,-3);ctx.lineTo(-7,-14);ctx.lineTo(-3,-14);ctx.lineTo(-1,-6);ctx.lineTo(11,-5);ctx.lineTo(11,-2);ctx.closePath();ctx.fill();
   ellipse(-14.5,-10,2.2,10,dk);ellipse(14.5,-10,2.2,10,mixColor(cv,'#ffffff',.1));
   scorch(t,64,33);
   line(12,-33,12,-63,'#d1c9a1',1.6);ctx.fillStyle=t.friendly?'#a9d2bf':'#d1a17f';ctx.beginPath();ctx.moveTo(13,-62);ctx.lineTo(32,-61+Math.sin(time*3)*2);ctx.lineTo(31,-53+Math.sin(time*3)*2);ctx.lineTo(13,-54);ctx.fill();
  }else if(factory){
   // Brick works with a north-light sawtooth roof and banded chimneys.
   for(const cx of [13,28]){
    for(let i=0;i<4;i++){const age=(time*.2+i/4+cx*.013)%1;softDot(cx+4+age*WIND*1.8,-80-age*36,4+age*11,'#5b625e',(1-age)*.38)}
    ctx.fillStyle=lin(cx,0,cx+8,0,[[0,'#5a392b'],[1,'#9a634a']]);ctx.fillRect(cx,-76,8,36);line(cx-.6,-75,cx+8.6,-75,'#3a271e',2.4);line(cx,-62,cx+8,-62,'#46302455',1.2);
   }
   ctx.fillStyle=lin(-34,0,34,0,[[0,'#673f30'],[.7,'#94604a'],[1,'#ab7258']]);ctx.fillRect(-33,-38,66,38);
   ctx.strokeStyle='#48291f55';ctx.lineWidth=.7;ctx.beginPath();for(let r=0;r<10;r++){const y=-35+r*3.5;ctx.moveTo(-33,y);ctx.lineTo(33,y);for(let x=-33+(r%2)*3;x<33;x+=6){ctx.moveTo(x,y);ctx.lineTo(x,y+3.5)}}ctx.stroke();
   for(let i=0;i<4;i++){const x0=-34+i*17,x1=x0+17;ctx.fillStyle=lin(0,-45,0,-38,[[0,'#74776f'],[1,'#4a4c47']]);ctx.beginPath();ctx.moveTo(x0,-38);ctx.lineTo(x1,-45);ctx.lineTo(x1,-38);ctx.closePath();ctx.fill();line(x1-.8,-44.5,x1-.8,-38.5,'#b9ccc7',1.6)}
   for(const y of [-31,-18])for(const x of [-26,-12,2]){ctx.fillStyle='#3a2c24';ctx.fillRect(x-1,y-1,10,9);const broken=t.hp<50&&hash(t.originalX+x*y)>.4;ctx.fillStyle=broken?'#1b1c19':lin(x,y,x+8,y+7,[[0,'#dfe6d8'],[1,'#7a8f88']]);ctx.fillRect(x,y,8,7);line(x+4,y,x+4,y+7,'#3a2c24',.8);line(x,y+3.5,x+8,y+3.5,'#3a2c24',.8)}
   ctx.fillStyle='#3a2f26';ctx.fillRect(17,-17,12,17);line(23,-17,23,0,'#261f19',1);
   scorch(t,64,38);
  }else if(tank){
   // A Renault FT light tank whose turret tracks the aircraft overhead.
   const face=(t.friendly?t.x<HOME.x?-1:1:t.x<HOME.x?1:-1),base='#6f7350',light='#8f8e63',dark='#3c4130';
   ctx.save();ctx.scale(face,1);
   ctx.fillStyle=dark;ctx.beginPath();ctx.moveTo(-24,-1);ctx.lineTo(24,-1);ctx.quadraticCurveTo(33,-3,31,-12);ctx.quadraticCurveTo(29,-21,19,-19);ctx.lineTo(-22,-15);ctx.quadraticCurveTo(-28,-13,-28,-8);ctx.quadraticCurveTo(-28,-1,-24,-1);ctx.fill();
   for(let i=0;i<6;i++)ellipse(-20+i*8,-6,3,3,'#262a20');ellipse(25,-12,5.5,5.5,'#4c5440');ellipse(25,-12,2,2,'#262a20');
   ctx.strokeStyle='#1e2119';ctx.lineWidth=1;ctx.beginPath();for(let x=-24;x<26;x+=4){ctx.moveTo(x,-1);ctx.lineTo(x,1)}ctx.stroke();
   ctx.fillStyle=lin(0,-27,0,-14,[[0,light],[1,base]]);ctx.beginPath();ctx.moveTo(-22,-15);ctx.lineTo(-20,-25);ctx.lineTo(4,-26);ctx.lineTo(22,-19);ctx.lineTo(20,-15);ctx.closePath();ctx.fill();
   ellipse(-12,-20,6,3,'#575a3a');ellipse(8,-19,5,2.5,'#9b8f62');
   line(-23,-14,-33,-4,dark,3);line(-33,-4,-30,-1,dark,2);
   const aim=player?clamp(Math.atan2(player.y-(t.y-30),(player.x-t.x)*face),-1.45,-.05):-.4;
   ctx.save();ctx.translate(-2,-30);ctx.rotate(aim);ctx.fillStyle='#43482f';ctx.fillRect(0,-1.6,17,3.2);ctx.restore();
   ctx.fillStyle=lin(-10,0,8,0,[[0,base],[1,light]]);ctx.beginPath();ctx.moveTo(-10,-25);ctx.lineTo(-9,-34);ctx.lineTo(5,-34);ctx.lineTo(7,-25);ctx.closePath();ctx.fill();ellipse(-2,-35,5,2.2,'#5d6145');
   scorch(t,50,28);ctx.restore();
  }else{
   // Riveted fuel tank on a braced timber trestle.
   for(const x of [-20,-8,8,20])line(x,-16,x,0,'#4a5242',3);line(-20,-3,-8,-14,'#4a5242',1);line(8,-14,20,-3,'#4a5242',1);
   ctx.fillStyle=lin(0,-42,0,-16,[[0,'#d0d3b5'],[.35,'#a8ae8e'],[1,'#5c634d']]);ctx.beginPath();ctx.roundRect(-30,-42,60,26,13);ctx.fill();
   for(const x of [-15,0,15])line(x,-41,x,-17,'#5d634e88',1);line(-21,-38.5,21,-38.5,'#eef0d888',1.5);
   line(24,-17,24,-40,'#3e4538',1);line(27,-17,27,-40,'#3e4538',1);for(let y=-20;y>-40;y-=4)line(24,y,27,y,'#3e4538',.8);
   ctx.fillStyle='#7c3c2c';ctx.font='bold 7px sans-serif';ctx.textAlign='center';ctx.fillText(t.friendly?'PETROL':'BENZIN',-2,-26);ctx.textAlign='left';
   scorch(t,58,42);
  }
  if(t.friendly){line(36,0,36,-30,'#b5c8ad',1);ctx.fillStyle='#a6d6c2';ctx.fillRect(36,-30,12,7);ctx.restore();return}
  const bob=Math.sin(time*2)*3;ctx.fillStyle='#df9c76';ctx.beginPath();ctx.moveTo(0,-96+bob);ctx.lineTo(5,-90+bob);ctx.lineTo(0,-84+bob);ctx.lineTo(-5,-90+bob);ctx.closePath();ctx.fill();if(t.hp<100){ctx.fillStyle='#203b35';ctx.fillRect(-23,-108,46,3);ctx.fillStyle='#e1b57c';ctx.fillRect(-23,-108,46*t.hp/100,3)}ctx.restore();
 }
 function drawAirfield(field){
  ctx.strokeStyle=field.friendly?'#9fae72':'#a3a174';ctx.lineWidth=7;surfacePath(field.left,field.right,4,0);ctx.stroke();
  for(let x=field.left+15;x<field.right;x+=42){ctx.strokeStyle='#e8debb';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,terrain(x));for(let dx=3;dx<=23;dx+=3)ctx.lineTo(x+dx,terrain(x+dx));ctx.stroke()}
  // A striped windsock streaming downwind.
  const pole=field.right+15,ground=terrain(pole);line(pole,ground,pole,ground-47,'#d2c69d',2);
  for(let k=0;k<4;k++){const x=pole+k*7,w=6-k*1.1,y=ground-44+k*1.2+Math.sin(time*6+k)*1.2*k/3;ctx.fillStyle=k%2?'#f1ebd8':'#e0793d';ctx.beginPath();ctx.moveTo(x,y-w);ctx.lineTo(x+7,y-w+1.1+Math.sin(time*6+k+1)*.6);ctx.lineTo(x+7,y+w-1.1+Math.sin(time*6+k+1)*.6);ctx.lineTo(x,y+w);ctx.fill()}
  ctx.font='10px sans-serif';ctx.fillStyle=field.friendly?'#cae5c8':'#f3c2a5';ctx.textAlign='center';ctx.fillText(field.name,field.x,terrain(field.x)+30);ctx.textAlign='left';
 }
 function map(){
  const x=355,y=574,w=490,h=24;ctx.fillStyle='#193b3bbd';ctx.beginPath();ctx.roundRect(x-12,y-10,w+24,h+20,9);ctx.fill();line(x,y+12,x+w,y+12,'#c4c5a74f',1);
  for(const field of airfields){ctx.fillStyle=field.friendly?'#b9d5a6':'#d69e82';ctx.fillRect(x+field.left/WORLD*w,y+8,(field.right-field.left)/WORLD*w,7)}
  for(const t of structures()){ctx.fillStyle=t.dead?'#667e72':t.friendly?'#a6d6c2':'#e6a187';ctx.fillRect(x+t.x/WORLD*w-2,y+6,4,9)}
  for(const e of enemies)ellipse(x+e.x/WORLD*w,y+2,2,2,'#db8d7a');ellipse(x+player.x/WORLD*w,y+2,3,3,'#f8ecc4');
  ctx.fillStyle='#adbfab';for(const edge of [x,x+w]){ctx.beginPath();ctx.moveTo(edge-6,y+15);ctx.lineTo(edge,y+2);ctx.lineTo(edge+6,y+15);ctx.fill()}
  ctx.font='8px sans-serif';ctx.textAlign='center';ctx.fillText('HOME',x+HOME.x/WORLD*w,y+30);ctx.fillText('ENEMY AIRFIELD',x+ENEMY.x/WORLD*w,y+30);ctx.textAlign='left';
 }
 function drawWreck(w){
  const y=terrain(w.x);ctx.save();ctx.translate(w.x,y+2);ctx.scale(w.dir,1);
  const body=w.enemy?'#3d3440':'#3f3829',burnt='#1f1d1a';
  ctx.save();ctx.rotate(.45);ctx.fillStyle=lin(0,-10,0,4,[[0,body],[1,burnt]]);ctx.beginPath();ctx.moveTo(-36,-7);ctx.lineTo(-6,-10);ctx.lineTo(14,-6);ctx.lineTo(16,3);ctx.lineTo(-6,2);ctx.lineTo(-36,-2);ctx.fill();
  ctx.fillStyle=w.enemy?'#bdb9ad':'#8a3a30';ctx.beginPath();ctx.moveTo(-34,-6);ctx.lineTo(-42,-17);ctx.lineTo(-44,-4);ctx.fill();ctx.restore();
  ctx.save();ctx.rotate(-.35);ctx.fillStyle=burnt;ctx.fillRect(-22,-4,30,3);ctx.restore();
  line(-10,-2,-4,-14,'#2e2a24',1.4);line(4,-1,12,-12,'#2e2a24',1.4);
  if(w.age<12){const f=1-w.age/12;glow(true);for(let i=0;i<3;i++){const fl=.6+.4*Math.sin(time*(17+i*5)+i);ellipse(-8+i*9,-6-fl*4,6*fl*f+2,9*fl*f+2,i===1?'#ffcf72':'#d6621f')}glow(false)}
  ctx.restore();
 }
 function drawDebris(){
  for(const d of debris){if(d.x<camera-40||d.x>camera+W+40)continue;ctx.save();ctx.globalAlpha=clamp(d.life/1.5,0,1);ctx.translate(d.x,d.y);ctx.rotate(d.rot);ctx.fillStyle=d.color;ctx.fillRect(-d.w/2,-d.h/2,d.w,d.h);ctx.restore()}
 }
 function drawParticles(){
  for(const q of particles){if(!q.smoke)continue;const life=clamp(q.life/q.max,0,1),r=q.size*(1+(1-life)*1.6);softDot(q.x,q.y,r,q.color,life*.45)}
  glow(true);for(const q of particles)if(!q.smoke&&GLOW.has(q.color)){const life=clamp(q.life/q.max,0,1);softDot(q.x,q.y,q.size*1.4,q.color,life)}
  for(const f of flashes){const a=f.life/f.max;ctx.fillStyle=rad(f.x,f.y,0,f.r,[[0,`rgba(255,214,140,${(.55*a).toFixed(3)})`],[1,'rgba(255,170,80,0)']]);ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,7);ctx.fill()}
  glow(false);
  for(const q of particles)if(!q.smoke&&!GLOW.has(q.color)){ctx.globalAlpha=clamp(q.life/q.max,0,1);ellipse(q.x,q.y,q.size,q.size,q.color)}ctx.globalAlpha=1;
 }
 function drawBullets(){
  for(const b of bullets)if(!b.tracer)line(b.x-b.vx*.009,b.y-b.vy*.009,b.x,b.y,b.enemy?'#f1d2b0':'#fff6cf',1.3);
  glow(true);for(const b of bullets)if(b.tracer){line(b.x-b.vx*.03,b.y-b.vy*.03,b.x,b.y,b.enemy?'#ff7d45':'#ffc65a',3);line(b.x-b.vx*.014,b.y-b.vy*.014,b.x,b.y,'#fff4d0',1.2)}glow(false);
 }
 function drawBombs(){
  for(const b of bombs){
   ctx.save();ctx.translate(b.x,b.y);ctx.rotate(Math.atan2(b.vy,b.vx)-Math.PI/2);
   ctx.fillStyle='#2b3530';ctx.fillRect(-6,-13,12,2.2);ctx.fillRect(-1,-14,2,7);
   ctx.fillStyle=lin(-5,0,5,0,[[0,'#2b3530'],[.65,'#5c6a60'],[1,'#36423c']]);ctx.beginPath();ctx.ellipse(0,1,4.6,10.5,0,0,7);ctx.fill();
   line(-4.4,-2,4.4,-2,'#c0bd8c',1.6);ellipse(0,11,1.5,1.5,'#c9a24e');ctx.restore();
  }
 }
 // Vignette and film grain; Archive film mode adds sepia, flicker and scratches.
 function filmOverlay(){
  if(!vignette)vignette=rad(W/2,H/2,H*.4,H*1.05,[[0,'rgba(10,14,14,0)'],[1,'rgba(10,14,14,.4)']]);
  ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
  if(grain===undefined){grain=surface(160,160);if(grain){const img=grain.x.createImageData(160,160);for(let i=0;i<img.data.length;i+=4){const v=Math.random()*255;img.data[i]=img.data[i+1]=img.data[i+2]=v;img.data[i+3]=Math.random()*42}grain.x.putImageData(img,0,0);grainPattern=ctx.createPattern(grain.c,'repeat')}}
  if(grainPattern){ctx.save();ctx.globalAlpha=film?.5:.16;ctx.translate(Math.floor(rand(0,160)),Math.floor(rand(0,160)));ctx.fillStyle=grainPattern;ctx.fillRect(-160,-160,W+160,H+160);ctx.restore()}
  if(film){
   ctx.fillStyle=`rgba(255,244,214,${rand(0,.05).toFixed(3)})`;ctx.fillRect(0,0,W,H);
   if(Math.random()<.35){const x=rand(0,W);line(x,0,x+rand(-6,6),H,'rgba(30,24,18,.28)',rand(.6,1.4))}
   if(Math.random()<.08){const x=rand(0,W),y=rand(0,H);ellipse(x,y,rand(1,3),rand(1,3),'rgba(25,20,15,.5)')}
  }
 }
 function draw(){const sunset=victory?clamp(victory.age/2.4,0,1):0,horizon=mixColor('#b2c6bd','#cc897a',sunset);const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,mixColor('#5e91aa','#5c4d73',sunset));sky.addColorStop(.65,horizon);sky.addColorStop(1,mixColor('#e5d5ae','#f2c08b',sunset));ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 const sunX=(1010-camera*.03)*(1-sunset)+1050*sunset,sunY=115+sunset*65,sunR=46+sunset*12;
 glow(true);ctx.fillStyle=rad(sunX,sunY,sunR*.8,sunR*6,[[0,'rgba(255,226,170,.15)'],[1,'rgba(255,226,170,0)']]);ctx.beginPath();ctx.arc(sunX,sunY,sunR*6,0,7);ctx.fill();glow(false);
 ellipse(sunX,sunY,sunR,sunR,'#f8d89c');ellipse(sunX,sunY,sunR*.8,sunR*.8,'#fbe6b8');
 drawClouds(sunset);drawHills(horizon);
 ctx.save();if(shake>.1)ctx.translate(rand(-shake,shake),rand(-shake,shake));ctx.translate(-camera,0);
 drawGround();drawMountains();drawFronts();drawCraters();
 for(const field of airfields)drawAirfield(field);
 const showPlayer=respawn<=0&&(player.health>0||player.shotDown);
 for(const e of enemies)drawShadow(e);if(showPlayer)drawShadow(player);
 drawScenery();
 for(const w of wrecks)if(Math.abs(w.x-camera-W/2)<W)drawWreck(w);
 for(const t of structures())if(Math.abs(t.x-camera-W/2)<W)building(t);
 drawCows();drawDebris();drawBombs();drawBullets();drawBirds();
 for(const e of enemies)plane(e);if(showPlayer){ctx.globalAlpha=player.invulnerable>0&&Math.floor(time*10)%2?.55:1;plane(player);ctx.globalAlpha=1}
 for(const blast of blasts){
  const grow=1-Math.exp(-blast.age*14),fade=1-blast.age/blast.duration,r=110*grow,y=blast.y-35-blast.age*55;
  ctx.save();ctx.globalAlpha=fade*.75;
  for(let i=0;i<5;i++){const angle=i*Math.PI*2/5;ellipse(blast.x+Math.cos(angle)*r*.32,y+Math.sin(angle)*r*.26,r*.72,r*.66,'#d86b34')}
  glow(true);ellipse(blast.x,y,r*.73,r*.7,'#f4ad4c');ellipse(blast.x,y+10,r*.45,r*.44,'#ffe4a0');glow(false);
  if(blast.age<.45){ctx.globalAlpha=(1-blast.age/.45)*.65;ctx.strokeStyle='#ffe5ae';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(blast.x,blast.y+20,blast.age*430,blast.age*155,0,0,Math.PI*2);ctx.stroke()}
  ctx.restore();
 }
 drawParticles();ctx.restore();
 filmOverlay();
 map();if(state==='playing'&&respawn<=0){
 if(player.y<-25){const markerX=clamp(player.x-camera,40,W-40);ctx.fillStyle='#f3d7a0';ctx.beginPath();ctx.moveTo(markerX,109);ctx.lineTo(markerX-6,119);ctx.lineTo(markerX+6,119);ctx.fill();ctx.font='9px sans-serif';ctx.textAlign='center';ctx.fillText(player.highFlight?.stalled?'STALLED':'ABOVE VIEW',markerX,132);ctx.textAlign='left'}
 const homeDirection=Math.abs(player.x-HOME.x)>450;if(homeDirection){ctx.fillStyle='#f0dfaf';ctx.font='11px sans-serif';ctx.fillText(`${player.x>HOME.x?'←':'→'} HOME  ${Math.round(Math.abs(player.x-HOME.x)/10)} m`,26,548)}if(player.speed<70&&!player.ground&&!player.shotDown){ctx.fillStyle='#f0c596';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText('LOW AIRSPEED · LOWER YOUR NOSE',600,145);ctx.textAlign='left'}}
 }
 function pause(){if(state!=='playing'&&state!=='paused')return;state=state==='playing'?'paused':'playing';held.clear();$('pause').textContent=state==='paused'?'Resume':'Pause';if(state==='paused')tell('Flight paused. Press Esc or Resume to continue.',1e6);else tell('Back in the air.',2);engineSound()}
 const keys=new Set(['ArrowUp','ArrowDown','Space','KeyW','KeyS','KeyX','KeyZ','KeyR','Period','Comma','Slash','KeyB','KeyH','KeyM']);
 window.addEventListener('keydown',e=>{if(['SELECT','INPUT','TEXTAREA','SUMMARY','BUTTON'].includes(e.target.tagName))return;if(e.ctrlKey&&e.code==='KeyR'&&!e.repeat){e.preventDefault();start();return}if(e.code==='KeyH'&&!e.repeat){e.preventDefault();toggleHome();return}if(e.code==='KeyM'&&!e.repeat){e.preventDefault();$('sound').onclick();return}if(e.code==='KeyF'&&!e.repeat&&!e.ctrlKey&&!e.metaKey){e.preventDefault();toggleFilm();return}if(e.code==='Escape'&&!e.repeat){pause();return}if(keys.has(e.code)){e.preventDefault();if(state!=='playing')return;held.add(e.code);if((e.code==='KeyR'||e.code==='Period')&&!e.repeat)reverse()}});window.addEventListener('keyup',e=>held.delete(e.code));window.addEventListener('blur',()=>{held.clear();if(state==='playing')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause()});
 function toggleFilm(on=!film){film=on;canvas.classList?.toggle('archive-film',film);$('film').setAttribute('aria-pressed',String(film));try{localStorage.setItem('sopwith-film',film?'1':'0')}catch{}}
 try{toggleFilm(localStorage.getItem('sopwith-film')==='1')}catch{toggleFilm(false)}
 $('film').onclick=()=>{toggleFilm();canvas.focus()};
 $('start').onclick=start;$('home').onclick=toggleHome;$('pause').onclick=pause;$('sound').onclick=()=>{muted=!muted;$('sound').textContent=muted?'Sound off':'Sound on';$('sound').setAttribute('aria-pressed',String(!muted));if(!muted)sound('ready');engineSound()};
 document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(state!=='playing')return;held.add(b.dataset.key);if(b.dataset.key==='KeyR')reverse()};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>held.delete(b.dataset.key)});
 function frame(now){const dt=Math.min(.033,(now-last)/1000||.016);last=now;update(dt);draw();requestAnimationFrame(frame)}$('pause').disabled=true;reset();draw();requestAnimationFrame(frame);
 // Small read-only surface for deterministic flight and mission checks.
 window.Sopwith={get snapshot(){return {state,player,enemies,targets,homeStructures,foundations,airfields,bullets,bombs,craters,blasts,birds,flocks,cows,score,lives,respawn,victory,worldWidth:WORLD}},start,pause,groundHeight:terrain,originalGroundHeight:originalTerrain};
})();
