'use strict';
// `c` is reassigned only while drawFrogShadow renders a silhouette offscreen.
const canvas=document.querySelector('canvas');let c=canvas.getContext('2d');const $=id=>document.getElementById(id),keys=new Set();let difficulty='normal';const CPU_LEVELS={easy:{reaction:[.2,.38],rest:[.7,1.2],accuracy:.75,think:[1.1,1.7],aim:25,jumpMiss:.22},normal:{reaction:[.09,.18],rest:[.35,.65],accuracy:.9,think:[.7,1.1],aim:14,jumpMiss:.13},hard:{reaction:[.025,.07],rest:[.12,.28],accuracy:.98,think:[.4,.7],aim:6,jumpMiss:.07}};let tug=null,claims=new Map(),dragonIn=0,mothIn=0,mosquitoIn=0,nextFlyIn=1;let weather={wait:25,left:0,intensity:0,time:0};let finale=null;let state='ready',remaining=90,t=0,flies=[],particles=[],frogs=[],duo=false,sound=true,audio,best=0;
$('pause').disabled=true;
try{best=+localStorage.getItem('pond-best')||0}catch{}$('best').textContent='BEST '+best;
const rand=(a,b)=>a+Math.random()*(b-a),pads=[{x:220,y:450,r:140},{x:600,y:474,r:90},{x:980,y:450,r:140}];
pads.forEach((p,i)=>Object.assign(p,{anchorX:p.x,anchorY:p.y,swayPhase:i*2.1,swayTime:0,swayTilt:0}));
function ellipse(x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
function line(x,y,X,Y,color,width=2){c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function frog(x,color){return{x,y:410,vy:0,vx:0,dir:x<600?1:-1,color,score:0,cool:0,tongue:0,target:null,hooked:null,reject:null,ground:true,airTime:0,landing:0,walkPhase:0,walkBlend:0,hopT:-1,waterTouched:false,kick:0,drive:0,stun:0,pad:null,brace:false,tugging:false,drowsy:0,wake:0,flinch:0,safety:0,predatorEscape:null,eliminated:false,eatenScale:1,recovery:null,ai:0}}
function spawn(){const fromLeft=Math.random()<.5,gold=Math.random()<.08;flies.push({x:fromLeft?rand(-55,-15):rand(1215,1255),entering:true,y:rand(255,390),vx:(gold?rand(155,195):rand(80,125))*(fromLeft?1:-1),vy:0,targetY:rand(265,385),turnIn:rand(.5,2.5),highTime:0,phase:rand(0,9),gold})}
function updateMothFollow(a,dt){
 const lights=flies.filter(b=>b.gold&&!claims.has(b)&&b.x>=0&&b.x<=1200);
 const light=lights.includes(a.following)?a.following:lights.sort((b,c)=>Math.hypot(b.x-a.x,b.y-a.y)-Math.hypot(c.x-a.x,c.y-a.y))[0];
 if(!light||a.life<=0){if(a.following){a.following=null;a.vx=(Math.sign(a.vx)||1)*rand(28,40);a.targetY=rand(310,380)}return false}
 a.following=light;a.life-=dt;
 const direction=Math.sign(light.vx)||1,gx=light.x-direction*28,gy=light.y+Math.sin(t*3+a.phase)*8;
 const dx=gx-a.x,dy=gy-a.y,d=Math.hypot(dx,dy),speed=Math.min(140,Math.abs(light.vx)*.8,d*3);
 a.vx+=(dx/Math.max(1,d)*speed-a.vx)*Math.min(1,dt*4);a.vy+=(dy/Math.max(1,d)*speed-a.vy)*Math.min(1,dt*4);
 const magnitude=Math.hypot(a.vx,a.vy),limit=Math.min(140,Math.abs(light.vx)*.8);if(magnitude>limit){a.vx*=limit/magnitude;a.vy*=limit/magnitude}
 a.x+=a.vx*dt;a.y=Math.max(250,Math.min(400,a.y+a.vy*dt));if(a.x>=0&&a.x<=1200)a.entering=false;
 return true;
}
function updateFlies(dt){
 for(const a of [...flies]){
  if(!flies.includes(a))continue;
  if(a===tug?.fly||claims.has(a))continue;
  a.escape=Math.max(0,(a.escape||0)-dt);
  if(a.mosquito){updateMosquito(a,dt);continue;}
  if(a.dragon&&updateDragonHunt(a,dt))continue;
  if(a.moth&&!a.expelled&&updateMothFollow(a,dt))continue;
  if(a.dragon||a.moth){a.life-=dt;if(a.life<=0)a.vx+=((a.vx<0?-1:1)*(a.dragon?260:145)-a.vx)*Math.min(1,dt*2)}
  const regular=!a.gold&&!a.dragon&&!a.moth;
  a.turnIn-=dt;a.highTime=a.y<325?a.highTime+dt:0;if(a.swooping&&a.y>=340)a.swooping=false;
  if(!a.swooping&&(a.turnIn<=0||a.highTime>4)){
   // Surviving high flies regularly swoop back into catching range.
   a.swooping=a.highTime>4;a.targetY=a.swooping?rand(355,390):a.dragon?rand(310,365):rand(255,390);a.turnIn=a.dragon?rand(1.8,3.2):a.gold?rand(.45,.9):regular?rand(.8,1.6):rand(1.6,3.4);
   if((regular||a.gold)&&!a.swooping&&Math.abs(a.targetY-a.y)<45)a.targetY=a.y<325?rand(355,395):rand(255,295);
  }
  const speed=a.moth?32:a.dragon?35:a.gold?145:regular?110:65,desired=Math.max(-speed,Math.min(speed,(a.targetY-a.y)*(a.dragon?1.2:a.gold?3.5:regular?2.6:1.8)))+Math.sin(t*(a.moth?1.3:a.dragon?2:a.gold?7:regular?4.5:3)+a.phase)*(a.moth?20:a.dragon?4:a.gold?32:regular?24:12);
  a.vy+=(desired-a.vy)*Math.min(1,dt*3);a.y=Math.max(250,Math.min(400,a.y+a.vy*dt));
  a.x+=a.vx*dt;
  if(a.entering){if(a.x>=0&&a.x<=1200)a.entering=false}
  else if(a.x<-30||a.x>1230){flies.splice(flies.indexOf(a),1);if(!a.dragon&&!a.moth&&!a.mosquito)nextFlyIn=Math.max(nextFlyIn,rand(.5,1.6))}
 }
}
const MOTH_STUN=5;
const WATER_RECOVERY={sink:.18,surface:1.85,hop:2.2,end:3};
const padImpacts=[];
function padTop(p,x){return p.y+(p.dip||0)+Math.sin((p.tilt||0)+(p.swayTilt||0))*(x-p.x)-36}
function blockLowPadEntry(f,previousX,previousY){
 // A frog below the landing surface hits the rim instead of passing through it.
 for(const p of pads){const left=p.x-p.r+2,right=p.x+p.r-2;
  if(previousX<=left&&f.x>left&&previousY>padTop(p,left)+5){f.x=p.x-p.r-20;f.kick=0;f.drive=0;f.vx=0}
  if(previousX>=right&&f.x<right&&previousY>padTop(p,right)+5){f.x=p.x+p.r+20;f.kick=0;f.drive=0;f.vx=0}
 }
}
function updatePads(dt){
 for(const p of pads){
  const previousX=p.x;p.swayTime+=dt;const phase=p.swayPhase,time=p.swayTime;
  p.x=p.anchorX+16*(Math.sin(time*.45+phase)-Math.sin(phase));
  p.y=p.anchorY+1.5*(Math.cos(time*.6+phase)-Math.cos(phase));
  p.swayTilt=.009*(Math.sin(time*.55+phase)-Math.sin(phase));
  p.sinkSpeed+=(-55*p.dip-7*p.sinkSpeed)*dt;p.dip+=p.sinkSpeed*dt;p.tiltSpeed+=(-65*p.tilt-6*p.tiltSpeed)*dt;p.tilt+=p.tiltSpeed*dt;
  p.dip=Math.max(-12,Math.min(20,p.dip));p.tilt=Math.max(-.16,Math.min(.16,p.tilt));
  for(const f of frogs)if(f.ground&&f.pad===p&&!f.predatorEscape){f.x+=p.x-previousX;f.y=padTop(p,f.x)}
 }
}
function landOnPad(f,p,speed){
 const offset=Math.max(-1,Math.min(1,(f.x-p.x)/p.r)),strength=Math.min(1.4,speed/470);
 p.sinkSpeed+=strength*65;p.tiltSpeed+=offset*strength*1.8;
 padImpacts.push({frog:f,pad:p,x:f.x,strength,offset});
}
function applyPadImpacts(){
 for(const hit of padImpacts)for(const other of frogs){
  if(other===hit.frog||!other.ground||other.pad!==hit.pad||other.recovery||other.brace)continue;
  // The center is a stable pivot; leverage increases toward the rim.
  const position=Math.abs(other.x-hit.pad.x)/hit.pad.r;
  if(position<=.35)continue;
  const u=Math.min(1,(position-.35)/.5),leverage=u*u*(3-2*u);
  if(leverage<.12)continue;
  const direction=Math.sign(other.x-hit.x)||-Math.sign(hit.offset)||1,edge=(1+Math.abs(hit.offset)*.65)*leverage;
  other.vy=-(190+hit.strength*105)*edge;other.kick=direction*(170+hit.strength*140)*edge;other.stun=.3;other.ground=false;other.pad=null;other.airTime=0;other.landing=0;
  burst(other.x,other.y+20,'#c6ec76');pondAudio.play('hop',other.x);
 }
 padImpacts.length=0;
}
let rainDrops=[];
function reset(){resetPredators();rainDrops=Array.from({length:100},(_,i)=>({x:(i+Math.random())*12,y:rand(-20,586),speed:rand(330,650),length:rand(4,11),width:rand(.5,1),opacity:rand(.12,.4)}));tug=null;claims.clear();dragonIn=rand(30,40);mothIn=rand(14,21);mosquitoIn=rand(10,16);weather={wait:rand(23,30),left:0,intensity:0,time:0};$('weather-note').hidden=true;padImpacts.length=0;pads.forEach(p=>Object.assign(p,{x:p.anchorX,y:p.anchorY,swayTime:0,swayTilt:0,dip:0,sinkSpeed:0,tilt:0,tiltSpeed:0}));frogs=[frog(220,'#a9d963'),frog(980,'#aa8055')];flies=[];particles=[];nextFlyIn=rand(.7,1.5);for(let i=0;i<2;i++)spawn();remaining=90;updateHud()}
function renderFlyScore(id,score){
 const holder=$(id);if(holder.dataset.score===String(score))return;holder.dataset.score=String(score);
 holder.classList.add('fly-score');holder.setAttribute('role','img');holder.setAttribute('aria-label',score+' points');holder.title=score+' points';holder.replaceChildren();
 if(score===0){const empty=document.createElement('span');empty.className='no-flies';empty.textContent='No catches yet';holder.append(empty);return}
 for(let i=0;i<score;i++){const icon=document.createElement('span');icon.className='score-fly';icon.setAttribute('aria-hidden','true');holder.append(icon)}
}
function updateHud(){frogs.forEach((f,i)=>renderFlyScore('s'+i,f.score));const seconds=Math.max(0,Math.ceil(remaining));$('time').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}
function burst(x,y,color,text){for(let i=0;i<12;i++)particles.push({x,y,vx:rand(-100,100),vy:rand(-130,30),life:1,color});if(text)particles.push({x,y,vx:0,vy:-40,life:1.2,color,text})}
// A fixed forward/upward strike: no auto-aiming behind or above the frog.
const TONGUE_LENGTH=110,TONGUE_ANGLE=Math.PI/7,TONGUE_DURATION=.22;
const HOP_TIME=.42;
function frogPose(f){
 const airborne=!f.ground&&(!f.recovery||!!f.recovery.climb),launch=airborne?Math.max(0,1-f.airTime/.18):0,fall=airborne?Math.max(0,Math.min(1,f.vy/420)):0,land=f.landing>0?Math.sin(f.landing/.2*Math.PI):0;
 const walk=airborne?0:f.walkBlend,stride=Math.sin(f.walkPhase);
 // Frogs cover ground in bounding hops of HOP_TIME each: push off (u 0-.25), an arc that
 // spans most of the cycle so the forward travel happens in the air, then a brief front-feet touchdown
 // (u .8-1) with a small squash before the next push.
 const hw=f.ground&&f.hopT>=0?1:0,u=hw?Math.min(1,f.hopT/HOP_TIME):0,hop=hw*(u<.8?Math.sin(Math.PI*u/.8):0),touch=hw*(u>=.8?Math.sin(Math.PI*(u-.8)/.2):0);
 const hopPush=hw*.8*(u<.12?u/.12:u<.32?1:u<.6?1-(u-.32)/.28:0),hopReach=hw*(u>.25&&u<.85?Math.sin(Math.PI*(u-.25)/.6):0)*.85;
 const bob=(f.ground?Math.sin(t*3)*1.5*(1-hw)-hop*13:0)+(f.drowsy>0?Math.sin(t*2.5)*2:0);
 return {airborne,launch,fall,land,walk,stride,hop,touch,hopPush,hopReach,bob,sx:1-.12*launch+.2*land+touch*.1+(f.brace?.16:0),sy:1+.2*launch-.23*land-touch*.12+(f.brace?-.24:0),rotation:(f.reject?Math.sin(f.reject.age*40)*.09:0)+(f.flinch>0?Math.sin(f.flinch*70)*.16:0)+(airborne?f.dir*(-.12*launch+.12*fall):((f.pad?.tilt||0)+(f.pad?.swayTilt||0))-f.dir*hw*(u<.8?.14*Math.sin(2*Math.PI*u/.8):0))+(f.drowsy>MOTH_STUN-.22?Math.sin((MOTH_STUN-f.drowsy)*35)*.12:f.drowsy>0?Math.sin(t*2.5)*.07:f.wake>0?Math.sin(f.wake*55)*.12:0)};
}
// Map a point on the drawn frog through its eased body motion (pitch, stretch, breath, lunge).
function frogMotionPoint(f,x,y){const m=f.anim;if(!m)return [x,y];const px=m.airborne?0:-14,py=m.airborne?5:22,breath=Math.sin(t*1.7+(f.color==='#aa8055'?1.7:0)),X=(x-px)*(1+m.stretch+breath*.008),Y=(y-py)*(1-m.stretch*.6+breath*.018),cs=Math.cos(m.pitch),sn=Math.sin(m.pitch);return [X*cs-Y*sn+px+m.lunge*5,X*sn+Y*cs+py-m.lunge*1.5]}
function mouthPosition(f){const p=frogPose(f),[lx,ly]=frogMotionPoint(f,20,1),x=f.dir*lx*p.sx,y=(ly-26)*p.sy;return {x:f.x+x*Math.cos(p.rotation)-y*Math.sin(p.rotation),y:f.y+p.bob+26+x*Math.sin(p.rotation)+y*Math.cos(p.rotation)}}
function tongueRay(f){return {...mouthPosition(f),dx:f.dir*Math.cos(TONGUE_ANGLE),dy:-Math.sin(TONGUE_ANGLE)}}
function tongueHit(f,a){if(a.mosquito)return false;const r=tongueRay(f),x=a.x-r.x,y=a.y-r.y,along=x*r.dx+y*r.dy;return along>=0&&along<=TONGUE_LENGTH&&Math.abs(x*r.dy-y*r.dx)<=(a.dragon?7:a.gold?9:12)}
function awardCatch(f,a){
 if(!flies.includes(a))return;flies.splice(flies.indexOf(a),1);
 if(a.moth){
  f.reject={age:0,bug:a};f.stun=Math.max(f.stun,.35);f.brace=false;f.tongue=0;f.target=null;f.vx=0;f.drive=0;
  a.catchScale=1;burst(f.x,f.y-35,'#c8a4e9','BLECH!');updateHud();return;
 }
 const points=a.dragon?10:a.mosquito?3:a.gold?3:1;f.score+=points;
 burst(a.x,a.y,a.dragon?'#84edff':a.mosquito?'#f3b977':a.gold?'#ffe18e':'#efffa8','+'+points);pondAudio.play(points>1?'gold':'catch',f.x);if(!a.dragon&&!a.mosquito)nextFlyIn=Math.max(nextFlyIn,rand(.9,2.5));updateHud();
}
function updateMothRejection(f,dt){
 if(!f.reject)return;f.reject.age+=dt;if(f.reject.age<.32)return;
 const a=f.reject.bug,mouth=mouthPosition(f);Object.assign(a,{x:mouth.x+f.dir*22,y:mouth.y-3,vx:f.dir*160,vy:-50,life:4,escape:2,expelled:true,following:null,entering:false,catchScale:1});flies.push(a);
 f.reject=null;f.drowsy=MOTH_STUN;f.wake=0;
 burst(mouth.x,mouth.y,'#c8a4e9','PTOO!');for(let i=0;i<10;i++)particles.push({x:mouth.x,y:mouth.y,vx:f.dir*rand(40,110),vy:rand(-45,15),life:rand(.4,.85),color:'#c8a4e9',dust:true});pondAudio.play('sneeze',f.x);
}
function catchFly(f){
 if(f.cool>0||f.brace||f.tugging||f.hooked||f.reject||f.predatorEscape||f.flinch>0||f.drowsy>0)return;f.cool=.38;f.tongue=TONGUE_DURATION;const r=tongueRay(f);f.target={dx:r.dx,dy:r.dy,dir:f.dir};pondAudio.play('tongue',f.x);
 const nearest=flies.filter(a=>!a.escape&&a!==tug?.fly&&(!claims.has(a)||claims.get(a).age<=.12)&&tongueHit(f,a)).sort((a,b)=>Math.hypot(a.x-r.x,a.y-r.y)-Math.hypot(b.x-r.x,b.y-r.y))[0];
 if(!nearest)return;
 const claim=claims.get(nearest);
 if(claim&&claim.frog!==f&&!tug){
  claims.delete(nearest);tug={fly:nearest,frogs:[claim.frog,f],age:0};
  for(const rival of tug.frogs){rival.hooked=null;rival.tugging=true;rival.brace=false;rival.vx=0}
  burst(nearest.x,nearest.y,'#ffc4bb','TUG!');
 }else if(!claim){f.hooked=nearest;claims.set(nearest,{frog:f,age:0,fromX:nearest.x,fromY:nearest.y});}
}
function updateWeather(dt){
 weather.time+=dt;
 if(weather.left>0)weather.left=Math.max(0,weather.left-dt);
 else{weather.wait-=dt;if(weather.wait<=0){weather.left=rand(9,12);weather.wait=rand(25,34);$('weather-note').hidden=false;}}
 weather.intensity+=(Number(weather.left>0)-weather.intensity)*Math.min(1,dt*2);
 if(weather.left<=0&&weather.intensity<.03)$('weather-note').hidden=true;
}
function biteFrog(mosquito,host){
 host.flinch=1;host.stun=Math.max(host.stun,1);host.tongue=0;host.target=null;host.brace=false;
 if(host.hooked){const bug=host.hooked;claims.delete(bug);bug.escape=.5;bug.catchScale=1;host.hooked=null}
 burst(host.x+host.dir*16,host.y-8,'#f2c4a0','OUCH!');pondAudio.play('bite',host.x);
 mosquito.biting=null;mosquito.biteIn=rand(4,7);mosquito.y-=22;dragonIn=Math.min(dragonIn,rand(1,2));
}
function updateDragonHunt(a,dt){
 if(a.meal){a.meal.age+=dt;a.vx*=Math.exp(-dt*10);a.vy*=Math.exp(-dt*10);a.x+=a.vx*dt;a.y+=a.vy*dt;
  if(a.meal.age>=.7){a.meal=null;a.vx=(Math.sign(a.vx)||1)*260;burst(a.x,a.y,'#a4f2df','GULP!')}return true;
 }
 const prey=flies.filter(b=>b.mosquito&&!b.entering&&b.x>=0&&b.x<=1200&&!claims.has(b)&&b!==tug?.fly).sort((b,c)=>Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(a.x-c.x,a.y-c.y))[0];
 if(!prey){if(a.hunting){a.hunting=false;a.vx=(Math.sign(a.vx)||1)*260;a.targetY=rand(285,365)}return false}
 a.hunting=true;a.life-=dt;
 if(a.life<=0){a.hunting=false;return false}
 a.facing=Math.sign(prey.x-a.x)||a.facing||Math.sign(a.vx)||1;
 const dx=prey.x-(a.x+a.facing*17),dy=prey.y-(a.y+3),d=Math.hypot(dx,dy),speed=300;
 a.vx+=(dx/Math.max(1,d)*speed-a.vx)*Math.min(1,dt*8);a.vy+=(dy/Math.max(1,d)*speed-a.vy)*Math.min(1,dt*8);
 a.x+=a.vx*dt;a.y+=a.vy*dt;if(a.x>=0&&a.x<=1200)a.entering=false;
 if(Math.hypot(a.x+a.facing*17-prey.x,a.y+3-prey.y)<20){
  flies.splice(flies.indexOf(prey),1);a.life+=1.5;a.hunting=false;a.meal={age:0,fromX:prey.x,fromY:prey.y};burst(a.x,a.y-12,'#a4f2df','CHOMP!');pondAudio.play('catch',a.x);
 }
 return true;
}
function updateMosquito(a,dt){
 a.life-=dt;const host=frogs[a.host];a.biteIn??=rand(1.2,2);
 if(a.life<=0||host.recovery||host.predatorEscape||host.eliminated){a.departing=true;a.biting=null}
 if(a.departing){a.x+=(a.exitDir||=a.x<600?-1:1)*170*dt;a.y-=dt*12;}
 else if(a.biting){
  a.biting.age+=dt;const u=Math.min(1,a.biting.age/.4),gx=host.x+host.dir*20,gy=host.y-2;
  a.x=a.biting.x+(gx-a.biting.x)*u;a.y=a.biting.y+(gy-a.biting.y)*u;
  if(a.biting.age>=.95)biteFrog(a,host);
 }else{
  a.biteIn-=dt;
  a.orbitClock+=dt;const gx=host.x+Math.sin(a.orbitClock*4)*65,gy=host.y-40+Math.cos(a.orbitClock*4)*18;
  const dx=gx-a.x,dy=gy-a.y,distance=Math.hypot(dx,dy),speed=Math.min(175,distance*5);
  if(distance>.01){a.x+=dx/distance*speed*dt;a.y+=dy/distance*speed*dt}
  a.entering=a.x<0||a.x>1200;
  if(!a.entering&&a.biteIn<=0&&!host.tugging&&Math.hypot(a.x-host.x,a.y-host.y)<95)a.biting={age:0,x:a.x,y:a.y};
 }
 if((a.departing&& (a.x<-35||a.x>1235))){flies.splice(flies.indexOf(a),1);return}
 if(!a.entering&&!a.departing){a.buzzIn-=dt;if(a.buzzIn<=0){pondAudio.play('buzz',a.x);a.buzzIn=.17}}
}
function updateInteractions(dt){
 nextFlyIn-=dt;
 if(nextFlyIn<=0){
  if(flies.filter(a=>!a.dragon&&!a.moth&&!a.mosquito).length<5)spawn();
  nextFlyIn=rand(1,2.8);
 }
 for(const [fly,claim] of claims){
  const f=claim.frog;
  if(f.recovery||f.predatorEscape||f.eliminated){claims.delete(fly);f.hooked=null;fly.catchScale=1;fly.escape=.4;continue}
  claim.age+=dt;f.tongue=TONGUE_DURATION*.5;f.cool=.4;
  if(claim.age>.12){
   const u=Math.min(1,(claim.age-.12)/.26),ease=u*u*(3-2*u),mouth=mouthPosition(f);
   fly.x=claim.fromX+(mouth.x-claim.fromX)*ease;fly.y=claim.fromY+(mouth.y-claim.fromY)*ease;
   fly.catchScale=fly.moth?1:1-Math.max(0,(u-.65)/.35)*.85;
   if(u===1){claims.delete(fly);f.hooked=null;f.tongue=0;f.cool=.12;awardCatch(f,fly)}
  }
 }
 if(tug){tug.age+=dt;for(const f of tug.frogs){f.tongue=TONGUE_DURATION*.5;f.cool=.4}
  if(tug.age>=.75||tug.frogs.some(f=>f.recovery||f.predatorEscape||Math.hypot(mouthPosition(f).x-tug.fly.x,mouthPosition(f).y-tug.fly.y)>TONGUE_LENGTH+5)){
   const a=tug.fly;for(const f of tug.frogs){f.tugging=false;f.tongue=0;f.cool=.5}
   a.escape=1.2;a.targetY=255;a.vy=-100;a.vx=(Math.random()<.5?-1:1)*(a.dragon?260:100);
   burst(a.x,a.y,'#f5e8a1','ESCAPED!');tug=null;
  }
 }
 dragonIn-=dt;
 if(dragonIn<=0){dragonIn=rand(38,48);if(!flies.some(a=>a.dragon)){
  spawn();const a=flies[flies.length-1];{const mosquito=flies.find(b=>b.mosquito&&b.x>=0&&b.x<=1200),fromLeft=mosquito?mosquito.x<600:Math.random()<.5;Object.assign(a,{dragon:true,gold:false,x:fromLeft?-25:1225,entering:true,y:330,targetY:rand(285,365),life:13});a.vx=a.x<600?260:-260;burst(a.x,a.y,'#84edff','DRAGONFLY · +10')}
 }}
 mothIn-=dt;
 if(mothIn<=0){mothIn=rand(24,34);if(!flies.some(a=>a.moth)){
  spawn();const a=flies[flies.length-1];
  {const fromLeft=Math.random()<.5;Object.assign(a,{moth:true,gold:false,dragon:false,x:fromLeft?-30:1230,entering:true,y:rand(315,375),vx:(fromLeft?1:-1)*rand(28,40),vy:0,targetY:rand(310,380),life:14});}
 }}

 mosquitoIn-=dt;
 if(mosquitoIn<=0){mosquitoIn=rand(25,35);if(!flies.some(a=>a.mosquito)){
  spawn();const a=flies[flies.length-1];Object.assign(a,{mosquito:true,dragon:false,moth:false,gold:false,host:Math.random()<.5?0:1,life:19,orbitClock:rand(0,6),biteIn:rand(1.2,2),buzzIn:0,y:330});a.x=frogs[a.host].x<600?-25:1225;dragonIn=Math.min(dragonIn,rand(3.5,5.5));
 }}

}
function hop(f){if(f.ground){f.vy=-470;f.ground=false;f.airTime=0;f.landing=0;pondAudio.play('hop',f.x)}}
function cpuControls(f,dt){
 const escape=predatorCpuControls(f);if(escape)return escape;
 const level=CPU_LEVELS[difficulty];
 f.brain??={target:null,think:0,move:0,residence:0,route:null,launch:false,pad:null,travelDir:f.x>600?-1:1,attackWait:null,attackRest:0,aimError:0};const b=f.brain;
 const standing=f.ground?pads.find(p=>Math.abs(f.x-p.x)<p.r-2&&Math.abs(f.y-padTop(p,f.x))<6):null;
 if(standing!==b.pad&&standing){b.pad=standing;b.residence=0}if(!b.route)b.residence+=dt;
 if(b.route&&standing===b.route){b.route=null;b.launch=false;b.move=0;b.residence=0;b.think=0}
 b.think-=dt;
 if(b.think<=0||!flies.includes(b.target)){
  b.target=flies.slice().sort((a,c)=>(Math.abs(a.x-f.x)+Math.abs(a.y-f.y)*.4+(a.moth?100:0)-(a.dragon?180:a.gold?45:0))-(Math.abs(c.x-f.x)+Math.abs(c.y-f.y)*.4+(c.moth?100:0)-(c.dragon?180:c.gold?45:0)))[0];b.think=rand(...level.think);b.aimError=rand(-level.aim,level.aim);
 }
 // Commit to adjacent-pad trips instead of reconsidering every frame.
 if(!b.route&&standing&&b.residence>(b.target?.dragon ? .8 : standing===pads[1]?1.2:4.5)){const index=pads.indexOf(standing);let direction=index===0?1:index===2?-1:(b.target?.dragon?Math.sign(b.target.x-standing.x)||b.travelDir:b.travelDir);b.travelDir=direction;b.route=pads[index+direction];b.launch=false;b.jumpHold=Math.random()<level.jumpMiss?rand(.035,.09):1.2;b.launchOffset=rand(-7,7)}
 let jump=false;
 if(b.route){
  const direction=Math.sign(b.route.x-(b.pad||f).x);b.move=direction;
  if(standing&&!b.launch){const edge=standing.x+direction*(standing.r-15+b.launchOffset);jump=direction*(f.x-edge)>=-5;if(jump)b.launch=true}
  else if(b.launch)jump=f.airTime<b.jumpHold;
 }else{
  let desired=b.target?b.target.x-f.dir*65+b.aimError:f.x;if(b.pad)desired=Math.max(b.pad.x-b.pad.r+25,Math.min(b.pad.x+b.pad.r-25,desired));const delta=desired-f.x;
  // Separate start/stop thresholds prevent foot shuffling around the aim point.
  if(b.move===0){if(Math.abs(delta)>35)b.move=Math.sign(delta)}
  else if(b.move*delta<8)b.move=0;
  if(standing){const edge=standing.x+Math.sign(b.move)*(standing.r-12);if(b.move&&b.move*(f.x-edge)>0)b.move=0}
  jump=b.target&&b.target.y<f.y-65;
 }
 const facing=f.tongue>0?f.dir:(b.move||f.dir);let fire=false;
 b.attackRest=Math.max(0,b.attackRest-dt);
 if(b.attackWait!==null){
  b.attackWait-=dt;
  if(b.attackWait<=0){fire=Math.random()<level.accuracy;b.attackWait=null;b.attackRest=rand(...level.rest)}
 }else if(b.attackRest===0&&f.cool<=0&&b.target&&tongueHit({...f,dir:facing},b.target)){
  // React to a sighted fly, then strike after a human-sized delay.
  // The fly may have moved out of the tongue path by then.
  b.attackWait=rand(...level.reaction);
 }
 const rival=frogs[0],brace=difficulty!=='easy'&&standing&&!b.route&&!rival.ground&&rival.vy>120&&Math.abs(rival.x-standing.x)<standing.r&&rival.y<f.y&&f.y-rival.y<95;
 return {left:b.move<0,right:b.move>0,jump,fire,brace};
}
function touchWater(f){if(f.waterTouched)return;f.waterTouched=true;burst(f.x,455,'#a4e0d5');pondAudio.play('splash',f.x)}
function feetTouchWater(f){
 if(f.ground||f.vy<=0||pads.some(p=>Math.abs(f.x-p.x)<p.r-2))return false;
 const p=frogPose(f),extension=p.launch*22+p.fall*14,tuck=(1-p.launch)*(1-p.fall)*10;
 const footY=(23+extension+6-26)*p.sy,footX=(29-tuck+14)*p.sx;
 return f.y+p.bob+26+footY*Math.cos(p.rotation)+Math.abs(footX*Math.sin(p.rotation))>=457;
}
function fallIntoPond(f,index){
 touchWater(f);
 const pad=pads[index?2:0],side=f.x<pad.x?-1:1;
 f.recovery={time:0,fromX:f.x,entryY:f.y,edgeX:pad.x+side*(pad.r+25),padX:pad.x,padY:pad.y-36,restDir:index?-1:1};
 f.ground=false;f.pad=null;f.kick=0;f.drive=0;f.stun=0;f.vx=0;f.vy=0;f.tongue=0;f.target=null;f.walkBlend=0;
}
function recoverFromPond(f,dt,auto=false){
 const r=f.recovery;r.time+=dt;
 if(!r.climb){for(const p of pads){if(Math.abs(f.x-p.x)<p.r+20){const side=Math.sign(f.x-p.x)||Math.sign(r.fromX-p.x)||1;f.x=p.x+side*(p.r+20);r.fromX=f.x;}}}
 const index=frogs.indexOf(f),computer=auto||(index===1&&!duo),near=pads.slice().sort((a,b)=>Math.abs(f.x-a.x)-Math.abs(f.x-b.x))[0];
 if(r.climb){
  r.climb.age+=dt;const u=Math.min(1,r.climb.age/.65),p=r.climb.pad;
  const goal=p.x+(r.climb.offset??0);f.x=r.climb.x+(goal-r.climb.x)*u;f.y=479+(padTop(p,f.x)-479)*u-75*Math.sin(Math.PI*u);f.airTime=u*.65;f.vy=-Math.cos(u*Math.PI)*250;
  if(u===1){f.pad=p;f.y=padTop(p,f.x);landOnPad(f,p,180);f.vy=0;f.ground=true;f.waterTouched=false;f.airTime=0;f.landing=.2;f.recovery=null;f.brain=null}
  return;
 }
 if(r.time<.18){f.y=r.entryY+(489-r.entryY)*(r.time/.18);return}
 if(r.time<.5){f.y=489-10*((r.time-.18)/.32);return}
 const left=computer?f.x>near.x+near.r+20:keys.has(index?'KeyA':'ArrowLeft'),right=computer?f.x<near.x-near.r-20:keys.has(index?'KeyD':'ArrowRight');
 const direction=f.drowsy>0?0:Number(right)-Number(left);f.vx=direction*105;const previousX=f.x;let swimX=Math.max(30,Math.min(1170,f.x+f.vx*dt));
 // Stop the swimmer's body at the rim instead of passing under a pad.
 for(const pad of pads){const left=pad.x-pad.r-20,right=pad.x+pad.r+20;
  if(direction>0&&previousX<=left&&swimX>left)swimX=left;
  if(direction<0&&previousX>=right&&swimX<right)swimX=right;
 }
 f.x=swimX;if(direction)f.dir=direction;f.y=479+Math.sin(t*5)*.7;f.walkPhase+=dt*(direction?9:2);f.airTime=.5;
 const jump=computer||keys.has(index?'KeyW':'ArrowUp');
 // Climb as soon as the swimmer reaches a pad; there is no timed lockout.
 const birdReach=predator?.kind==='heron'?predator.walkX-predator.side*140:null;
 const safeToClimb=auto||!computer||difficulty==='easy'||birdReach===null||predator.givingUp||Math.abs(near.x-birdReach)>(difficulty==='hard'?270:190);
 if(jump&&safeToClimb&&f.drowsy<=0&&Math.abs(f.x-near.x)<=near.r+38){
  const goal=Math.max(near.x-near.r+30,Math.min(near.x+near.r-30,f.x));r.climb={age:0,x:f.x,goal,offset:goal-near.x,pad:near};pondAudio.play('hop',f.x);
 }
}
function finish({loser=null,reason=null}={}){
 // At sunset the animal stays in the scene and leaves without hunting.
 if(!reason&&predator){
  predator.givingUp=true;predator.target=null;
  if(predator.kind==='heron'){
   if(!predator.struck){predator.warning=Infinity;predator.alertAt=null}
  }else if(!predator.struck){
   predator.swimX=gatorPose(predator).x;predator.cruise=true;predator.warning=Infinity;
  }
 }
 $('predator-note').hidden=true;if(!reason)remaining=0;$('weather-note').hidden=true;weather.left=0;for(const [fly,claim] of claims){fly.catchScale=1;claim.frog.hooked=null}claims.clear();if(tug)tug.frogs.forEach(f=>f.tugging=false);tug=null;updateHud();state='finishing';keys.clear();const scores=frogs.map(f=>f.score),winner=loser!==null?1-loser:scores[0]===scores[1]?-1:scores[0]>scores[1]?0:1;
 finale={age:0,scores,winner,loser,reason,catchX:loser!==null?frogs[loser].x:600,revealAt:reason?4.8:4.3,reactionPlayed:false,newBest:scores[0]>best,shown:false};
 best=Math.max(best,scores[0]);try{localStorage.setItem('pond-best',best)}catch{}
 $('skip-finale').hidden=false;flies.forEach(a=>{a.vx=(a.x<600?-1:1)*rand(190,270)});
 $('best').textContent='BEST '+best;$('status').textContent=reason?'●  GAME OVER · '+reason.toUpperCase()+' CATCH':'☾  NIGHTFALL · THE POND GROWS QUIET';$('pause').disabled=true;
 frogs.forEach(f=>{f.tongue=0;f.target=null;f.brace=false;f.drowsy=0;f.wake=0;f.flinch=0;f.reject=null});
}
function showResults(){
 state='ended';finale.shown=true;finale.resultsAt=finale.age;$('skip-finale').hidden=true;$('panel-label').textContent=finale.reason?'GAME OVER · '+finale.reason.toUpperCase()+' CATCH':'☾  A GOOD EVENING AT THE POND';
 $('heading').textContent=finale.reason?(finale.winner===0?'You survived!':duo?'Player 2 survived!':'CPU survived!'):finale.winner<0?'A pond-perfect tie.':finale.winner===0?'You win!':duo?'Player 2 wins!':'CPU wins!';
 $('message').textContent=finale.reason?(finale.loser===0?'You were':(duo?'Player 2 was':'The CPU was'))+' caught by the '+finale.reason+'. Survival wins this round, regardless of score.':finale.winner<0?'Two happy frogs. A rivalry worth repeating.':'The last fly is caught. Time to enjoy the quiet.';
 $('results').hidden=false;$('record').hidden=!finale.newBest;renderFlyScore('final0',0);renderFlyScore('final1',0);
 $('start').textContent='One more evening →';$('start').disabled=true;
 $('overlay').classList.add('finale');$('overlay').style.display='flex';
}
function updateFinale(dt){
 finale.age+=dt;
 if(finale.age>=1.7&&!finale.reactionPlayed){finale.reactionPlayed=true;for(let i=0;i<frogs.length;i++)if(!frogs[i].eliminated&&(finale.winner<0||i===finale.winner))pondAudio.play('celebrate',frogs[i].x)}
 if(predator){
  predator.age+=dt;
  if(predator.kind==='heron')advanceHeron(predator,dt,false);
  else if(!finale.reason){
   if(!predator.cruise&&predator.age>predator.warning+1.8){predator.swimX=gatorPose(predator).x;predator.cruise=true;predator.warning=Infinity}
   if(predator.cruise)predator.swimX-=predator.side*75*dt;
  }
  const x=predator.kind==='heron'?heronStalkPose(predator).x:gatorPose(predator).x;
  const margin=predator.kind==='gator'?650:230;
  if(x<-margin||x>1200+margin)predator=null;
 }
 for(let i=0;i<frogs.length;i++){
  const f=frogs[i];if(f.eliminated)continue;
  if(!finale.reason&&finale.winner>=0&&i!==finale.winner&&finale.age>=1.15){
   if(!f.exitHop){f.exitHop={x:f.x,y:f.y,age:0,direction:f.x<600?-1:1};f.recovery=null;f.ground=false;f.pad=null;pondAudio.play('hop',f.x)}
   const exit=f.exitHop;exit.age+=dt;f.dir=exit.direction;f.x=exit.x+exit.direction*exit.age*430;
   const phase=(exit.age/.55)%1;f.y=exit.y-Math.sin(phase*Math.PI)*95;f.vy=-Math.cos(phase*Math.PI)*420;f.airTime=phase*.55;
   if(f.x<-65||f.x>1265)f.eliminated=true;continue;
  }
  if(f.predatorEscape){updatePredatorEscape(f,dt);continue}f.walkBlend=Math.max(0,f.walkBlend-dt*5);
  if(f.recovery){recoverFromPond(f,dt,true);continue}
  if(!f.ground){const old=f.y;f.vy+=920*dt;f.y+=f.vy*dt;
   for(const p of pads)if(f.vy>=0&&old<=p.y-31&&f.y>=p.y-36&&Math.abs(f.x-p.x)<p.r-2){f.y=p.y-36;f.vy=0;f.ground=true;f.landing=.2}
   if(feetTouchWater(f))touchWater(f);if(!f.ground&&f.y>467)fallIntoPond(f,i);
  }
  f.landing=Math.max(0,f.landing-dt);
  if(finale.age>1.3){const other=frogs[1-i];f.dir=finale.reason&&predator&&finale.age<2.3?Math.sign((predator.kind==='heron'?heronStalkPose(predator).x:gatorPose(predator).x)-f.x)||f.dir:Math.sign(other.x-f.x)||f.dir}
 }
 for(const a of flies){a.x+=a.vx*dt;a.y-=dt*20}
 for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt}particles=particles.filter(p=>p.life>0);
 if(finale.age>=finale.revealAt&&!finale.shown)showResults();
 if(finale.shown){const u=Math.min(1,(finale.age-finale.resultsAt)/.85),ease=1-(1-u)**3;finale.scores.forEach((score,i)=>renderFlyScore('final'+i,Math.round(score*ease)));
  if(finale.age>=finale.resultsAt+1&&$('start').disabled){$('start').disabled=false;$('start').focus({preventScroll:true})}
 }
}
function skipFinale(){
 if(state!=='finishing'||!finale||finale.age<.35)return;
 // Finish the decided catch before showing results; do not alter its outcome.
 for(const f of frogs)if(f.predatorEscape){f.predatorEscape=null;f.eliminated=true}
 finale.age=Math.max(finale.age,finale.revealAt);showResults();
}
function finaleHop(f){
 if(!finale||finale.shown||!f.ground||finale.age<2.15||finale.age>3.4||(finale.winner>=0&&frogs[finale.winner]!==f))return 0;
 const u=(finale.age-2.15)/1.25;return Math.abs(Math.sin(u*Math.PI*2))*22*(1-u*.25);
}
function drawFinale(){
 if(!finale||finale.shown)return;const age=finale.age,end=finale.revealAt;
 c.save();c.globalAlpha=Math.min(1,age/.6)*Math.min(1,(end-age)/.45);c.textAlign='center';c.fillStyle='#e1eac4';c.font='500 32px Outfit, sans-serif';
 const reaction=age>1.65;
 c.fillText(!reaction?(finale.reason?'Caught by the '+finale.reason+'!':'The pond settles into night…'):finale.winner<0?'One pond. Two champions.':finale.reason?'A narrow escape for the survivor.':'One last victory croak.',600,157);
 c.font='12px sans-serif';c.fillStyle='#a8bfb1';c.fillText(finale.reason?'SURVIVAL WINS THIS ROUND':finale.winner<0?'A PERFECT TIE':'THE LAST CATCHES ARE COUNTED',600,185);
 if(age>1.8){
  const champions=finale.winner<0?[0,1]:[finale.winner];
  for(const index of champions){const f=frogs[index];
   if(finale.reason&&age<2.5){c.font='13px sans-serif';c.fillStyle='#dce7c5';c.fillText('…phew!',f.x,f.y-55)}
  }
 }
 if(finale.reason==='gator'&&age>.7&&age<3.5){c.globalAlpha=(1-(age-.7)/2.8)*.5;c.strokeStyle='#b1d3c4';for(let i=0;i<3;i++){c.beginPath();c.ellipse(finale.catchX,515,20+(age-.7)*35+i*16,5+(age-.7)*8+i*3,0,0,Math.PI*2);c.stroke()}}
 c.restore();
}
function update(dt){t+=dt;if(state==='finishing'||state==='ended'){weather.time+=dt;weather.intensity*=Math.exp(-dt*2);updatePads(dt);updateFinale(dt);padImpacts.length=0;return}if(state!=='playing')return;remaining=Math.max(0,remaining-dt);if(!remaining){finish();return}updateWeather(dt);updatePads(dt);for(let i=0;i<frogs.length;i++){const f=frogs[i];if(f.predatorEscape){updatePredatorEscape(f,dt);continue}updateMothRejection(f,dt);f.flinch=Math.max(0,f.flinch-dt);f.wake=Math.max(0,f.wake-dt);const wasDrowsy=f.drowsy>0;f.drowsy=Math.max(0,f.drowsy-dt);if(wasDrowsy&&f.drowsy===0)f.wake=.25;if(f.ground&&f.pad)f.y=padTop(f.pad,f.x);if(f.recovery){recoverFromPond(f,dt);continue}f.stun=Math.max(0,f.stun-dt);f.kick*=Math.exp(-dt*(f.ground?7:.65));f.cool-=dt;f.tongue-=dt;f.landing=Math.max(0,f.landing-dt);if(!f.ground)f.airTime+=dt;let left,right,jump,fire,brace=false;if(i===1&&!duo){({left,right,jump,fire,brace}=cpuControls(f,dt))}else{left=keys.has(i?'KeyA':'ArrowLeft');right=keys.has(i?'KeyD':'ArrowRight');jump=keys.has(i?'KeyW':'ArrowUp');fire=keys.has(i?'KeyF':'Space');brace=keys.has(i?'KeyS':'ArrowDown')}f.brace=!!brace&&f.ground&&!f.tugging&&f.stun<=0&&f.drowsy<=0;if(f.brace||f.tugging){left=false;right=false;jump=false;fire=false}if(f.stun>0||f.drowsy>0||f.reject){left=false;right=false;jump=false;fire=false}const moveDirection=(right?1:0)-(left?1:0);const desiredDrive=moveDirection*220;
 if(f.drowsy>0||f.tugging)f.drive=0;
 else if(f.brace)f.drive*=Math.exp(-dt*20);
 else if(f.ground&&weather.intensity>.1)f.drive+=(desiredDrive-f.drive)*Math.min(1,dt*(moveDirection?6:1.8));
 else f.drive=desiredDrive;
 f.vx=f.drive+f.kick;if(moveDirection&&f.tongue<=0)f.dir=moveDirection;const walking=f.ground&&f.vx!==0;f.walkBlend+=(Number(walking)-f.walkBlend)*Math.min(1,dt*18);if(walking)f.walkPhase+=Math.abs(f.vx)*dt*.065;
 // Ground hops run on their own clock: once begun, a hop always finishes in HOP_TIME, and a new one
 // starts only while the frog is really moving (a fading pad bump must not freeze it mid-hop).
 if(!f.ground)f.hopT=-1;else if(f.hopT>=0){f.hopT+=dt;if(f.hopT>=HOP_TIME)f.hopT=Math.abs(f.vx)>40?f.hopT-HOP_TIME:-1}else if(Math.abs(f.vx)>40)f.hopT=0;
if(jump)hop(f);if(!jump&&!f.tugging&&f.stun<=0&&f.drowsy<=0&&f.vy<-180)f.vy+=1000*dt;if(fire)catchFly(f);const wasGround=f.ground,oldY=f.y,oldX=f.x;f.x=Math.max(35,Math.min(1165,f.x+f.vx*dt));blockLowPadEntry(f,oldX,oldY);f.vy+=920*dt;f.y+=f.vy*dt;f.ground=false;for(const p of pads){const top=padTop(p,f.x);if(f.vy>=0&&oldY<=padTop(p,oldX)+5&&f.y>=top&&Math.abs(f.x-p.x)<p.r-2){if(!wasGround&&f.vy>160)landOnPad(f,p,f.vy);if(f.vy>120)f.landing=.2;f.pad=p;f.y=top;f.vy=0;f.ground=true;f.waterTouched=false;f.airTime=0}}if(feetTouchWater(f))touchWater(f);if(!f.ground&&f.y>467)fallIntoPond(f,i)}applyPadImpacts();updatePredators(dt);if(state!=='playing')return;updateInteractions(dt);updateFlies(dt);for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt}particles=particles.filter(p=>p.life>0);updateHud()}
function sunsetProgress(){return Math.max(0,Math.min(1,1-remaining/90))}
function blendColor(from,to,amount){const rgb=from.map((v,i)=>Math.round(v+(to[i]-v)*amount));return 'rgb('+rgb.join(',')+')'}
function background(){
 const dusk=sunsetProgress(),night=Math.max(0,(dusk-.35)/.65),sunY=138+dusk*155;
 const sky=c.createLinearGradient(0,0,0,566);
 sky.addColorStop(0,blendColor([25,62,64],[8,17,35],dusk));
 sky.addColorStop(.5,blendColor([82,118,91],[32,39,59],dusk));
 sky.addColorStop(.51,blendColor([59,113,102],[20,40,57],dusk));
 sky.addColorStop(1,blendColor([23,63,64],[9,24,37],dusk));c.fillStyle=sky;c.fillRect(0,0,1200,566);
 // Stars emerge as daylight fades; the sun is occluded by the hills below.
 c.save();c.globalAlpha=night*.8;for(let i=0;i<48;i++){const x=30+(i*193.7)%1140,y=25+(i*47.3)%165;ellipse(x,y,i%5===0?1.4:.8,i%5===0?1.4:.8,'#dae7ff')}c.restore();
 const glow=c.createRadialGradient(620,sunY,5,620,sunY,400);glow.addColorStop(0,'rgba(239,170,100,'+(.31*(1-dusk))+')');glow.addColorStop(1,'#e9d98700');c.fillStyle=glow;c.fillRect(0,0,1200,450);
 c.save();c.globalAlpha=1-Math.max(0,(dusk-.75)/.25);ellipse(620,sunY,44-dusk*5,44-dusk*5,blendColor([232,221,172],[236,126,83],dusk));c.restore();
 for(let layer=0;layer<3;layer++){c.fillStyle=['#31574e','#2a5147','#21483e'][layer];c.beginPath();c.moveTo(0,310);for(let x=0;x<=1200;x+=20)c.lineTo(x,250-layer*13+Math.sin(x*.009+layer*4)*25+Math.sin(x*.026+layer)*11);c.lineTo(1200,330);c.lineTo(0,330);c.fill()}for(let i=0;i<45;i++){const x=(i*137.7)%1200,y=330+(i*37)%235,w=15+i%6*14;line(x+Math.sin(t+i)*7,y,x+w+Math.sin(t+i)*7,y,'#aad4a011',1)}for(let i=0;i<28;i++){
 const x=i<14?i*9:1200-(i-14)*9,h=70+(i*43)%125,clock=pads[0].swayTime;
 const breeze=Math.sin(clock*.65+i*.13)*6+Math.sin(clock*1.15+i*.7)*2,tipX=x+Math.sin(i)*20+breeze*(h/120),tipY=400-h;
 c.strokeStyle='#193e34';c.lineWidth=4;c.lineCap='round';c.beginPath();c.moveTo(x,400);c.bezierCurveTo(x,400-h*.35,x+(tipX-x)*.55,400-h*.7,tipX,tipY);c.stroke();
 c.save();c.translate(tipX,tipY);c.rotate((tipX-x)/h*.7);ellipse(0,0,4,13,'#6e6950');line(0,-13,0,-21,'#424c36',1.2);c.restore();
 }for(let i=0;i<22;i++){let x=(i*179)%1200,y=130+(i*71)%220;ellipse(x+Math.sin(t*.6+i)*12,y+Math.cos(t+i)*6,1.6,1.6,'#e5f6a275')}for(const p of pads){c.save();c.translate(p.x,p.y+p.dip);c.rotate(p.tilt+p.swayTilt);c.translate(-p.x,-p.y);ellipse(p.x,p.y+9,p.r+12,22,'#092e334a');ellipse(p.x,p.y,p.r,21,'#2c583b');ellipse(p.x,p.y-5,p.r,21,'#80a751');c.fillStyle='#3c7751';c.beginPath();c.moveTo(p.x,p.y-5);c.lineTo(p.x+p.r,p.y-15);c.lineTo(p.x+p.r,p.y+6);c.fill();for(let j=-3;j<=3;j++)line(p.x-8,p.y-5,p.x-p.r*.8,p.y+j*5,'#486e3d50',1);c.restore()}}
