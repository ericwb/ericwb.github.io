export const W=1200,H=800,SURFACE=260,GOAL=99,ROWS=[390,446,502,558,614,670],TROPHY_Y=700,TROPHY_WEIGHT=10,TUNA_WEIGHT=8,SNAP=1;
// Trophy fish take turns cruising just above the seabed: a blue marlin and a faster bluefin tuna.
export const TROPHIES=[{kind:'marlin',weight:TROPHY_WEIGHT,length:84,speed:92,first:[18,20]},{kind:'tuna',weight:TUNA_WEIGHT,length:62,speed:124,first:[34,24]}];
export const seabed=x=>751+Math.sin(x*.014)*11+Math.sin(x*.036)*4;
// Mirrored weed beds, one in each angler's water. They slow a hook and add strain to a fight.
export const WEEDS=[{x:372,w:96,top:598},{x:W-468,w:96,top:598}];
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function random(seed=713){let s=seed>>>0;return()=>{s+=0x6d2b79f5;let t=Math.imul(s^s>>>15,1|s);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
export function mouth(f){return {x:f.x+f.dir*f.length*.65,y:f.y-2}}
export function inWeeds(x,y){return WEEDS.some(w=>x>=w.x&&x<=w.x+w.w&&y>=w.top)}
const laneY=f=>f.trophy?TROPHY_Y:ROWS[f.row];
export function createGame({seed=713,mode='cpu',difficulty='normal',precision=false}={}){const rng=random(seed),g={rng,mode,difficulty,precision,state:'playing',time:0,elapsed:0,players:[],fish:[],shark:{x:600,y:325,vx:105,dir:1,turn:4,state:'patrol',age:0,victim:null},serial:0,winner:null,endAge:0,events:[],effects:[],boot:{x:450,y:748,state:'free',owner:null,age:0,side:0,wait:0}};
 for(let id=0;id<2;id++)g.players.push({id,x:id?890:310,y:410,minX:id?642:210,maxX:id?990:558,fish:null,boot:false,serial:0,score:0,caught:0,stolen:0,snapped:0,catches:[],tension:0,cooldown:0,flash:0,reeling:false,vx:0,ai:{wait:0,target:null,noise:0,slack:false},landAge:99});
 for(let row=0;row<6;row++)for(let side=0;side<2;side++){const origin=side?-1:1,weight=row<2?2:row<4?4:6;g.fish.push({id:g.fish.length,row,origin,dir:origin,weight,length:weight===2?28:weight===4?35:43,x:side?850+rng()*220:130+rng()*250,y:ROWS[row],speed:29+rng()*24+row*3,phase:rng()*6.28,state:'free',owner:null,wait:0,age:0,angle:0})}
 // Rare trophy fish cruise just above the seabed, one at a time, entering from either side.
 for(const T of TROPHIES)g.fish.push({id:g.fish.length,row:6,trophy:true,kind:T.kind,origin:1,dir:1,weight:T.weight,length:T.length,x:-70,y:TROPHY_Y,speed:T.speed,phase:rng()*6.28,state:'waiting',owner:null,wait:T.first[0]+rng()*T.first[1],age:0,angle:0});
 // A crab wanders the seabed. It is scenery: hooks pass straight through it.
 g.crab={x:250+rng()*700,dir:rng()<.5?1:-1,pause:0,walk:0,claw:0};
 return g}
function event(g,type,data={}){g.events.push({type,...data})}
function waiting(g,f,delay){f.state='waiting';f.owner=null;f.wait=f.trophy?28+g.rng()*22:delay??(.8+g.rng()*1.3);f.angle=0}
function poseCaught(p,f,t){f.angle=-f.dir*.06+Math.sin(f.age*12+f.phase)*(.025+.055*(f.struggle??0));const dx=-f.dir*f.length*.65,dy=2;f.x=p.x+dx*Math.cos(f.angle)-dy*Math.sin(f.angle);f.y=p.y+dx*Math.sin(f.angle)+dy*Math.cos(f.angle)}
export function hookFish(g,p,f){if(p.fish!==null||p.boot||f.state!=='free')return false;p.fish=f.id;p.serial=++g.serial;p.tension=0;f.state='hooked';f.owner=p.id;f.age=0;f.struggle=0;poseCaught(p,f,g.time);event(g,'hook',{player:p.id,fish:f.id,weight:f.weight,trophy:!!f.trophy});return true}
export function landFish(g,p){if(g.state!=='playing'||p.fish===null)return false;const f=g.fish[p.fish];if(f.state!=='hooked')return false;f.state='landed';f.startX=f.x;f.startY=f.y;f.age=0;p.fish=null;p.tension=0;p.caught++;p.catches.push(f.weight);p.score=Math.min(GOAL,p.score+f.weight);p.flash=1;p.landAge=0;p.cooldown=.4;p.y=SURFACE+35;event(g,'land',{player:p.id,weight:f.weight,trophy:!!f.trophy,kind:f.kind,x:f.x,y:SURFACE});if(p.score>=GOAL){g.winner=p.id;g.state='celebrating';g.endAge=0;event(g,'win',{player:p.id})}return true}
// Too much strain breaks the line: the fish bolts free and the hook resets near the surface.
export function snapLine(g,p){if(p.fish===null)return false;const f=g.fish[p.fish];p.fish=null;p.tension=0;p.snapped++;p.y=SURFACE+40;p.cooldown=.65;f.state='fleeing';f.owner=null;f.age=0;f.angle=0;event(g,'snap',{player:p.id,weight:f.weight,x:f.x,y:f.y});return true}
export function cpuInput(g,p,level=g.difficulty){const cfg={easy:{speed:.58,noise:30,reaction:.6,rest:2.1,slack:.9,resume:.45,greedy:.4},normal:{speed:.86,noise:9,reaction:.22,rest:.8,slack:.74,resume:.3,greedy:.12},hard:{speed:1,noise:3,reaction:.1,rest:0,slack:.62,resume:.22}}[level]??{speed:.86,noise:9,reaction:.22,slack:.74,resume:.3},ai=p.ai;ai.wait-=g.dt??0;
 if(p.boot)return{x:0,y:0,reel:true};
 if(p.fish===null&&p.landAge<(cfg.rest??0))return{x:0,y:0,reel:false};
 if(p.fish!==null){if(ai.fight!==p.serial){ai.fight=p.serial;ai.greedy=g.rng()<(cfg.greedy??0)}if(p.tension>=cfg.slack&&!ai.greedy)ai.slack=true;else if(p.tension<=cfg.resume)ai.slack=false;const danger=p.y<425&&Math.abs(g.shark.x-p.x)<205&&g.shark.state!=='chew',target=danger?(g.shark.x>(p.minX+p.maxX)/2?p.minX+25:p.maxX-25):p.x;return{x:clamp((target-p.x)/25,-1,1)*cfg.speed,y:0,reel:!ai.slack&&(!danger||Math.abs(g.shark.x-p.x)>125)}}
 ai.slack=false;let fish=g.fish.find(f=>f.id===ai.target&&f.state==='free');if(ai.wait<=0||!fish){let best=null,bestScore=Infinity;for(const f of g.fish){if(f.state!=='free'||level==='easy'&&f.row>3)continue;const m=mouth(f),travel=Math.abs(m.y-p.y)/205,forecast=m.x+f.dir*f.speed*Math.min(travel,.85);if(forecast<p.minX-65||forecast>p.maxX+65)continue;const score=Math.abs(forecast-p.x)*.55+Math.abs(m.y-p.y)*.65-f.weight*(level==='easy'?9:35);if(score<bestScore){best=f;bestScore=score}}fish=best;ai.target=fish?.id??null;ai.wait=cfg.reaction;ai.noise=(g.rng()-.5)*cfg.noise}
 if(!fish)return{x:clamp(((p.minX+p.maxX)/2-p.x)/60,-1,1)*cfg.speed,y:.45,reel:false};const m=mouth(fish),targetX=clamp(m.x+fish.dir*fish.speed*.1+ai.noise,p.minX,p.maxX);return {x:clamp((targetX-p.x)/18,-1,1)*cfg.speed,y:clamp((m.y-p.y)/18,-1,1)*cfg.speed,reel:false}}
export function hookBoot(g,p){const b=g.boot;if(g.state!=='playing'||b.state!=='free'||p.fish!==null||p.boot)return false;p.boot=true;p.serial=++g.serial;b.state='hooked';b.owner=p.id;b.age=0;b.x=p.x;b.y=p.y+42;event(g,'hook',{player:p.id,weight:0,boot:true});return true}
function updateBoot(g,dt){const b=g.boot;b.age+=dt;if(b.state==='tossed'&&b.age>1.2){b.state='waiting';b.wait=12+g.rng()*8;}if(b.state==='waiting'){b.wait-=dt;if(b.wait<=0){b.side=1-b.side;b.x=b.side?780:450;b.y=751+Math.sin(b.x*.014)*11+Math.sin(b.x*.036)*4;b.state='free';b.owner=null;b.age=0;}}}
function updateFish(g,dt){for(const f of g.fish){f.age+=dt;if(f.state==='free'){f.x+=f.dir*f.speed*dt;f.y=laneY(f)+Math.sin(g.time*.85+f.phase)*5;if(f.x<-85||f.x>W+85)waiting(g,f,.4+g.rng()*.8)}
  else if(f.state==='fleeing'){f.x+=f.dir*f.speed*2.6*dt;f.y+=(laneY(f)-f.y)*Math.min(1,dt*3);if(f.x<-85||f.x>W+85)waiting(g,f,.4+g.rng()*.8);else if(f.age>.9)f.state='free'}
  else if(f.state==='waiting'){f.wait-=dt;if(f.wait<=0&&f.trophy&&g.fish.some(o=>o!==f&&o.trophy&&o.state!=='waiting')){f.wait=6+g.rng()*6;continue}if(f.wait<=0){if(f.trophy)f.origin=g.rng()<.5?1:-1;f.state='free';f.dir=f.origin;f.x=f.origin>0?-70:W+70;f.y=laneY(f);f.age=0;if(f.trophy&&g.state==='playing')event(g,'trophy',{dir:f.dir,kind:f.kind,weight:f.weight})}}
  else if(f.state==='landed'){if(f.age>1.15)waiting(g,f)}else if(f.state==='eaten'){if(f.age>.5)waiting(g,f,1.1+g.rng())}}}
function updateCrab(g,dt){const k=g.crab;if(!k)return;k.claw+=dt;if(k.pause>0){k.pause-=dt;return}k.x+=k.dir*30*dt;k.walk+=dt;if(k.x<60){k.x=60;k.dir=1}if(k.x>W-60){k.x=W-60;k.dir=-1}if(g.rng()<dt*.22){k.pause=.8+g.rng()*2.6;if(g.rng()<.45)k.dir=-k.dir}}
function sharkCollision(s,f){const rx=105+f.length*.55,ry=27+f.length*.35;return ((s.x-f.x)/rx)**2+((s.y-f.y)/ry)**2<1}
function updateShark(g,dt,active=true){const s=g.shark;s.age+=dt;if(!active&&s.state==='bite'){s.state='patrol';s.victim=null;s.age=0;}
 if(s.state==='bite'){const p=g.players[s.victim],f=p?.fish===null?null:g.fish[p?.fish];if(f){s.dir=f.x>=s.x?1:-1;s.x+=(f.x-s.dir*82-s.x)*Math.min(1,dt*8);s.y+=(f.y-s.y)*Math.min(1,dt*5)}if(s.age>=.23){if(p&&f&&f.state==='hooked'){p.stolen++;p.fish=null;p.tension=0;p.y=SURFACE+40;p.cooldown=.65;f.state='eaten';f.age=0;event(g,'steal',{player:p.id,x:f.x,y:f.y})}s.state='chew';s.age=0;s.victim=null}return}
 if(s.state==='chew'){s.x+=s.dir*38*dt;if(s.age>.65){s.state='patrol';s.age=0;s.vx=s.dir*85;s.turn=2+g.rng()*3}return}
 s.turn-=dt;if(s.turn<=0){const direction=g.rng()<.36?-Math.sign(s.vx||1):Math.sign(s.vx||1);s.targetV=direction*(78+g.rng()*58);s.turn=2.5+g.rng()*4}if(s.x>W+85)s.targetV=-110;if(s.x<-85)s.targetV=110;s.vx+=( (s.targetV??105)-s.vx)*Math.min(1,dt*2);s.x+=s.vx*dt;if(Math.abs(s.vx)>8)s.dir=Math.sign(s.vx);s.y+=(SURFACE+66+Math.sin(g.time*.65)*14-s.y)*Math.min(1,dt*2);
 if(active)for(const p of g.players){if(p.fish===null)continue;const f=g.fish[p.fish];if(f.state==='hooked'&&sharkCollision(s,f)){s.state='bite';s.age=0;s.victim=p.id;event(g,'danger',{player:p.id});break}}
}
export function step(g,dt,inputs=[{},{}]){dt=clamp(dt,0,.05);g.events=[];g.dt=dt;if(g.state==='paused'||g.state==='over')return;g.time+=dt;for(const p of g.players){p.cooldown=Math.max(0,p.cooldown-dt);p.flash=Math.max(0,p.flash-dt*1.5);p.landAge+=dt}
 updateFish(g,dt);updateBoot(g,dt);updateCrab(g,dt);if(g.state==='title'){updateShark(g,dt,false);return}if(g.state==='celebrating'){g.endAge+=dt;updateShark(g,dt,false);if(g.endAge>2.8)g.state='over';return}g.elapsed+=dt;
 const actions=[inputs[0]??{},g.mode==='cpu'?cpuInput(g,g.players[1]):inputs[1]??{}];
 for(const p of g.players){const a=actions[p.id],oldX=p.x;p.reeling=(p.fish!==null||p.boot)&&!!a.reel;const weeds=inWeeds(p.x,p.y),speed=(p.fish===null?190:145)*(weeds&&p.fish===null?.45:1);if(p.fish===null)p.tension=Math.max(0,p.tension-dt*2);if(g.shark.state==='bite'&&g.shark.victim===p.id){p.reeling=false;continue}if(p.boot){const b=g.boot;p.x=clamp(p.x+clamp(a.x||0,-1,1)*85*dt,p.minX,p.maxX);p.vx=(p.x-oldX)/Math.max(.001,dt);if(p.reeling)p.y-=88*dt;b.x=p.x;b.y=p.y+42;if(p.y<=SURFACE-42){p.boot=false;b.state='tossed';b.age=0;b.startX=b.x;b.startY=b.y;p.cooldown=.55;p.y=SURFACE+35;p.landAge=0;event(g,'bootLand',{player:p.id,x:b.x,y:SURFACE});}continue;}
 const f=p.fish===null?null:g.fish[p.fish];
 // Fish fight in bursts, tugging the hook sideways and resisting retrieval.
 // Strong runs can take line back even against the reel. Fish tire after a prolonged fight.
 if(f){const cycle=f.age*(2.1+f.weight*.055)+f.phase;const stamina=clamp(1-Math.max(0,f.age-6)*.025,.6,1);f.struggle=(.15+.85*Math.sqrt(Math.max(0,Math.sin(cycle))))*stamina;
  // Reeling into a run strains the line, heavier fish and weeds strain it faster; easing off lets it recover.
  const strain=Math.max(0,f.struggle-.3)*(.4+f.weight*.32)*(weeds?1.35:1);p.tension=clamp(p.tension+(p.reeling?strain-.35:-1.1)*dt,0,SNAP);if(p.tension>=SNAP){snapLine(g,p);continue}}
 const tug=f?Math.sin(f.age*3.8+f.phase)*(240+f.weight*30)*f.struggle:0;
 if(f&&Math.abs(tug)>8)f.dir=Math.sign(tug);
 p.x=clamp(p.x+(clamp(a.x||0,-1,1)*speed+tug)*dt,p.minX,p.maxX);p.vx=(p.x-oldX)/Math.max(.001,dt);if(!f)p.y=clamp(p.y+clamp(a.y||0,-1,1)*205*dt,SURFACE+28,710);else{const resistance=f.struggle*(1.38+f.weight*.025);p.y=Math.min(710,p.y-(p.reeling?170:31)*(1-resistance)*(weeds?.6:1)*dt);poseCaught(p,f,g.time);if(p.y<=SURFACE+4)landFish(g,p)}}
 if(g.state!=='playing')return;
 for(const p of g.players){if(p.fish!==null||p.boot||p.cooldown>0)continue;const radius=g.precision?9:19;for(const f of g.fish){if(f.state!=='free')continue;const m=mouth(f);if(Math.hypot(p.x-m.x,p.y-m.y)<radius){hookFish(g,p,f);break}}if(p.fish===null&&g.boot.state==='free'&&Math.hypot(p.x-g.boot.x,p.y-(g.boot.y-42))<radius)hookBoot(g,p);}
 updateShark(g,dt);
}
