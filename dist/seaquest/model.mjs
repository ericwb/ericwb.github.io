export const W = 1200, H = 720, SURFACE = 112, FLOOR = 625;
export const OXYGEN_SECONDS = 30, OXYGEN_WARNING = 8 / OXYGEN_SECONDS;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const hit = (a, b, r) => (a.x-b.x)**2 + (a.y-b.y)**2 < r*r;
const nearHull = (point, sub, halfLength, radius) => {
  const dx=Math.max(0,Math.abs(point.x-sub.x)-halfLength);
  return dx*dx+(point.y-sub.y)**2<radius*radius;
};
function submarineHit(a,b,bScale=1) {
  return Math.abs(a.x-b.x)<108*(1+bScale) &&
    a.y-37<b.y+21*bScale && a.y+21>b.y-37*bScale;
}
function surfaceSubHit(player, patrol) {
  return submarineHit(player,{x:patrol.x,y:SURFACE+24},1.05);
}
export function createGame(random = Math.random) {
  return { random, phase: 'ready', time: 0, score: 0, best: 0, wave: 1,
    lives: 4, oxygen: 1, cargo: 0, player: {x: W/2, y: SURFACE+27, dir: 1, inv: 0, fire: 0},
    divers: [], enemies: [], shots: [], particles: [], events: [], diverClock: 0,
    enemyClock: 0, patrol: null, refill: 0, completed: 0, nextLife: 10000,
    message: '', messageTime: 0, surfaceArmed: false, surfacings: 0 };
}
export function start(g) { g.phase = 'playing'; g.message = 'DIVE • RESCUE SIX DIVERS'; g.messageTime = 2.5; }
function event(g, type, x, y) { g.events.push({type,x,y}); }
function burst(g,x,y,color,n=12) {
  for(let i=0;i<n;i++) {const a=g.random()*Math.PI*2,s=40+g.random()*160;
    g.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.5+g.random()*.45,color});}
}
function score(g,n) {g.score+=n; while(g.score>=g.nextLife) {g.lives=Math.min(7,g.lives+1);g.nextLife+=10000;event(g,'extra',g.player.x,g.player.y);} }
export function spawnDiver(g) {
  const side=g.random()<.5?-1:1, y=240+g.random()*315;
  g.divers.push({x:side<0?-24:W+24,y,vx:-side*(32+g.random()*26),bob:g.random()*7});
}
export function spawnEnemy(g) {
  const side=g.random()<.5?-1:1, sub=g.random()<.42;
  g.enemies.push({type:sub?'sub':'shark',x:side<0?-65:W+65,
    y:190+g.random()*370,vx:-side*(sub?76:104)*(1+Math.min(g.wave-1,9)*.12),
    fire:sub?1.2+g.random()*1.7:0,bob:g.random()*7});
}
function newPatrol(g) {
  const fromRight=g.player.x<W/2;
  return {x:fromRight?W+80:-80,dir:fromRight?-1:1};
}
function loseLife(g, cause) {
  if(g.player.inv>0||g.phase!=='playing') return;
  event(g,'explode',g.player.x,g.player.y); burst(g,g.player.x,g.player.y,'#ffb963',28);
  g.lives--; g.cargo=Math.max(0,g.cargo-1); g.oxygen=1;
  g.player.x=W/2;g.player.y=SURFACE+29;g.player.inv=2.6;g.refill=0;
  g.shots=[];g.enemies=[];g.patrol=g.completed>=2&&g.lives>0?newPatrol(g):null;
  g.message=cause;g.messageTime=2;
  if(g.lives<=0){g.phase='gameover';g.message='MISSION OVER';g.messageTime=999;event(g,'gameover',W/2,H/2);}
}
function surface(g) {
  if(g.refill>0||g.player.y>SURFACE+30) return;
  if(g.cargo===0){loseLife(g,'NO DIVERS ABOARD');return;}
  if(g.cargo===6){
    const diverValue=Math.min(1000,50+g.surfacings*50);
    score(g,6*diverValue+Math.round(g.oxygen*500/10)*10);
    g.completed++;g.wave++;g.cargo=0;g.message='SIX DIVERS SAVED • WAVE '+g.wave;
    event(g,'delivery',g.player.x,g.player.y);
  } else {g.cargo--;g.message='SURFACED EARLY • ONE DIVER LOST';event(g,'early',g.player.x,g.player.y);}
  g.surfacings++;g.messageTime=2.4;g.refill=1.35;g.oxygen=0;g.surfaceArmed=false;
  if(g.completed>=2 && !g.patrol) g.patrol=newPatrol(g);
}
export function fire(g) {
  if(g.phase!=='playing'||g.refill>0||g.player.fire>0||g.player.y<SURFACE+35) return false;
  g.shots.push({x:g.player.x+g.player.dir*105,y:g.player.y+2,vx:g.player.dir*670,owner:'player',life:1.8});
  g.player.fire=.16;event(g,'fire',g.player.x,g.player.y);return true;
}
export function step(g,dt,input={}) {
  g.events=[];if(g.phase!=='playing')return;
  dt=Math.min(.05,Math.max(0,dt));g.time+=dt;
  const p=g.player;p.inv=Math.max(0,p.inv-dt);p.fire=Math.max(0,p.fire-dt);
  g.messageTime=Math.max(0,g.messageTime-dt);
  if(g.refill>0){g.refill=Math.max(0,g.refill-dt);g.oxygen=1-g.refill/1.35;
    if(g.refill===0){g.oxygen=1;event(g,'refilled',p.x,p.y);}
  } else {
    const dx=(input.right?1:0)-(input.left?1:0),dy=(input.down?1:0)-(input.up?1:0);
    if(dx)p.dir=Math.sign(dx);
    p.x=clamp(p.x+dx*300*dt,128,W-128);p.y=clamp(p.y+dy*250*dt,SURFACE+27,FLOOR-38);
    if(p.y>SURFACE+51)g.surfaceArmed=true;
    if(g.surfaceArmed && p.y<=SURFACE+29 && input.up) surface(g);
    if(p.y>SURFACE+30){g.oxygen=Math.max(0,g.oxygen-dt/OXYGEN_SECONDS);
      if(g.oxygen===0)loseLife(g,'OUT OF OXYGEN');
    }
    if(input.fire)fire(g);
  }
  if(g.phase!=='playing')return;
  g.diverClock-=dt;g.enemyClock-=dt;
  if(g.diverClock<=0 && g.divers.length<5){spawnDiver(g);g.diverClock=1.75+g.random()*1.2;}
  if(g.enemyClock<=0 && g.enemies.length<Math.min(7,2+Math.floor(g.wave/2))){spawnEnemy(g);g.enemyClock=Math.max(.85,2.5-g.wave*.08)+g.random()*.9;}
  for(const d of g.divers){d.x+=d.vx*dt;d.bob+=dt*3;d.y+=Math.sin(d.bob)*dt*5;
    if(nearHull(d,p,102,31)&&g.cargo<6&&g.refill===0){g.cargo++;d.dead=true;event(g,'rescue',d.x,d.y);burst(g,d.x,d.y,'#9fe9db',8);
      if(g.cargo===6){g.message='SIX ABOARD • SURFACE NOW';g.messageTime=3;event(g,'full',p.x,p.y);}}
  }
  g.divers=g.divers.filter(d=>!d.dead&&d.x>-60&&d.x<W+60);
  for(const e of g.enemies){
    e.bob+=dt*4;
    if(e.type==='shark'){
      if(e.carry){e.vx=Math.sign(e.vx||1)*(315+Math.min(g.wave,8)*12);e.carry.bob+=dt*11;}
      else {
        let nearest=null, distance=500*500;
        for(const d of g.divers){if(d.x<40||d.x>W-40)continue;
          const gap=(d.x-e.x)**2+(d.y-e.y)**2;
          if(gap<distance){distance=gap;nearest=d;}}
        if(nearest){e.vx=Math.sign(nearest.x-e.x||e.vx||1)*(118+Math.min(g.wave,8)*11);
          e.y+=clamp(nearest.y-e.y,-105*dt,105*dt);}
      }
    }
    e.x+=e.vx*dt;e.y+=Math.sin(e.bob)*dt*3;
    if(e.type==='shark'&&!e.carry){
      for(const d of g.divers){if(d.x>=40&&d.x<=W-40&&hit(e,d,43)){
        d.dead=true;e.carry={bob:d.bob};event(g,'snatch',e.x,e.y);
        burst(g,d.x,d.y,'#b9ece2',7);break;}}
    }
    if(e.type==='sub'){e.fire-=dt;const forward=Math.sign(e.vx);
      if(e.fire<=0&&(p.x-e.x)*forward>0&&Math.abs(e.x-p.x)<680&&p.y>SURFACE+35){
      g.shots.push({x:e.x+forward*93,y:e.y+2,vx:forward*320,owner:'enemy',life:3});
      e.fire=2.1+g.random()*1.3;event(g,'enemyFire',e.x,e.y);}}
    if(p.inv<=0&&g.refill===0&&(
      e.type==='shark'?nearHull(e,p,107,53):submarineHit(p,e,.86)
    ))loseLife(g,'SUBMARINE LOST');
  }
  g.divers=g.divers.filter(d=>!d.dead);
  g.enemies=g.enemies.filter(e=>!e.dead&&e.x>-110&&e.x<W+110);
  for(const s of g.shots){s.x+=s.vx*dt;s.life-=dt;
    if(s.owner==='player'){for(const e of g.enemies){if(!e.dead&&(
      e.type==='shark'?hit(s,e,37):nearHull(s,e,92,23)
    )){
      s.life=0;e.dead=true;score(g,Math.min(90,20+g.completed*10));event(g,'hit',e.x,e.y);burst(g,e.x,e.y,e.type==='shark'?'#a4ddd7':'#ffb46c',16);break;}}}
    else if(p.inv<=0&&g.refill===0&&nearHull(s,p,107,23)){s.life=0;loseLife(g,'HIT BY TORPEDO');}
  }
  g.shots=g.shots.filter(s=>s.life>0&&s.x>-40&&s.x<W+40);
  if(g.patrol){g.patrol.x+=g.patrol.dir*(120+g.wave*12)*dt;
    if(g.patrol.x<-85){g.patrol.x=-85;g.patrol.dir=1;}
    else if(g.patrol.x>W+85){g.patrol.x=W+85;g.patrol.dir=-1;}
    if(p.inv<=0&&surfaceSubHit(p,g.patrol))loseLife(g,'PATROL SUB COLLISION');}
  for(const q of g.particles){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=85*dt;q.life-=dt;}
  g.particles=g.particles.filter(q=>q.life>0);
}