function drawFlowerLilies(){for(const [index,x] of [75,1110].entries()){c.save();const clock=pads[0].swayTime,phase=.9+index*1.8;
 const drift=16*(Math.sin(clock*.45+phase)-Math.sin(phase)),bob=1.5*(Math.cos(clock*.6+phase)-Math.cos(phase));
 c.translate(x+drift,490+bob);c.rotate(.012*(Math.sin(clock*.55+phase)-Math.sin(phase)));c.translate(-x,-490);ellipse(x,490,40,8,blendColor([82,125,71],[45,65,60],sunsetProgress()));for(let i=0;i<7;i++){c.save();c.translate(x,480);c.rotate(i*Math.PI/3.5);ellipse(0,-11,8,17,blendColor([228,183,173],[122,101,105],sunsetProgress()));c.restore()}ellipse(x,480,7,5,blendColor([247,212,136],[132,116,85],sunsetProgress()));c.restore()}}
function nightShade(){
 const darkness=sunsetProgress();c.fillStyle='rgba(5,12,32,'+(darkness*.48)+')';c.fillRect(0,0,1200,566);
}
// Naturalistic side-profile frogs. Everything is drawn facing +x; the caller mirrors for f.dir.
// Origin is the body center used by frogPose; the feet rest on y≈27 and the snout tip is at x≈23.
const FROG_SKINS={
 '#a9d963':{back:'#2b5020',mid:'#4f8129',light:'#82ad42',spot:'#1a2f12',belly:'#ece6c3',shade:'#a9a27a',iris:['#f6e08a','#c08a28','#55360e'],mask:null,line:'#1b2c12'},
 '#aa8055':{back:'#523319',mid:'#835a32',light:'#b08454',spot:'#321e0f',belly:'#f1e4c9',shade:'#b39c78',iris:['#f1cf8d','#a36a2a','#4a2a0f'],mask:'#2b1a0e',line:'#26170b'}
};
const FROG_SPOTS=[[-19,-3,5,3.4,.3],[-9,-8,4,2.8,-.2],[-25,7,4,3,.6],[-3,1,3.4,2.4,.1],[2,-9,2.8,2,.4],[-14,6,3,2.3,-.4],[-29,1,2.4,1.9,0],[-8,12,2.6,1.8,.2]];
const FROG_SPECKS=Array.from({length:30},(_,i)=>[-30+(i*37.3)%50,-12+(i*23.7)%26,.45+(i%3)*.3,i%2]);
const clamp01=v=>Math.max(0,Math.min(1,v));
// Eased per-frog motion state, so poses flow into each other instead of snapping.
function frogMotion(f,pose){
 const m=f.anim||(f.anim={t,ext:0,pitch:0,stretch:0,reach:0,lunge:0,gulp:0,lookX:0,lookY:0,headTilt:0,wasStriking:false,hz:1});
 const dt=Math.min(.05,Math.max(0,t-m.t));m.t=t;
 const ease=(k,target,up,down=up)=>{m[k]+=(target-m[k])*Math.min(1,dt*(target>m[k]?up:down))};
 const swimming=!!f.recovery&&!f.recovery.climb,airborne=pose.airborne&&!swimming;
 const rise=airborne?clamp01(-f.vy/470):0,drop=airborne?clamp01(f.vy/470):0;
 const striking=f.tongue>0&&!!f.target,progress=striking?1-f.tongue/TONGUE_DURATION:0;
 // A finished strike is followed by a gulp: frogs pull their eyes down to help swallow.
 if(m.wasStriking&&!striking)m.gulp=1;m.wasStriking=striking;m.gulp=Math.max(0,m.gulp-dt*2.2);
 // The nearest flying insect in front of the frog draws its eyes and head.
 let prey=null,best=1e9;for(const a of flies){if(a.meal||a.biting)continue;const dx=(a.x-f.x)*f.dir,d=Math.hypot(a.x-f.x,a.y-f.y);if(dx>-20&&d<best){best=d;prey=a}}
 const lx=prey?clamp01(((prey.x-f.x)*f.dir+200)/400)*2-1:0,ly=prey?Math.max(-1,Math.min(1,(prey.y-f.y+20)/160)):0;
 ease('lookX',lx,6);ease('lookY',ly,6);
 ease('headTilt',prey&&!airborne&&best<420?Math.max(-.14,Math.min(.03,(prey.y-f.y)/900)):0,3);
 // How horizontal the current leap is (1 = running jump, 0 = straight up). It is set by the speed at
 // takeoff and then held for the whole flight, so steering in the air doesn't swing the legs around.
 ease('hz',airborne&&f.airTime<.12?clamp01(Math.abs(f.vx)/160):m.hz,30);
 ease('ext',airborne?Math.max(pose.launch,Math.sqrt(rise)*.95,drop*.3):swimming?.5+.5*Math.sin(t*9):0,26,airborne?7:12);
 ease('reach',airborne?drop:0,9,14);
 ease('stretch',airborne?.12+.28*Math.max(pose.launch,Math.sqrt(rise)):0,18,9);
 // Vertical jumps tip the nose up more steeply and come down feet-first rather than nose-down.
 ease('pitch',airborne?(-.36*rise+.34*drop)*m.hz+(-.55*rise+.1*drop)*(1-m.hz):striking?-.12:swimming?-.15:m.headTilt,airborne?9:14);
 m.lunge=striking?Math.sin(Math.PI*progress):0;
 m.swimming=swimming;m.airborne=airborne;
 return m;
}
function frogOval(x,y,rx,ry,rot,fill){c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,rot,0,Math.PI*2);c.fill()}
function frogBands(a,b,r,color,at){c.strokeStyle=color;c.lineWidth=1.8;c.lineCap='round';const ang=Math.atan2(b[1]-a[1],b[0]-a[0])+Math.PI/2,nx=Math.cos(ang)*r*.85,ny=Math.sin(ang)*r*.85;for(const u of at){const x=a[0]+(b[0]-a[0])*u,y=a[1]+(b[1]-a[1])*u;c.beginPath();c.moveTo(x-nx,y-ny);c.quadraticCurveTo(x+nx*.1+1,y,x+nx,y+ny);c.stroke()}}
// Long webbed toes fanning out from the end of the foot; spread opens the web.
// Long, slender toes with rounded tips, joined by a web that opens as they spread.
function frogToes(base,tip,count,len,spread,fill,line,web=.55,tw=1.5,webAlpha=.6){const ang=Math.atan2(tip[1]-base[1],tip[0]-base[0]),tips=[];for(let i=0;i<count;i++){const a=ang+(i/(count-1)-.5)*spread,l=len*(i===count-2?1.12:1-.14*Math.abs(i-(count-2)));tips.push([base[0]+Math.cos(a)*l,base[1]+Math.sin(a)*l])}
 c.save();c.fillStyle=fill;c.globalAlpha*=webAlpha;c.beginPath();c.moveTo(...base);tips.forEach((p,i)=>{const q=[base[0]+(p[0]-base[0])*web,base[1]+(p[1]-base[1])*web];if(i){const r=tips[i-1],mid=[base[0]+((p[0]+r[0])/2-base[0])*web*.55,base[1]+((p[1]+r[1])/2-base[1])*web*.55];c.quadraticCurveTo(mid[0],mid[1],q[0],q[1])}else c.lineTo(...q)});c.closePath();c.fill();if(webAlpha>.7){c.strokeStyle=line;c.globalAlpha*=.35;c.lineWidth=.6;c.stroke()}c.restore();
 for(const p of tips){const bend=[(base[0]+p[0])/2+(p[1]-base[1])*.06,(base[1]+p[1])/2-(p[0]-base[0])*.06];c.strokeStyle=fill;c.lineCap='round';c.lineWidth=tw;c.beginPath();c.moveTo(...base);c.quadraticCurveTo(...bend,...p);c.stroke();frogOval(p[0],p[1],tw*.9,tw*.75,0,fill);c.save();c.strokeStyle=line;c.globalAlpha*=.3;c.lineWidth=.5;c.stroke();c.restore()}}
