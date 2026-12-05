'use strict';
// One predator at a time. Every strike is fixed in place and clearly telegraphed.
let predator=null,predatorWait=18,lastPredator=null,predatorBag=[];
function resetPredators(){predator=null;lastPredator=null;predatorBag=[];predatorWait=rand(8,16);$('predator-note').hidden=true}
function predatorEligible(f,kind){return !f.predatorEscape&&!f.tugging&&(f.safety||0)<=0&&(kind==='heron'?!f.recovery&&!f.eliminated&&f.y>=240&&f.y<=465:f.drowsy<=0&&!!f.recovery&&!f.recovery.climb&&f.recovery.time>.5)}
function startPredator(kind,target=null){
 const side=Math.random()<.5?-1:1;lastPredator=kind;
 predator={kind,target,x:target?.x||600,age:0,warning:kind==='heron'||!target?Infinity:rand(.35,.55),struck:false,side,walkX:side<0?-180:1380,walkDistance:0,speed:rand(45,60),alertAt:null,recheck:0,attempts:0,givingUp:false,cruise:kind==='gator'&&!target,swimX:side<0?-170:1370,approachFrom:null};
 $('predator-note').hidden=false;$('predator-note').textContent=kind==='heron'?'A heron is wading through the pond…':target?'⚠ Gator wake! Swim clear or climb onto a lily!':'A gator is cruising through the pond…';
 if(kind==='gator'&&target)pondAudio.play('warning',target.x);
}
function advanceHeron(p,dt,hunt=true){
 p.turnRest=Math.max(0,(p.turnRest||0)-dt);
 if(p.turning){
  p.turning.age+=dt;
  if(p.turning.age>=.4){p.side=p.turning.side;p.turning=null;p.turnRest=2.2}
  return;
 }
 const walking=!Number.isFinite(p.warning)||p.age>p.warning+2;
 const frontPrey=frogs.some(f=>predatorEligible(f,'heron')&&Math.abs(f.x-(p.walkX-p.side*140))<75);
 if(hunt&&!p.givingUp&&!frontPrey&&walking&&p.turnRest===0&&p.walkX>25&&p.walkX<1175){
  // Look over the shoulder, not only at the point in front of the beak.
  const behind=frogs.filter(f=>predatorEligible(f,'heron')&&(f.x-p.walkX)*(-p.side)<-45&&Math.abs(f.x-p.walkX)<210).sort((a,b)=>Math.abs(a.x-p.walkX)-Math.abs(b.x-p.walkX))[0];
  if(behind){p.turning={age:0,side:-p.side};$('predator-note').textContent='The heron turns toward a frog…';return}
 }
 if(walking){const distance=p.speed*dt;p.walkX+=-p.side*distance;p.walkDistance+=distance;}
 p.recheck=Math.max(0,p.recheck-dt);
 if(!hunt)return;
 const reachX=p.walkX-p.side*140;
 if(!p.givingUp&&!Number.isFinite(p.warning)&&p.recheck===0&&p.walkX>20&&p.walkX<1180){
  const nearby=frogs.filter(f=>predatorEligible(f,'heron')&&Math.abs(f.x-reachX)<55).sort((a,b)=>Math.abs(a.x-reachX)-Math.abs(b.x-reachX));
  if(nearby.length){p.target=nearby[0];p.x=reachX;p.alertAt=p.age;p.warning=p.age+rand(.3,.45);p.struck=false;p.hitApplied=false;$('predator-note').textContent='⚠ The heron spots a frog! Jump clear or swim!';pondAudio.play('warning',p.x)}
 }
 if(Number.isFinite(p.warning)&&!p.struck&&p.age>=p.warning&&!frogs.some(f=>predatorEligible(f,'heron')&&Math.abs(f.x-p.x)<66)){
  p.warning=Infinity;p.target=null;p.alertAt=null;p.recheck=.25;p.turnRest=Math.max(p.turnRest||0,1.2);$('predator-note').textContent='The heron looks for its prey…';
 }
 if(p.hitApplied&&p.age>p.warning+2){p.warning=Infinity;p.struck=false;p.hitApplied=false;p.alertAt=null;p.recheck=.3;if(p.attempts>=3){p.givingUp=true;p.turning=null;$('predator-note').textContent='The heron gives up and moves on…';}}
}
function advanceGator(p,dt){
 if(p.cruise){
  p.swimX+=-p.side*75*dt;const snout=p.swimX-p.side*90;
  const prey=frogs.filter(f=>predatorEligible(f,'gator')&&Math.abs(f.x-snout)<100)[0];
  if(prey&&p.swimX>0&&p.swimX<1200){p.target=prey;p.x=prey.x;p.approachFrom=p.swimX;p.alertAt=p.age;p.warning=p.age+rand(.35,.55);p.cruise=false;p.struck=false;p.hitApplied=false;$('predator-note').textContent='⚠ Gator wake! Swim clear or climb onto a lily!';pondAudio.play('warning',p.x)}
 }else if(p.hitApplied&&p.age>p.warning+1.8){p.swimX=gatorPose(p).x;p.cruise=true;p.warning=Infinity;p.struck=false;p.hitApplied=false;$('predator-note').textContent='The gator keeps swimming…'}
}
function clearPredator(){predator=null;predatorWait=rand(6,11);$('predator-note').hidden=true}
function updatePredators(dt){
 for(const f of frogs)f.safety=Math.max(0,(f.safety||0)-dt);
 if(!predator){
  predatorWait-=dt;if(predatorWait<=0&&remaining>9){
   if(!predatorBag.length){const heronChance=.85-.7*sunsetProgress();predatorBag=Math.random()<heronChance?['heron','gator']:['gator','heron'];}
   const kind=predatorBag.shift();
   startPredator(kind);
  }return;
 }
 const p=predator;p.age+=dt;if(p.kind==='heron')advanceHeron(p,dt);else advanceGator(p,dt);
 if(!p.struck&&p.age>=p.warning){if(p.kind==='heron'){const prey=frogs.filter(f=>predatorEligible(f,'heron')&&Math.abs(f.x-p.x)<66).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];p.strikeY=prey?Math.max(240,Math.min(465,prey.y+prey.vy*.09)):414;}p.struck=true;if(p.kind==='heron')p.attempts++;$('predator-note').textContent=p.kind==='heron'?'The heron strikes!':'SNAP!'}
 if(!p.hitApplied&&p.age>=p.warning+(p.kind==='heron'?.09:.1)){p.hitApplied=true;
  for(const f of frogs){const vulnerable=p.kind==='heron'?!f.recovery&&f.y>=240&&f.y<=465&&Math.abs(f.y-(p.strikeY||414))<55:!!f.recovery&&!f.recovery.climb;
   if(vulnerable&&!f.predatorEscape&&(f.safety||0)<=0&&Math.abs(f.x-p.x)<66){
    const pad=f.pad||pads.find(pad=>Math.abs(f.x-pad.x)<pad.r);let goalX=f.x;if(p.kind==='heron'&&pad){const side=pad===pads[0]?1:pad===pads[2]?-1:(f.x<pad.x?-1:1);goalX=pad.x+side*(pad.r+25)}
    f.predatorEscape={age:0,x:f.x,y:f.y,goalX,kind:p.kind};f.recovery=null;f.ground=false;f.pad=null;f.vx=0;f.vy=0;f.drive=0;f.kick=0;f.tongue=0;f.target=null;f.brace=false;f.brain=null;f.safety=7;
    burst(f.x,f.y-25,'#ffe2a4','CAUGHT!');pondAudio.play('splash',f.x);finish({loser:frogs.indexOf(f),reason:p.kind});return;
   }
  }
 }
 if(p.kind==='heron'){if(p.walkX<-230||p.walkX>1430)clearPredator()}
 else {const x=gatorPose(p).x;if(x<-650||x>1850)clearPredator()}
}
function updatePredatorEscape(f,dt){
 const e=f.predatorEscape;e.age+=dt;
 if(e.kind==='heron'){
  const p=predator;if(!p){f.eliminated=true;f.predatorEscape=null;return}
  const pose=heronStalkPose(p),grab=Math.min(1,e.age/.08),swallow=Math.max(0,Math.min(1,(e.age-.25)/.6));
  const beakX=pose.x+pose.dir*(pose.headX+(24-swallow*22)*Math.cos(pose.headAngle))*2,beakY=pose.footY-184+(pose.headY+(24-swallow*22)*Math.sin(pose.headAngle))*2;
  f.x=e.x+(beakX-e.x)*grab;f.y=e.y+(beakY-e.y)*grab;f.eatenScale=1-swallow;f.vy=0;f.airTime=.4;
  if(e.age>=.9){f.eliminated=true;f.predatorEscape=null}return;
 }
 const p=predator;if(!p){f.eliminated=true;f.predatorEscape=null;return}
 const pose=gatorPose(p),grab=Math.min(1,e.age/.16),swallow=Math.max(0,Math.min(1,(e.age-.12)/.7));
 const mouthX=pose.x+pose.dir*(40-22*swallow)*2,mouthY=pose.y+4;
 f.x=e.x+(mouthX-e.x)*grab;f.y=e.y+(mouthY-e.y)*grab;f.eatenScale=1-swallow;f.vy=0;f.airTime=.4;
 if(e.age>=.9){f.predatorEscape=null;f.eliminated=true}

}
function predatorCpuControls(f){
 const p=predator;
 if(!p||p.kind!=='heron'||p.givingUp||f.recovery){f.heronEvade=null;return null}
 const safeDistance=difficulty==='hard'?225:185;
 if(f.heronEvade?.event===p){
  if(Math.abs(f.x-f.heronEvade.spot)<safeDistance)return {left:f.heronEvade.direction<0,right:f.heronEvade.direction>0,jump:true,fire:false,brace:false};
  f.heronEvade=null;
 }
 // Normal and Hard watch the bird's approach, not just the last-moment warning.
 const watchSide=p.turning?.side??p.side,reachX=Number.isFinite(p.warning)?p.x:p.walkX-watchSide*140;
 const awareness=difficulty==='hard'?185:120;
 const proactive=difficulty!=='easy'&&!p.struck&&Math.abs(f.x-reachX)<awareness&&Math.abs(f.x-p.walkX)<(difficulty==='hard'?350:285);
 if(!proactive){
  if(p.alertAt===null||p.struck||Math.abs(f.x-p.x)>110)return null;
  const response=difficulty==='easy'?.32:difficulty==='hard'?.025:.07;
  if(p.age-p.alertAt<response)return null;
 }
 let direction=Math.sign(f.x-reachX)||-watchSide;
 // Continue off the pad into safe water instead of reversing toward the beak.
 f.heronEvade={event:p,direction,spot:reachX};
 return {left:direction<0,right:direction>0,jump:true,fire:false,brace:false};
}
function heronStalkPose(p){
 const strike=Math.max(0,p.age-p.warning);
 const smooth=u=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u)};
 const windup=!p.struck?smooth((p.age-p.warning+.3)/.3):Math.max(0,1-strike/.09);
 // Explosive 90 ms thrust, a short grip, then a much slower recoil.
 const stab=!p.struck?0:strike<.09?(strike/.09)**2:strike<.16?1:1-smooth((strike-.16)/.65);
 const impactHeadY=((p.strikeY||414)-301)/2-34*Math.sin(.6);
 const headX=30+14*stab-12*windup*(1-stab),headY=-45+(impactHeadY+45)*stab-4*windup*(1-stab),headAngle=stab*.6;
 const walking=(!Number.isFinite(p.warning)||p.age>p.warning+2)&&!p.turning,dir=-p.side;
 const turn=p.turning?Math.min(1,p.turning.age/.4):0,facing=p.turning?dir*Math.cos(turn*Math.PI):dir;
 return {x:p.walkX,footY:485,dir,facing,headX,headY,headAngle,stab,progress:walking?0:1,strike,walking,travelled:p.walkDistance};
}
function heronFoot(travelled,side){
 const phase=(travelled/(48/.7)+(side===1?.5:0))%1;
 if(phase<.7)return {x:12-24*phase/.7,lift:0};
 const u=(phase-.7)/.3,ease=u*u*(3-2*u);return {x:-12+24*ease,lift:Math.sin(Math.PI*u)*15};
}
function drawTurningHeron(p,pose){
 const u=Math.min(1,p.turning.age/.4),angle=u*Math.PI,yaw=pose.dir*Math.cos(angle),front=Math.sin(angle);
 c.save();c.beginPath();c.rect(0,0,1200,457);c.clip();c.translate(pose.x,pose.footY-184);c.scale(2,2);
 // Project separate rounded parts through the turn; never flatten the whole bird.
 for(const side of [-1,1]){
  const hipX=side*(6+front*4),shuffle=Math.sin(angle*2+side)*front*5,footX=hipX+shuffle,hockX=hipX-yaw*12+side*front*3;
  line(hipX,8,hockX,51,'#9a9b74',3);ellipse(hockX,51,2,2.5,'#b6ad80');line(hockX,51,footX,92,'#b2a57a',2.5);
  line(footX,92,footX+yaw*12+side*front*5,94,'#c1ad7d',2);
 }
 // Compact folded wings stay close to the narrow chest throughout the turn.
 const farX=-9*front-7*yaw,nearX=9*front-7*yaw;
 ellipse(farX,-4,7+front,8,'#52788d');
 const body=c.createLinearGradient(-25,-10,25,15);body.addColorStop(0,'#648797');body.addColorStop(.45,'#c2d2d6');body.addColorStop(1,'#6d8e9e');ellipse(-3*yaw,-1,31-front*12,18,body);
 ellipse(12*yaw,1,12+front*2,15,'#dbe3da');
 // Breast feathering follows the chest's curve.
 for(let i=-2;i<=2;i++)line(i*3+6*yaw,5,i*3+5*yaw,11+Math.abs(i),'#adbfc06b',1);
 const shoulder=c.createLinearGradient(nearX-12,-15,nearX+12,18);shoulder.addColorStop(0,'#a7bec7');shoulder.addColorStop(1,'#52778b');
 ellipse(nearX,-4,7+front,8,shoulder);for(let i=0;i<4;i++){c.strokeStyle='#c5d3d37f';c.lineWidth=1;c.beginPath();c.moveTo(nearX-5+i*3,-9);c.quadraticCurveTo(nearX+5,-3,nearX-4+i*2,3);c.stroke()}
 const headX=pose.headX*yaw,headY=pose.headY;
 c.strokeStyle='#dbe5df';c.lineWidth=12;c.beginPath();c.moveTo(12*yaw,4);c.bezierCurveTo(30*yaw+front*4,-10,8*yaw-front*3,-30,headX,headY);c.stroke();
 c.strokeStyle='#aac2c7';c.lineWidth=2;c.beginPath();c.moveTo(15*yaw-3,4);c.quadraticCurveTo(8*yaw-4,-25,headX-4,headY+2);c.stroke();
 ellipse(headX,headY,13-front*2,9,'#dfe7df');
 c.fillStyle='#2d5167';c.beginPath();c.ellipse(headX-2*yaw,headY-4,12-front*2,5,0,Math.PI,Math.PI*2);c.fill();
 for(const side of [-1,1]){const visibility=side===1?1:front;c.globalAlpha=visibility;const eyeX=headX+4*yaw+side*front*6;ellipse(eyeX,headY-1,2.5,3,'#eacd7d');ellipse(eyeX+yaw*.5,headY-1,1.2,2,'#203440')}c.globalAlpha=1;
 // The beak foreshortens to a visible frontal wedge, rather than collapsing.
 c.fillStyle='#e2b268';c.beginPath();c.moveTo(headX+yaw*10-front*4,headY-2);c.lineTo(headX+yaw*34,headY+2+front*9);c.lineTo(headX+yaw*10+front*4,headY+4);c.closePath();c.fill();line(headX+yaw*11,headY+1,headX+yaw*32,headY+2+front*8,'#9f7847',.8);
 c.restore();
}
function drawStalkingHeron(p){
 const pose=heronStalkPose(p),{x,footY,dir,headX,headY,headAngle,stab,progress,strike,walking,travelled}=pose;
 if(p.turning){drawTurningHeron(p,pose);return}
 const weightShift=walking?Math.sin(travelled/(48/.7)*Math.PI*4)*.8:Math.sin(p.age*1.6)*.3;
 c.save();c.beginPath();c.rect(0,0,1200,457);c.clip();c.translate(x,footY-184);c.scale(dir*2,2);
 // Feet stay fixed during stance, then lift forward. Two-segment IK flexes the hock.
 for(const side of [-1,1]){
  const step=walking?heronFoot(travelled,side):{x:side*4,lift:0},hipX=side*6,hipY=8+weightShift,footX=hipX+step.x,footY=92-step.lift;
  const dx=footX-hipX,dy=footY-hipY,d=Math.min(87.8,Math.hypot(dx,dy)),along=(45*45-43*43+d*d)/(2*d),bend=Math.sqrt(Math.max(0,45*45-along*along));
  const hockX=hipX+dx/d*along-dy/d*bend,hockY=hipY+dy/d*along+dx/d*bend;
  line(hipX,hipY,hockX,hockY,'#9a9b74',3);ellipse(hockX,hockY,2,2.5,'#b6ad80');line(hockX,hockY,footX,footY,'#b2a57a',2.5);
  line(footX,footY,footX+14,footY+1,'#c1ad7d',2);line(footX+5,footY,footX-7,footY+3,'#a6956e',1.5);
 }
 c.translate(0,weightShift);
 c.save();c.scale(1.25,1.2);
 // Sleek horizontal body; the long closed wing tapers along the flank.
 c.fillStyle='#496a7c';c.beginPath();c.moveTo(-17,-7);c.lineTo(-44,5);c.lineTo(-23,7);c.closePath();c.fill();
 ellipse(-4,-1,27,13,'#9bb4bf');ellipse(12,1,10,12,'#d3dfdc');
 const folded=c.createLinearGradient(-15,-12,-4,12);folded.addColorStop(0,'#9bb3be');folded.addColorStop(1,'#56798d');
 c.fillStyle=folded;c.beginPath();c.moveTo(-14,-11);c.bezierCurveTo(0,-13,12,-9,10,-5);c.quadraticCurveTo(0,1,-28,3);c.quadraticCurveTo(-22,-4,-14,-11);c.fill();
 for(let i=0;i<5;i++){c.strokeStyle=i%2?'#bacbd0':'#5c7d90';c.lineWidth=1;c.beginPath();c.moveTo(-9+i*3,-9+i*.5);c.quadraticCurveTo(2+i,-5,-25+i*5,1-i*.3);c.stroke()}
 c.restore();
 // The S-neck coils back, then straightens into a diagonal spear thrust.
 c.strokeStyle='#dbe5df';c.lineWidth=12;c.beginPath();c.moveTo(15,3);
 c.bezierCurveTo(35-10*stab,-12+18*stab,10*(1-stab)+headX*.55*stab,-32*(1-stab)+headY*.55*stab,headX-8,headY);c.quadraticCurveTo(headX-3,headY-1,headX,headY);c.stroke();
 c.strokeStyle='#a8bec3';c.lineWidth=2;c.beginPath();c.moveTo(18,4);c.bezierCurveTo(31-6*stab,-2+15*stab,16*(1-stab)+headX*.5*stab,-24*(1-stab)+headY*.5*stab,headX-6,headY+3);c.stroke();
 c.save();c.translate(headX,headY);c.rotate(headAngle);
 ellipse(0,0,13,8,'#e0e8df');c.fillStyle='#294e64';c.beginPath();c.moveTo(-12,-4);c.quadraticCurveTo(-1,-14,10,-5);c.lineTo(-5,-4);c.lineTo(-23,-13);c.lineTo(-9,0);c.fill();
 const gape=p.struck&&strike>.07&&strike<.7?Math.max(0,Math.sin((strike-.07)/.63*Math.PI))*5:0;
 c.fillStyle='#e3b469';c.beginPath();c.moveTo(11,-3);c.lineTo(34,2-gape);c.lineTo(11,2);c.fill();
 c.fillStyle='#b88a4b';c.beginPath();c.moveTo(11,2);c.lineTo(33,3+gape);c.lineTo(11,5);c.fill();
 ellipse(4,-2,3,3,'#eacd7d');ellipse(5,-2,1.5,2,'#182e39');ellipse(5,-3,.7,.7,'#fff');c.restore();
 // A small travelling throat bulge makes the swallow readable without gore.
 if(p.hitApplied&&finale?.reason==='heron'&&strike>.55&&strike<1.2){const u=(strike-.55)/.65;ellipse(33-u*13,headY*(1-u),7+Math.sin(u*Math.PI)*3,7,'#dbe5df')}
 c.restore();
}
function gatorPose(p){
 if(p.cruise)return {x:p.swimX,y:515+Math.sin(p.age*2)*.8,dir:-p.side,snap:.025,strike:0};
 const approach=Math.min(1,(p.age-(p.alertAt||0))/(p.warning-(p.alertAt||0))),strike=Math.max(0,p.age-p.warning),lunge=p.struck?Math.min(1,strike/.1):0,departure=Math.max(0,strike-1.6)*85;
 const snap=!p.struck?.04:strike<.1?.04+.96*(strike/.1):strike<.23?1-(strike-.1)/.13:Math.max(0,Math.sin((strike-.23)*17))*.15*Math.max(0,1-(strike-.23)/1.1);
 const approachX=p.approachFrom===null?p.x+p.side*(170+(1-approach)*220):p.approachFrom+(p.x+p.side*120-p.approachFrom)*approach;
 return {x:approachX-p.side*(lunge*(p.approachFrom===null?80:30)+departure),y:515-snap*45,dir:-p.side,snap,strike};
}
// Alligator in profile, facing +x in local units (scaled 2x). The pond surface sits at scene y 525;
// everything below it is tinted by murky water so only the back, eyes and nostrils show while cruising.
function drawGator(x,y,side,snap,swimTime=0){
 const wl=(525-y)/2,sw=swimTime*3.4,hinge=[-4,2],upA=-snap*.38,loA=snap*.22;
 const wave=X=>X>-60?0:Math.sin(sw-(X+60)*.03)*Math.pow((-60-X)/240,1.4)*9;
 const half=X=>X>-150?13+5.5*Math.sin(Math.PI*(X+150)/150):.8+11.2*Math.pow((X+300)/150,.9);
 const top=X=>wave(X)-half(X)*.7,bot=X=>wave(X)+half(X)*1.2+(X>-40?(X+40)/40*5:0);
 const pivot=a=>{c.translate(-8,0);c.scale(1.12,1.38);c.translate(8,0);c.translate(...hinge);c.rotate(a);c.translate(-hinge[0],-hinge[1])};
 const bodyPath=()=>{c.beginPath();c.moveTo(-300,wave(-300));for(let X=-296;X<=0;X+=4)c.lineTo(X,top(X));c.lineTo(4,-6);c.lineTo(6,19);for(let X=0;X>=-300;X-=4)c.lineTo(X,bot(X));c.closePath()};
 const upperPath=()=>{c.beginPath();c.moveTo(-16,-6);c.bezierCurveTo(-10,-13,-2,-16,4,-17);c.quadraticCurveTo(11,-18,13,-12);c.bezierCurveTo(30,-11,52,-10,62,-10);c.quadraticCurveTo(66,-13,69,-10);c.quadraticCurveTo(76,-7,74,-2);c.quadraticCurveTo(73,1,68,1);c.bezierCurveTo(48,0,30,3,12,1);c.quadraticCurveTo(2,0,-4,2);c.lineTo(-12,6);c.closePath()};
 const lowerPath=()=>{c.beginPath();c.moveTo(-10,0);c.lineTo(70,.5);c.quadraticCurveTo(76,3,70,6);c.bezierCurveTo(45,8,15,13,-4,13);c.quadraticCurveTo(-14,11,-10,0);c.closePath()};
 const tooth=(X,Y,h,down)=>{c.beginPath();c.moveTo(X-1.3,Y);c.quadraticCurveTo(X-.4,Y+(down?h*.7:-h*.7),X+.2,Y+(down?h:-h));c.quadraticCurveTo(X+.6,Y+(down?h*.5:-h*.5),X+1.3,Y);c.closePath();c.fill()};
 c.save();c.translate(x,y);c.scale(side*2,2);

 // Legs held against the body while swimming, deep enough to read only as dark shapes.
 c.lineCap='round';c.lineJoin='round';
 for(const [hip,knee,foot,w,far] of [[[-120,8],[-134,20],[-160,25],7,1],[[-24,8],[-36,19],[-52,22],5.5,1],[[-128,10],[-144,23],[-170,27],8,0],[[-30,10],[-42,21],[-58,25],6,0]]){
  c.strokeStyle=far?'#1d3530':'#24403a';c.lineWidth=w;c.beginPath();c.moveTo(...hip);c.lineTo(...knee);c.lineTo(...foot);c.stroke();
  c.lineWidth=1.4;for(let j=-1;j<=1;j++){c.beginPath();c.moveTo(...foot);c.lineTo(foot[0]-6,foot[1]+j*2.5);c.stroke()}
 }

 // Torso and tail: dark olive on top, a little lighter on the flanks.
 let g=c.createLinearGradient(0,-14,0,22);g.addColorStop(0,'#4a5236');g.addColorStop(.35,'#3a4330');g.addColorStop(.7,'#2f3a2a');g.addColorStop(1,'#26332a');
 bodyPath();c.fillStyle=g;c.fill();
 c.save();bodyPath();c.clip();
 // Rows of rectangular flank scales and transverse rings around the tail.
 c.strokeStyle='rgba(18,24,14,.13)';c.lineWidth=.5;
 for(let j=0;j<4;j++)for(let X=-146+j*3;X<-10;X+=6.5){const Y=top(X)+4+j*3.6;c.beginPath();c.rect(X,Y,5,2.8);c.stroke()}
 for(let X=-152;X>-296;X-=7){c.beginPath();c.moveTo(X,top(X));c.quadraticCurveTo(X+1.5,wave(X),X,bot(X));c.stroke()}
 // A wet sheen along the spine.
 c.strokeStyle='rgba(176,184,132,.22)';c.lineWidth=1.6;c.beginPath();for(let X=-280;X<=-4;X+=4)c.lineTo(X,top(X)+1.2);c.stroke();
 c.restore();

 // Bony scutes: two rows of keeled bumps down the back, merging into a single tail crest.
 for(let X=-150;X>-292;X-=6.8){const k=(X+150)/-142,s=3.2-2*k,Y=top(X)+.8;
  for(const [dx,dy,col] of (X>-215?[[3.2,1.1,'#262c1d'],[0,0,'#30382440']]:[[0,0,'#262c1d']])){c.fillStyle=col.length>7?'#2b3221':col;c.beginPath();c.moveTo(X+dx-s,Y+dy+1);c.quadraticCurveTo(X+dx-s*.2,Y+dy-s*1.3,X+dx+s,Y+dy+1);c.closePath();c.fill();c.strokeStyle='rgba(150,158,110,.5)';c.lineWidth=.5;c.beginPath();c.moveTo(X+dx-s*.8,Y+dy+.4);c.quadraticCurveTo(X+dx-s*.3,Y+dy-s*.9,X+dx+s*.2,Y+dy-s*.5);c.stroke()}
 }
 for(let X=-148;X<-14;X+=8.5)for(const [dy,shade] of [[2.4,'#283020'],[0,'#2d3523']]){const Y=top(X)+.8+dy;c.fillStyle=shade;c.beginPath();c.moveTo(X-3,Y+1.2);c.quadraticCurveTo(X,Y-3.2,X+3,Y+1.2);c.closePath();c.fill();c.strokeStyle='rgba(150,158,110,.45)';c.lineWidth=.5;c.beginPath();c.moveTo(X-2.4,Y);c.quadraticCurveTo(X,Y-3,X+1.6,Y-.8);c.stroke()}

 // Mouth interior: pale flesh darkening into the throat, only while the jaws are apart.
 if(snap>.04){c.save();c.translate(-8,0);c.scale(1.12,1.38);c.translate(8,0);const rot=(p,a)=>{const dx=p[0]-hinge[0],dy=p[1]-hinge[1];return [hinge[0]+dx*Math.cos(a)-dy*Math.sin(a),hinge[1]+dx*Math.sin(a)+dy*Math.cos(a)]};
  const u=[[36,1.2],[22,1.5],[8,1.5]].map(p=>rot(p,upA)),l=[[8,1],[22,.8],[36,.8]].map(p=>rot(p,loA)),tip=[rot([40,1],upA),rot([40,1],loA)];
  g=c.createLinearGradient(-4,0,68,0);g.addColorStop(0,'#3e2420');g.addColorStop(.3,'#8f5c50');g.addColorStop(1,'#c9a888');
  c.fillStyle=g;c.beginPath();c.moveTo(...hinge);for(const p of [...u].reverse())c.lineTo(...p);c.quadraticCurveTo((tip[0][0]+tip[1][0])/2-24,(tip[0][1]+tip[1][1])/2,l[2][0],l[2][1]);c.lineTo(...l[1]);c.lineTo(...l[0]);c.closePath();c.fill();
  c.fillStyle='rgba(150,90,80,.55)';c.beginPath();const tl=rot([6,1.5],loA),tt=rot([26,1],loA);c.ellipse((tl[0]+tt[0])/2,(tl[1]+tt[1])/2-1,9,1.8,loA,0,Math.PI*2);c.fill();c.restore()}

 // Lower jaw: cream underneath, its teeth hidden inside the upper jaw when shut.
 c.save();pivot(loA);
 c.fillStyle='#ece3c0';for(const [X,h] of [[8,2.5],[15,3],[22,3.6],[29,3],[36,3.4],[43,2.8],[50,3.2],[57,2.6],[64,2.4]])tooth(X,.6,h,false);
 g=c.createLinearGradient(0,0,0,13);g.addColorStop(0,'#3d4631');g.addColorStop(.45,'#5d6243');g.addColorStop(1,'#cfc79c');lowerPath();c.fillStyle=g;c.fill();
 g=c.createLinearGradient(-14,0,18,0);g.addColorStop(0,'#2f3a2a');g.addColorStop(.45,'rgba(47,58,42,.75)');g.addColorStop(1,'rgba(47,58,42,0)');lowerPath();c.fillStyle=g;c.fill();
 c.fillStyle='rgba(20,24,14,.45)';for(let X=10;X<66;X+=4.3)c.fillRect(X,3+Math.sin(X)*.4,.8,.8);
 c.restore();

 // Upper jaw and skull: long flat snout, a nostril bump at the tip, raised eye with a heavy lid.
 c.save();pivot(upA);
 c.fillStyle='#efe6c4';for(const [X,h] of [[6,2.4],[11,3],[17,3.8],[23,3.2],[29,4.4],[35,3.4],[41,3.8],[47,3],[53,3.4],[59,2.8],[64,3.4],[68,2.4]])tooth(X,X<60?1.2-((X-6)/54)*.8+Math.sin(X*.3)*.25:.7,h,true);
 g=c.createLinearGradient(0,-18,0,3);g.addColorStop(0,'#5a6240');g.addColorStop(.45,'#414a32');g.addColorStop(1,'#323c29');upperPath();c.fillStyle=g;c.fill();
 c.save();upperPath();c.clip();
 c.strokeStyle='rgba(180,186,136,.28)';c.lineWidth=1.3;c.beginPath();c.moveTo(13,-11.3);c.bezierCurveTo(30,-10.3,52,-9.3,62,-9.3);c.stroke();
 c.fillStyle='rgba(18,22,12,.4)';for(let X=14;X<68;X+=3.6)for(const Y of [-6,-2.2])c.fillRect(X+(Y>-3?1.6:0),Y+Math.sin(X*.7)*.5,.7,.7);
 g=c.createRadialGradient(-6,-4,1,-6,-4,14);g.addColorStop(0,'rgba(20,26,16,.0)');g.addColorStop(1,'rgba(20,26,16,.0)');
 c.strokeStyle='rgba(20,24,14,.5)';c.lineWidth=.9;c.beginPath();c.moveTo(68,1);c.bezierCurveTo(48,0,30,3,12,1);c.quadraticCurveTo(2,0,-4,2);c.stroke();
 c.restore();
 // Eye: a raised orbit, gold-green iris, vertical slit and a heavy upper lid.
 g=c.createRadialGradient(6,-16,1,6,-14,7);g.addColorStop(0,'#59623f');g.addColorStop(1,'#353e2a');c.fillStyle=g;c.beginPath();c.ellipse(6,-14,6.4,4.8,0,0,Math.PI*2);c.fill();
 g=c.createRadialGradient(7.4,-14,0,7.4,-14,3.6);g.addColorStop(0,'#e3cf6a');g.addColorStop(.7,'#a99632');g.addColorStop(1,'#5e5418');c.fillStyle=g;c.beginPath();c.ellipse(7.4,-14,3.6,2.6,0,0,Math.PI*2);c.fill();
 c.fillStyle='#0b0d08';c.beginPath();c.ellipse(7.6,-14,.7,2.4,0,0,Math.PI*2);c.fill();
 c.fillStyle='rgba(255,250,220,.85)';c.beginPath();c.arc(8.8,-15,.6,0,Math.PI*2);c.fill();
 c.fillStyle='#2e3624';c.beginPath();c.moveTo(1,-14);c.quadraticCurveTo(7,-19.6,13.4,-14.4);c.quadraticCurveTo(7.4,-16.4,1,-14);c.fill();
 c.fillStyle='rgba(20,24,14,.8)';c.beginPath();c.ellipse(68.4,-10.6,1.7,.9,-.2,0,Math.PI*2);c.fill();
 c.strokeStyle='rgba(20,24,14,.55)';c.lineWidth=.9;c.beginPath();c.moveTo(-2,-12);c.lineTo(-8,-9.6);c.stroke();
 c.restore();

 // Murky water hides everything below the surface, deeper parts more than shallow ones.
 c.save();c.beginPath();c.rect(-320,wl,420,80);c.clip();
 g=c.createLinearGradient(0,wl,0,wl+26);g.addColorStop(0,'rgba(34,74,66,.5)');g.addColorStop(1,'rgba(26,62,58,.92)');c.fillStyle=g;
 bodyPath();c.fill();c.save();pivot(loA);lowerPath();c.fill();c.restore();c.save();pivot(upA);upperPath();c.fill();c.restore();
 c.strokeStyle=g;for(const [hip,knee,foot,w] of [[[-128,10],[-144,23],[-170,27],8],[[-30,10],[-42,21],[-58,25],6],[[-120,8],[-134,20],[-160,25],7],[[-24,8],[-36,19],[-52,22],5.5]]){c.lineWidth=w;c.beginPath();c.moveTo(...hip);c.lineTo(...knee);c.lineTo(...foot);c.stroke()}
 c.restore();
 // Surface: bright crescents where the snout and back break the water, plus thin glints.
 c.strokeStyle='rgba(190,222,200,.55)';c.lineWidth=.9;c.lineCap='round';
 for(const [a,b] of [[-246,-180],[-150,-118],[-96,-44],[-20,10],[30,58]]){c.beginPath();c.moveTo(a,wl);c.quadraticCurveTo((a+b)/2,wl+1.4,b,wl);c.stroke()}
 c.strokeStyle='rgba(190,222,200,.3)';c.beginPath();c.moveTo(74,wl+.5);c.quadraticCurveTo(82,wl+2,90,wl+1);c.stroke();
 c.restore();
}
function drawPredators(){
 const p=predator;if(!p)return;c.save();const approach=Math.min(1,p.age/p.warning);
 if(p.kind==='heron'){
  c.globalAlpha=.2;const pose=heronStalkPose(p);ellipse(pose.x,457,48,9,'#07191d');c.strokeStyle='#a8c5b27a';c.lineWidth=1;for(let i=0;i<2;i++){c.beginPath();c.ellipse(pose.x,457,20+i*15+Math.sin(p.age*3)*3,4+i*2,0,0,Math.PI*2);c.stroke()}
  c.globalAlpha=1;drawStalkingHeron(p);
 }else{
  const pose=gatorPose(p),x=pose.x;
  c.globalAlpha=.35;for(let i=0;i<3;i++){c.strokeStyle='#a9cba8';c.lineWidth=1;c.beginPath();c.ellipse(x+p.side*(55+i*22),520,28+i*12,5+i*2,0,0,Math.PI*2);c.stroke()}
  c.globalAlpha=1;drawGator(x,pose.y,pose.dir,pose.snap,p.age);

 }
 c.restore();
}