// A tapered, muscled limb segment: width w1 at joint a narrowing to w2 at joint b, with the
// upper/lower outlines bowed out by `top`/`bottom` around fraction `at` along its length.
function frogLimb(a,b,w1,w2,top,bottom,at,fill,edge){
 const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;let nx=-uy,ny=ux;if(ny>0){nx=-nx;ny=-ny}
 const mx=a[0]+dx*at,my=a[1]+dy*at,cw=(vx,vy,tx,ty)=>-vy*tx+vx*ty>0;
 c.beginPath();c.moveTo(a[0]+nx*w1,a[1]+ny*w1);c.quadraticCurveTo(mx+nx*top,my+ny*top,b[0]+nx*w2,b[1]+ny*w2);
 c.arc(b[0],b[1],w2,Math.atan2(ny,nx),Math.atan2(-ny,-nx),!cw(nx,ny,ux,uy));
 c.quadraticCurveTo(mx-nx*bottom,my-ny*bottom,a[0]-nx*w1,a[1]-ny*w1);
 c.arc(a[0],a[1],w1,Math.atan2(-ny,-nx),Math.atan2(ny,nx),!cw(-nx,-ny,-ux,-uy));
 c.closePath();c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=.7;c.stroke()}
}
function frogHindLeg(s,pose,m,phase,far){
 const e=Math.max(m.ext,pose.hopPush),tuck=m.airborne?(1-e)*(1-m.reach)*.9:0,lift=0,sweep=0;
 const v=1-m.hz,mix=(a,back,down)=>a+((down===undefined?back:back+(down-back)*v)-a)*e,o=far?[4,-2+(m.swimming?Math.sin(t*9+1)*2:0)]:[0,0];
 const hip=[-19+o[0],8+o[1]],knee=[mix(2,-42,-20)+sweep*.5+o[0],mix(20,18,34)-tuck*7-lift*.4+o[1]],heel=[mix(-33,-68,-30)+sweep*.6+o[0],mix(24.5,22,54)-tuck*9-lift*.7+o[1]],toe=[mix(7,-102,-32)+sweep+o[0],mix(28,19,78)+m.reach*6-tuck*8-lift+o[1]];
 const fill=far?s.back:s.mid,base=[heel[0]+(toe[0]-heel[0])*.42,heel[1]+(toe[1]-heel[1])*.42];
 const edge=s.back+(far?'33':'55');// A slim shin with a calf swelling underneath it.
 frogLimb(knee,heel,3.6,2.3,4.6,6.6,.38,fill,edge);if(!far)frogBands(knee,heel,4.5,s.spot+'99',[.35,.68]);
 // The teardrop thigh sits on top: thick at the hip, narrowing to a slim knee, lit along its upper edge.
 const tg=c.createLinearGradient(0,hip[1]-8,0,knee[1]+8);tg.addColorStop(0,far?s.back:s.light);tg.addColorStop(1,s.back);frogLimb(hip,knee,9.5,3.8,13,10,.3,tg,edge);
 if(!far)frogBands(hip,knee,7.5,s.spot+'88',[.4,.72]);
 // The foot goes on top so it stays visible: a long sole widening into a broad webbed paddle.
 // Toes spread wide when pushing off or kicking, and bunch up when folded.
 frogLimb(heel,base,2.3,3.1,3,3,.5,fill,edge);
 frogToes(base,toe,5,Math.hypot(toe[0]-base[0],toe[1]-base[1]),.55+e*.75,fill,s.back,.8,2.2+e*.4,1);
}
function frogArm(s,pose,m,phase,far,fidget){
 const o=far?[-3,-1]:[0,0],fill=far?s.back:s.mid;
 // Arms reach forward to catch a landing, splay on impact, and tuck back while swimming.
 // On a ground hop they stretch forward and down so the front feet touch first.
 const reach=m.reach,hop=pose.hopReach,land=pose.land+pose.touch,swim=m.swimming?1:0,lift=fidget*3;
 const shoulder=[6+o[0],9+o[1]],elbow=[5+reach*7+hop*5+land*3-swim*6+o[0],18-reach*4+hop*2+o[1]-swim*3],wrist=[11+reach*14+hop*10+land*5-swim*12+fidget*2+o[0],26-reach*9+hop*5-swim*8-lift+o[1]];
 frogLimb(shoulder,elbow,3.6,2.2,4.4,3.6,.35,fill,s.back+'55');frogLimb(elbow,wrist,2.4,1.5,3.2,2.6,.35,fill,s.back+'55');
 frogToes(wrist,[wrist[0]+6,wrist[1]+1+reach*2],4,5.5,1+land*.4,fill,s.back,0);
 if(!far)frogBands(shoulder,elbow,3.4,s.spot+'99',[.55]);
}
function frogBodyPath(){c.beginPath();c.moveTo(-30,19);c.bezierCurveTo(-36,6,-28,-8,-13,-10);c.bezierCurveTo(-4,-11,2,-14,10,-14);c.bezierCurveTo(17,-13.5,21.5,-8,23.5,-2.5);c.bezierCurveTo(24.6,1,22,5.5,17,10);c.bezierCurveTo(12,17,2,24,-10,25);c.bezierCurveTo(-20,26,-27,24,-30,19);c.closePath()}
function drawFrogBody(f,pose,{mouthOpen,victoryCroak,lift}){
 const s=FROG_SKINS[f.color]||FROG_SKINS['#a9d963'],seed=f.color==='#aa8055'?1.7:0,m=frogMotion(f,pose);
 const closed=f.drowsy>0||f.flinch>0||!!f.reject||m.gulp>.35||((t+seed)%4.3)<.13;
 const idle=!m.airborne&&!m.swimming&&pose.walk<.1&&f.tongue<=0;
 // An occasional front-foot shuffle while waiting.
 const fidget=idle?Math.max(0,Math.sin(t*.8+seed*2.3))**16:0;
 // Body: pitch from the hips on the ground (from the middle in the air), stretch in flight,
 // breathe slowly, and lunge forward behind a tongue strike.
 const breath=Math.sin(t*1.7+seed);
 c.save();
 const px=m.airborne?0:-14,py=m.airborne?5:22;
 c.translate(px+m.lunge*5,py-m.lunge*1.5);c.rotate(m.pitch);c.scale(1+m.stretch+breath*.008,1-m.stretch*.6+breath*.018);c.translate(-px,-py);
 frogHindLeg(s,pose,m,f.walkPhase+Math.PI,true);frogArm(s,pose,m,f.walkPhase,true,0);
 c.save();c.globalAlpha=.3;frogHindLeg({...s,mid:'#000',back:'#000'},pose,m,f.walkPhase+Math.PI,true);frogArm({...s,back:'#000'},pose,m,f.walkPhase,true,0);c.restore();
 let g=c.createLinearGradient(0,-15,0,24);g.addColorStop(0,s.back);g.addColorStop(.42,s.mid);g.addColorStop(.7,s.light);g.addColorStop(1,s.light);
 frogBodyPath();c.fillStyle=g;c.fill();
 c.save();frogBodyPath();c.clip();
 if(s.mask){c.globalAlpha=.85;c.strokeStyle=s.mask;c.lineWidth=5.5;c.lineCap='round';c.beginPath();c.moveTo(22,-3.5);c.quadraticCurveTo(10,-8,0,-3);c.lineTo(-4,4);c.stroke();c.globalAlpha=1}
 for(const [x,y,rx,ry,r] of FROG_SPOTS){frogOval(x,y,rx+.9,ry+.9,r,s.light+'55');frogOval(x,y,rx,ry,r,s.spot)}
 for(const [x,y,r,light] of FROG_SPECKS)frogOval(x,y,r,r,0,light?s.light+'88':s.spot+'99');
 // Pale belly and a throat that flutters (buccal pumping) and swells on a gulp.
 const throat=Math.sin(t*13+seed)*.6+breath*.5+m.gulp*2.5;
 g=c.createLinearGradient(0,12,0,26);g.addColorStop(0,s.belly);g.addColorStop(1,s.shade);
 c.fillStyle=g;c.beginPath();c.ellipse(-6,24,25,8,-.06,0,Math.PI*2);c.ellipse(14,12+throat*.4,9,5+throat,-.5,0,Math.PI*2);c.fill();
 c.strokeStyle=s.light+'aa';c.lineWidth=1.6;c.beginPath();c.moveTo(4,-11);c.quadraticCurveTo(-12,-10,-27,3);c.stroke();
 c.strokeStyle=s.line+'55';c.lineWidth=.8;c.beginPath();c.moveTo(4,-9.6);c.quadraticCurveTo(-12,-8.6,-27,4.5);c.stroke();
 g=c.createRadialGradient(-4,-14,2,-4,-10,26);g.addColorStop(0,'rgba(255,250,220,.14)');g.addColorStop(1,'rgba(255,250,220,0)');c.fillStyle=g;c.fillRect(-36,-16,62,44);
 g=c.createLinearGradient(0,10,0,27);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.32)');c.fillStyle=g;c.fillRect(-36,8,62,20);
 // A soft shaded rim just inside the silhouette gives the body an edge without a drawn outline.
 frogBodyPath();c.strokeStyle=s.back+'40';c.lineWidth=3.5;c.stroke();
 c.restore();
 frogBodyPath();c.strokeStyle=s.back+'50';c.lineWidth=.7;c.stroke();
 frogHindLeg(s,pose,m,f.walkPhase,false);frogArm(s,pose,m,f.walkPhase+Math.PI,false,fidget);
 g=c.createRadialGradient(-1.6,-4,.4,-1,-3.2,4);g.addColorStop(0,s.light+'99');g.addColorStop(1,s.mid+'00');frogOval(-1,-3.2,3.9,3.7,0,g);
 c.strokeStyle=s.line+'55';c.lineWidth=.7;c.beginPath();c.ellipse(-1,-3.2,3.9,3.7,0,0,Math.PI*2);c.stroke();
 frogOval(20.2,-6.2,1.1,.7,-.3,s.line);
 if(victoryCroak){const sac=.55+.45*Math.abs(Math.sin(t*13));g=c.createRadialGradient(13,13,1,15,15,9+6*sac);g.addColorStop(0,'#fffbe8');g.addColorStop(1,s.belly+'dd');frogOval(15,15,8+6*sac,6+5*sac,-.3,g)}
 if(mouthOpen>.02){const a=mouthOpen*.42,hx=-2,hy=1.5,tip=[hx+25*Math.cos(a),hy+25*Math.sin(a)];
  c.fillStyle='#4a1c26';c.beginPath();c.moveTo(hx,hy);c.lineTo(23.4,-1);c.lineTo(tip[0],tip[1]);c.closePath();c.fill();
  frogOval(13,2+mouthOpen*4,6,1+mouthOpen*2,a*.5,'#d77c86');
  c.save();c.translate(hx,hy);c.rotate(a);g=c.createLinearGradient(0,0,0,9);g.addColorStop(0,s.light);g.addColorStop(1,s.belly);c.fillStyle=g;c.beginPath();c.moveTo(0,0);c.lineTo(25,-.5);c.quadraticCurveTo(22,7,4,8);c.quadraticCurveTo(-1,5,0,0);c.fill();c.strokeStyle=s.line;c.lineWidth=1.1;c.beginPath();c.moveTo(0,0);c.lineTo(25,-.5);c.stroke();c.restore();
  c.strokeStyle=s.line;c.lineWidth=1.2;c.beginPath();c.moveTo(hx,hy);c.lineTo(23.4,-1);c.stroke();
 }else{c.strokeStyle=s.line+'aa';c.lineWidth=1;c.lineCap='round';c.beginPath();c.moveTo(23.2,-.6);c.quadraticCurveTo(12,3.6,-3,1.8);c.stroke();c.strokeStyle=s.light+'99';c.lineWidth=.8;c.beginPath();c.moveTo(21,1.2);c.quadraticCurveTo(12,4.8,-1,3.4);c.stroke()}
 // Raised eye with a gold iris; the pupil follows the nearest insect and the eye sinks on a gulp.
 c.save();c.translate(0,-lift+m.gulp*3);
 frogOval(4.5,-15.6,4.2,3.4,0,s.back);
 g=c.createLinearGradient(0,-21,0,-8);g.addColorStop(0,s.back);g.addColorStop(1,s.mid);frogOval(9.5,-13.4,7.4,6.3-m.gulp*1.5,0,g);
 g=c.createRadialGradient(9.4,-14.6,.4,10,-13.8,5.6);g.addColorStop(0,s.iris[0]);g.addColorStop(.65,s.iris[1]);g.addColorStop(1,s.iris[2]);frogOval(10,-13.8,5.2,4.8,0,g);
 frogOval(10.4+m.lookX*1.4,-13.8+m.lookY*1.3,3,1.45,0,'#0a0906');
 frogOval(8.6,-15.8,1.4,1,-.4,'#ffffffe6');frogOval(12.4,-12.2,.6,.5,0,'#ffffff88');
 if(closed){g=c.createLinearGradient(0,-19,0,-9);g.addColorStop(0,s.back);g.addColorStop(1,s.mid);frogOval(10,-14.2,5.7,5.2,0,g);c.strokeStyle=s.line;c.lineWidth=1;c.beginPath();c.moveTo(5,-12.6);c.quadraticCurveTo(10,-11,15,-12.8);c.stroke()}
 else{c.strokeStyle=s.back;c.lineWidth=1.2;c.beginPath();c.ellipse(10,-13.8,5.6,5.2,0,Math.PI*1.08,Math.PI*1.92);c.stroke()}
 c.restore();
 c.restore();
}
// A fleshy frog tongue: thick at the mouth, narrowing along its length, ending in a broad, sticky,
// glossy pad. It lashes out with a whip-like ripple and sags into a soft curve while holding prey.
// Shading is one smooth gradient across its width: hairline strokes alias into a checkered shimmer
// once the 1200px canvas is scaled to the page.
function drawTongue(x0,y0,x1,y1,progress,holding){
 const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy);if(len<1.5)return;
 let bx=-dy/len,by=dx/len;if(by<0){bx=-bx;by=-by}
 const ripple=Math.sin(progress*Math.PI*3)*(1-progress)*.16,sag=holding?.07+Math.sin(t*30)*.015:.035;
 const cx=x0+dx*.5+bx*len*(sag+ripple),cy=y0+dy*.5+by*len*(sag+ripple);
 const at=u=>{const a=(1-u)*(1-u),b=2*u*(1-u),e=u*u;return [a*x0+b*cx+e*x1,a*y0+b*cy+e*y1]};
 const N=32,edgeA=[],edgeB=[];
 for(let i=0;i<=N;i++){const u=i/N,p=at(u),q=at(Math.min(1,u+.02)),r=at(Math.max(0,u-.02)),tl=Math.hypot(q[0]-r[0],q[1]-r[1])||1,nx=-(q[1]-r[1])/tl,ny=(q[0]-r[0])/tl;
  const w=3.2-1.4*u;edgeA.push([p[0]+nx*w,p[1]+ny*w]);edgeB.push([p[0]-nx*w,p[1]-ny*w])}
 c.save();
 // Lit from above: pale upper edge, rosy middle, deeper red underneath.
 const mx=cx,my=cy,g=c.createLinearGradient(mx-bx*3.4,my-by*3.4,mx+bx*3.4,my+by*3.4);
 g.addColorStop(0,'#f0a0aa');g.addColorStop(.45,'#d46a7c');g.addColorStop(1,'#a3405a');
 c.beginPath();c.moveTo(...edgeA[0]);for(const p of edgeA)c.lineTo(...p);for(let i=N;i>=0;i--)c.lineTo(...edgeB[i]);c.closePath();c.fillStyle=g;c.fill();
 // Sticky tip pad, turned along the tongue's direction, with one soft wet highlight.
 const end=at(1),prev=at(.94),ang=Math.atan2(end[1]-prev[1],end[0]-prev[0]);
 c.translate(end[0],end[1]);c.rotate(ang);
 const pad=c.createRadialGradient(-1.2,-1.6,.6,0,0,5.6);pad.addColorStop(0,'#f9c0c6');pad.addColorStop(.55,'#d87182');pad.addColorStop(1,'#a8455c');
 c.fillStyle=pad;c.beginPath();c.ellipse(0,0,5.6,4.6,0,0,Math.PI*2);c.fill();
 c.fillStyle='rgba(255,245,245,.55)';c.beginPath();c.ellipse(-1.3,-1.9,2.2,1.3,-.3,0,Math.PI*2);c.fill();
 if(holding){c.fillStyle='rgba(255,235,238,.35)';c.beginPath();c.ellipse(4.2,.4,2.4,3.6,0,0,Math.PI*2);c.fill()}
 c.restore();
}
// The frog's cast shadow. Its silhouette is drawn offscreen, then laid flat on the surface below and
// stretched away from the sun, which sits at x=620 behind the pond and sinks toward the hills over
// the round. Shadows lengthen as the sun drops and fade out as it sets. They are clipped to the lily
// pads; the part that falls on open water is much fainter. A soft contact shadow sits under the feet.
const SUN_X=620,HORIZON_Y=300,WATER_Y=330,shadowCanvas=document.createElement('canvas');
function padSurfaces(){c.beginPath();for(const p of pads){c.save();c.translate(p.x,p.y+(p.dip||0));c.rotate((p.tilt||0)+(p.swayTilt||0));c.translate(-p.x,-p.y);c.ellipse(p.x,p.y-5,p.r,21,0,0,Math.PI*2);c.restore()}}
function drawFrogShadow(f,lift){
 if(f.eatenScale<1||(f.recovery&&!f.recovery.climb))return;
 const pose=frogPose(f),y=f.y+pose.bob-lift,pad=pads.find(p=>Math.abs(f.x-p.x)<p.r-4);
 const ground=pad?padTop(pad,f.x)+27.5:457,height=Math.max(0,ground-(y+27.5));
 // Sunlight: strongest early on, gone once the sun sinks behind the hills.
 const sunY=138+sunsetProgress()*155,light=Math.max(0,Math.min(1,(HORIZON_Y-10-sunY)/60)),elevation=Math.max(.05,(HORIZON_Y-sunY)/165);
 // The sideways lean is exaggerated: the pads are seen so edge-on that the toward-viewer part of a
 // shadow would otherwise collapse into a sliver hidden behind the frog.
 const length=Math.min(2.4,.45+(1-elevation)*1.8),ux=(f.x-SUN_X)/300,norm=Math.hypot(ux,1),sx=length*ux/norm,sy=length*.3/norm;
 const k=canvas.width/1200,W=320,H=180,ox=160,oy=150;
 if(light>.01){
  // Silhouette: the same frog drawing, feet on y=0, filled solid.
  if(shadowCanvas.width!==Math.ceil(W*k)){shadowCanvas.width=Math.ceil(W*k);shadowCanvas.height=Math.ceil(H*k)}
  const s=shadowCanvas.getContext('2d'),main=c;s.setTransform(1,0,0,1,0,0);s.clearRect(0,0,shadowCanvas.width,shadowCanvas.height);
  s.setTransform(k,0,0,k,ox*k,oy*k);c=s;
  try{c.translate(0,-27.5);c.translate(0,26);c.rotate(pose.rotation);c.scale(pose.sx,pose.sy);c.translate(0,-26);c.scale(f.dir,1);drawFrogBody(f,pose,{mouthOpen:0,victoryCroak:false,lift:0})}finally{c=main}
  s.setTransform(1,0,0,1,0,0);s.globalCompositeOperation='source-in';s.fillStyle='#06201c';s.fillRect(0,0,shadowCanvas.width,shadowCanvas.height);s.globalCompositeOperation='source-over';
  const strength=.62*light*Math.max(.15,1-height/160),blur=(.4+height*.04+length*.25)*k;
  for(const onPad of [true,false]){
   c.save();
   if(onPad)padSurfaces();else{c.beginPath();c.rect(0,WATER_Y,1200,566-WATER_Y);padSurfaces();}
   c.clip(onPad?'nonzero':'evenodd');
   c.globalAlpha=strength*(onPad?1:.3);c.filter='blur('+blur.toFixed(1)+'px)';
   // Points h units above the ground land h*sx sideways and h*sy toward the viewer.
   c.translate(f.x+sx*height,ground+sy*height);c.transform(1,0,-sx,-sy,0,0);
   c.drawImage(shadowCanvas,-ox,-oy,W,H);
   c.restore();
  }
 }
 // Contact shadow where the feet meet the leaf, in any light.
 if(pad&&height<14){c.save();padSurfaces();c.clip();c.globalAlpha=(1-height/14)*(.22+.18*light);c.filter='blur('+(1.5*k).toFixed(1)+'px)';ellipse(f.x-f.dir*6,ground+.5,26,3.6,'#06201c');c.restore()}
}
function drawFrog(f){
 if(f.eliminated)return;
 const recovery=f.recovery;
 // Small victory bounces after the frogs have safely returned to their pads.
 const celebration=finaleHop(f);const victoryCroak=finale&&!finale.shown&&finale.age>1.65&&finale.age<2.8&&(finale.winner<0||frogs[finale.winner]===f);
 drawFrogShadow(f,celebration||0);
 c.save();if(f.eatenScale<1){c.translate(f.x,f.y);c.scale(f.eatenScale,f.eatenScale);c.translate(-f.x,-f.y)}if(celebration)c.translate(0,-celebration);
 // Ripples mark the underwater swim and the point of resurfacing.
 if(recovery&&!recovery.climb){const radius=15+(recovery.time*35)%30;c.save();c.strokeStyle='#b3ddd477';c.lineWidth=1.5;c.beginPath();c.ellipse(f.x,457,radius,radius*.22,0,0,Math.PI*2);c.stroke();c.restore()}
 if(recovery&&recovery.time>=.18&&recovery.time<.3){c.restore();return}
 c.save();
 const overPad=pads.some(p=>Math.abs(f.x-p.x)<p.r-2);
 // Mask submerged parts in world coordinates before body/leg transforms.
 if(!f.exitHop&&!f.predatorEscape&&(recovery||(!f.ground&&!overPad))){c.beginPath();c.rect(0,0,1200,457);c.clip()}
 const pose=frogPose(f),{airborne,launch,fall,land,walk,stride,bob}=pose,y=f.y+bob;
 const strike=f.tongue>0&&f.target,progress=strike?1-f.tongue/TONGUE_DURATION:0;
 const mouthOpen=victoryCroak?.75:f.reject?.65:f.drowsy>MOTH_STUN-.22?.8:strike?Math.sin(Math.PI*progress)**.5:0;
 c.save();c.translate(f.x,y);
 c.translate(0,26);c.rotate(pose.rotation);c.scale(pose.sx,pose.sy);c.translate(0,-26);
 c.scale(f.dir,1);drawFrogBody(f,pose,{mouthOpen,victoryCroak,lift:recovery&&!recovery.climb?7:0});c.restore();
 if(strike){
  const mouth=mouthPosition(f),reach=TONGUE_LENGTH*Math.sin(progress*Math.PI),hook=f.hooked&&claims.has(f.hooked)?f.hooked:null,extension=hook?Math.min(1,claims.get(hook).age/.08):0,tipX=hook?mouth.x+(hook.x-mouth.x)*extension:f.tugging&&tug?tug.fly.x+Math.sin(t*35)*3:mouth.x+f.target.dx*reach,tipY=hook?mouth.y+(hook.y-mouth.y)*extension:f.tugging&&tug?tug.fly.y:mouth.y+f.target.dy*reach;
  drawTongue(mouth.x,mouth.y,tipX,tipY,progress,!!hook||(f.tugging&&!!tug));
 }
 if(f.drowsy>0){c.save();c.textAlign='center';c.fillStyle='#dec3f5';c.font='bold 13px sans-serif';c.fillText('Drowsy! '+f.drowsy.toFixed(1)+'s',f.x,f.y-48);c.globalAlpha=.65;c.font='18px sans-serif';c.fillText('z',f.x+Math.sin(t*2)*15,f.y-65-Math.sin(t)*4);c.restore()}
 c.restore();c.restore();

}
function drawWeather(){
 const wet=weather.intensity;if(wet<.01)return;c.save();c.globalAlpha=wet;
 for(const drop of rainDrops){const y=(drop.y+weather.time*drop.speed+606)%606-20;c.globalAlpha=wet*drop.opacity;line(drop.x,y,drop.x,y+drop.length,'#d5e8f0',drop.width)}c.globalAlpha=wet;
 for(let i=0;i<42;i++){
  const x=25+(i*197.37)%1150,y=326+(i*83.71)%225,age=(weather.time*(1.1+(i%4)*.13)+i*.271)%1,radius=3+age*14;
  // Rain rings belong to the pond surface, never the floating leaves.
  if(pads.some(p=>((x-p.x)/(p.r+radius))**2+((y-p.y-p.dip)/ (24+radius*.3))**2<1))continue;
  const flowerClock=pads[0].swayTime;
  if([75,1110].some((base,index)=>{const phase=.9+index*1.8,fx=base+16*(Math.sin(flowerClock*.45+phase)-Math.sin(phase));return ((x-fx)/(42+radius))**2+((y-490)/14)**2<1}))continue;
  c.globalAlpha=wet*Math.sin(age*Math.PI)*(1-age)*.5;c.strokeStyle='#bddde1';c.lineWidth=.8;c.beginPath();c.ellipse(x,y,radius,radius*.28,0,0,Math.PI*2);c.stroke();
 }
 c.restore();
}
function drawDragonfly(a){
 const facing=a.meal?(a.facing||Math.sign(a.vx)||1):(Math.abs(a.vx)>5?Math.sign(a.vx):a.facing||1);a.facing=facing;
 c.save();c.scale(facing,1);c.shadowColor='#84edff';c.shadowBlur=6;
 // Side profile: horizontal segmented abdomen, prominent eyes, wings hinged above it.
 const beat=Math.sin(t*65+a.phase);
 for(const far of [true,false]){c.save();c.translate(far?1:4,-3);c.rotate(-.45+beat*(far?.55:.75));ellipse(-12,-3,19,far?2:3,far?'#a9e4ee70':'#d4ffffbe');line(-2,-3,-26,-3,'#7ebdca77',.7);c.restore()}
 line(-29,0,4,0,'#489ba4',4);line(-25,-1,2,-1,'#87e9eb',1.5);for(let i=0;i<6;i++)line(-24+i*4,-2,-24+i*4,2,'#2c6b79',1);
 ellipse(6,-1,8,5,'#52bdc4');ellipse(16,-2,6,5,'#94eeed');ellipse(18,-4,3.5,3.5,'#bcffff');ellipse(20,-4,1.2,2,'#275d69');
 line(4,3,10,10,'#467e7d',1.3);line(10,10,17,7,'#467e7d',1.3);line(10,3,17,9,'#467e7d',1.3);line(17,9,22,5,'#467e7d',1.3);
 if(a.meal){
  const age=a.meal.age,grab=Math.min(1,age/.12),shrink=1-Math.max(0,(age-.4)/.3),mx=(a.meal.fromX-a.x)*facing*(1-grab)+23*grab,my=(a.meal.fromY-a.y)*(1-grab)+5*grab;
  c.save();c.translate(mx,my);c.scale(shrink*1.2,shrink*1.2);c.rotate(Math.sin(age*24)*.2);ellipse(-4,-3,6,2,'#e0e4dd');ellipse(4,-3,6,2,'#e0e4dd');ellipse(0,1,2.5,6,'#bf7952');line(0,-4,3,-9,'#eed3a5',1);line(-1,3,-6,7,'#e1b78b',1);line(1,3,6,7,'#e1b78b',1);c.restore();
  line(18,1,22+Math.sin(age*30)*2,4,'#294650',2);line(18,5,23,4,'#294650',1.5);
 }
 c.restore();
}
function drawBug(a){const flap=Math.sin(t*45+a.phase)*3;c.save();c.translate(a.x,a.y);if(a.catchScale!==undefined)c.scale(a.catchScale,a.catchScale);if(a.mosquito){c.scale(1.3,1.3);if(a.biting){c.shadowColor='#e8aa78';c.shadowBlur=9}const flutter=Math.abs(Math.sin(t*80))*3;ellipse(-5,-3,7,2+flutter,'#e0e4dd99');ellipse(5,-3,7,2+flutter,'#e0e4dd99');line(-2,3,-7,8,'#e1b78b',1);line(2,3,7,8,'#e1b78b',1);ellipse(0,1,2.5,7,'#bf7952');line(0,-4,5,-10,'#eed3a5',1);c.restore();return}if(a.moth){const flutter=3+Math.abs(Math.sin(t*13+a.phase))*5;c.shadowColor='#ba90db';c.shadowBlur=8;ellipse(-8,0,9,flutter,'#a37bc2');ellipse(8,0,9,flutter,'#b99bd1');ellipse(-5,3,3,2,'#ddc5ee');ellipse(5,3,3,2,'#ddc5ee');ellipse(0,0,3,8,'#554060');c.shadowBlur=0;c.globalAlpha=.5;c.fillStyle='#dac3ef';c.font='12px sans-serif';c.fillText('z',-Math.sign(a.vx)*22,-10+Math.sin(t)*3);c.restore();return}if(a.dragon){drawDragonfly(a);c.restore();return}if(a.gold){c.shadowColor='#ffe08b';c.shadowBlur=18}ellipse(-5,-5,7,3+Math.abs(flap),'#e8f6eeaf');ellipse(5,-5,7,3+Math.abs(flap),'#e8f6eeaf');ellipse(0,1,4,6,a.gold?'#ffd46d':'#182e2b');ellipse(1,-2,1,1,'#fff');c.restore()}
// Render at the screen's real pixel density: the scene is laid out in 1200×566 units, but the
// backing store matches the displayed size × devicePixelRatio so curves and thin shapes (like the
// tongue) stay smooth instead of being upscaled into visible pixels.
function fitCanvas(){const k=Math.max(1,Math.min(3,(canvas.clientWidth||1200)*(window.devicePixelRatio||1)/1200)),w=Math.round(1200*k),h=Math.round(566*k);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}c.setTransform(w/1200,0,0,h/566,0,0)}
function draw(){fitCanvas();background();nightShade();for(const a of flies)if(!a.biting&&!a.meal)drawBug(a);frogs.forEach(drawFrog);drawFlowerLilies();for(const f of frogs)if(f.reject){const mouth=mouthPosition(f);drawBug({...f.reject.bug,x:mouth.x+f.dir*6,y:mouth.y,catchScale:.7})}for(const a of flies)if(a.biting||a.meal)drawBug(a);for(const p of particles){c.globalAlpha=Math.min(1,p.life);if(p.text){c.font='bold 24px sans-serif';c.fillStyle=p.color;c.fillText(p.text,p.x,p.y)}else ellipse(p.x,p.y,(p.dust?10:3)*p.life,(p.dust?7:3)*p.life,p.color);c.globalAlpha=1}drawPredators();drawWeather();drawFinale()}
$('skip-finale').onclick=skipFinale;canvas.addEventListener('pointerdown',skipFinale);
$('mode').onchange=()=>{const local=$('mode').value==='duo';$('difficulty').hidden=local;$('difficulty-label').hidden=local};
$('start').onclick=()=>{duo=$('mode').value==='duo';difficulty=$('difficulty').value;finale=null;$('skip-finale').hidden=true;$('overlay').classList.remove('finale');$('results').hidden=true;$('record').hidden=true;$('pause').disabled=false;reset();state='playing';pondAudio.setEnabled(sound);$('overlay').style.display='none';$('rival').textContent=duo?'Player 2':'CPU';$('result-rival').textContent=duo?'Player 2':'CPU';$('status').textContent='●  LIVE · GOLD +3 · DRAGONFLIES +10';$('pause').textContent='Pause'};
function pause(){if(!['playing','paused'].includes(state))return;state=state==='playing'?'paused':'playing';pondAudio.setEnabled(sound&&state==='playing');$('pause').textContent=state==='paused'?'Resume':'Pause';$('status').textContent=state==='paused'?'●  TAKING A BREATHER':'●  LIVE · GOLD +3 · DRAGONFLIES +10'}$('pause').onclick=pause;$('sound').onclick=()=>{sound=!sound;$('sound').textContent=sound?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(sound));pondAudio.setEnabled(sound&&state!=='paused')};
window.addEventListener('keydown',e=>{if(state==='finishing'&&!e.repeat&&['Enter','Space'].includes(e.code)){e.preventDefault();skipFinale();return}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyW','KeyA','KeyS','KeyD','KeyF'].includes(e.code)){e.preventDefault();keys.add(e.code)}if(e.code==='Escape'&&!e.repeat)pause()});window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();if(state==='playing')pause()});document.querySelectorAll('[data-key]').forEach(b=>{b.addEventListener('pointerdown',e=>{e.preventDefault();keys.add(b.dataset.key);b.setPointerCapture(e.pointerId)});for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>keys.delete(b.dataset.key))});reset();let last=performance.now();window.resetModernPond=reset;function frame(now){if(window.ClassicPond?.active){last=now;requestAnimationFrame(frame);return}update(Math.min((now-last)/1000,.033));last=now;draw();requestAnimationFrame(frame)}requestAnimationFrame(frame);
