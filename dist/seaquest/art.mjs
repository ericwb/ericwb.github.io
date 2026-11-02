import {W,H,SURFACE,FLOOR,OXYGEN_WARNING} from './model.mjs';
const TAU=Math.PI*2;
function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
function line(c,pts,color,width=2){c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
function poly(c,pts,color){c.fillStyle=color;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();}
function glow(c,x,y,r,color){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');ellipse(c,x,y,r,r,g);}
function bubble(c,x,y,r,alpha=1){c.strokeStyle=`rgba(161,244,245,${.24*alpha})`;c.lineWidth=1.5;c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();ellipse(c,x-r*.28,y-r*.3,r*.16,r*.16,`rgba(225,255,255,${.5*alpha})`);}
export function drawSub(c,x,y,dir=1,t=0,enemy=false,scale=1){
  c.save();c.translate(x,y);c.scale(dir*scale,scale);
  const dark=enemy?'#30363e':'#203946';
  const trim=enemy?'#d47867':'#dec47e';
  glow(c,30,3,84,enemy?'#fb684012':'#a6dbd41b');
  // The shaft and blades are seen edge-on. Their narrow vertical blur changes
  // with the spin phase, without turning a front-facing propeller toward us.
  line(c,[[-57,4],[-77,4]],dark,4);
  ellipse(c,-78,4,3.5,15,enemy?'#a9afb930':'#b2cfd036');
  const spin=t*19,bladeLift=Math.cos(spin)*8,bladeDepth=Math.sin(spin)*2;
  ellipse(c,-78+bladeDepth,4+bladeLift,2.2,6,enemy?'#c1c9c7a8':'#c1ddd6b8');
  ellipse(c,-78-bladeDepth,4-bladeLift,2.2,6,enemy?'#c1c9c7a8':'#c1ddd6b8');
  ellipse(c,-77,4,3.5,3.5,dark);
  // Stern control planes and a low keel are visible behind the pressure hull.
  poly(c,[[-48,-4],[-65,-24],[-68,-23],[-61,5]],enemy?'#4d4c51':'#3c5961');
  poly(c,[[-49,9],[-65,25],[-68,22],[-61,1]],enemy?'#414349':'#304b56');
  poly(c,[[-19,13],[-13,27],[8,22],[12,13]],enemy?'#3c3f45':'#294651');
  // The sail has a sloped leading edge, bridge sensor and twin masts.
  const sail=c.createLinearGradient(0,-44,0,-12);
  sail.addColorStop(0,enemy?'#7b7c7d':'#849ba0');
  sail.addColorStop(.55,enemy?'#555b61':'#54727c');
  sail.addColorStop(1,enemy?'#2c3942':'#284855');
  c.fillStyle=sail;c.beginPath();c.moveTo(-14,-13);c.lineTo(-10,-33);
  c.quadraticCurveTo(-8,-41,0,-42);c.lineTo(17,-42);
  c.quadraticCurveTo(24,-41,27,-34);c.lineTo(31,-13);c.closePath();c.fill();
  line(c,[[-9,-35],[20,-35]],enemy?'#a5a4a18c':'#c3d8d4a3',1.5);
  line(c,[[1,-42],[1,-54],[8,-54]],'#748c90',2.2);
  line(c,[[15,-42],[15,-49]],'#657d83',1.8);
  poly(c,[[16,-32],[23,-32],[24,-28],[16,-28]],'#142e3a');
  // A long matte hull replaces the former rounded, windowed rescue craft.
  const hull=c.createLinearGradient(0,-19,0,24);
  hull.addColorStop(0,enemy?'#9c9995':'#b0c3c0');
  hull.addColorStop(.3,enemy?'#6f7376':'#728e93');
  hull.addColorStop(.62,enemy?'#4c555c':'#3e606d');
  hull.addColorStop(1,enemy?'#232f39':'#183642');
  c.fillStyle=hull;c.beginPath();c.moveTo(-59,-5);
  c.bezierCurveTo(-41,-18,25,-20,49,-12);
  c.quadraticCurveTo(66,-8,69,1);c.quadraticCurveTo(66,10,49,15);
  c.bezierCurveTo(24,23,-40,23,-59,11);c.quadraticCurveTo(-65,3,-59,-5);c.fill();
  c.strokeStyle=enemy?'#27333b':'#14333f';c.lineWidth=1.7;c.stroke();
  line(c,[[-52,-9],[-24,-14],[22,-14],[49,-8]],enemy?'#d6d1c380':'#deeee1a3',1.7);
  line(c,[[-48,11],[-13,17],[22,17],[47,11]],enemy?'#202c3399':'#102b3799',1.5);
  line(c,[[-46,2],[-13,3],[22,3],[45,2]],trim,1.6);
  // Quiet plating and ballast grilles keep the military profile readable.
  for(const px of [-41,-35,-29])line(c,[[px,-1],[px+1,7]],enemy?'#303a42':'#244651',1.5);
  for(const px of [-18,27])line(c,[[px,-12],[px-1,13]],enemy?'#c5c6b436':'#d7e5d833',1);
  c.fillStyle=trim;c.font='bold 7px Arial';c.fillText(enemy?'R-2':'01',-4,12);
  // This is the one visible bow opening; torpedoes leave along its centerline.
  ellipse(c,58,2,7.1,5.5,enemy?'#bdaba1':'#c5d5cb');
  ellipse(c,58,2,5.3,4.1,'#142c36');
  ellipse(c,58,2,3.7,2.6,'#071d29');
  line(c,[[55,-2],[60,-2]],'#dbe8e0a6',1);
  c.restore();
}
export function drawDiver(c,x,y,dir=1,t=0){
  c.save();c.translate(x,y+Math.sin(t*3)*1.5);c.scale(dir,1);
  const kick=Math.sin(t*8)*6;
  glow(c,-2,-5,38,'#b9f6e427');
  // Separate kicking legs and long fins make the swimming pose readable.
  line(c,[[-15,0],[-27,6+kick],[-41,6+kick]],'#183e4f',6);
  line(c,[[-13,4],[-26,12-kick],[-39,13-kick]],'#122e42',6);
  poly(c,[[-41,3+kick],[-55,-1+kick],[-49,10+kick],[-40,9+kick]],'#d1a655');
  poly(c,[[-39,10-kick],[-52,12-kick],[-46,21-kick],[-37,17-kick]],'#ebb968');
  line(c,[[-40,6+kick],[-53,4+kick]],'#f8d58a',1.2);
  // Cylinder, harness and hose sit above a shaded wetsuit.
  const tank=c.createLinearGradient(0,-20,0,-7);
  tank.addColorStop(0,'#f4d27f');tank.addColorStop(1,'#966f43');
  c.fillStyle=tank;c.beginPath();c.roundRect(-13,-18,27,10,4);c.fill();
  ellipse(c,-13,-13,3,5,'#dbb56e');
  line(c,[[9,-14],[20,-16],[29,-9],[31,-1]],'#243c43',2.2);
  const suit=c.createLinearGradient(0,-10,0,10);
  suit.addColorStop(0,'#37718a');suit.addColorStop(.5,'#1d4f68');suit.addColorStop(1,'#102e44');
  poly(c,[[-20,-7],[-10,-11],[8,-10],[18,-5],[15,6],[2,10],[-15,7]],suit);
  line(c,[[-9,-8],[-8,7]],'#a6a267',2);
  line(c,[[7,-8],[6,8]],'#a6a267',2);
  ellipse(c,23,-5,9,9,'#192f40');
  ellipse(c,26,-4,6.8,6.6,'#d4a783');
  poly(c,[[21,-8],[29,-10],[34,-6],[32,-2],[21,-2]],'#36758d');
  ellipse(c,29,-5,4.2,2.7,'#a9e2e5');
  ellipse(c,30,-6,1.4,.8,'#ffffff');
  ellipse(c,34,1,2.8,2.5,'#243e4a');
  line(c,[[11,0],[22,8],[31,6]],'#315b69',5);
  ellipse(c,32,6,3,2.6,'#d9ac80');
  bubble(c,43,-13,3,.7);c.restore();
}
export function drawShark(c,x,y,dir=1,t=0,carrying=false){
  c.save();c.translate(x,y);c.scale(dir,1);
  const wag=Math.sin(t*7)*5;
  poly(c,[[-44,-5],[-71+wag,-27],[-66+wag,-3],[-72+wag,19],[-47,10]],'#68899b');
  line(c,[[-54,-4],[-43,4]],'#3e6274',2);
  poly(c,[[-6,-12],[4,-35],[10,-37],[19,-12]],'#6b91a3');
  poly(c,[[-35,-10],[-29,-21],[-23,-11]],'#648799');
  poly(c,[[-7,10],[-18,29],[4,21],[20,11]],'#486f82');
  const skin=c.createLinearGradient(0,-20,0,22);
  skin.addColorStop(0,'#a5bdc3');skin.addColorStop(.46,'#6d95a6');
  skin.addColorStop(.68,'#e0e6df');skin.addColorStop(1,'#9bb8ba');
  c.fillStyle=skin;c.beginPath();c.moveTo(-49,-4);
  c.bezierCurveTo(-29,-19,8,-22,32,-12);
  c.bezierCurveTo(44,-9,52,-5,57,-1);
  c.quadraticCurveTo(51,9,36,14);
  c.bezierCurveTo(5,25,-32,19,-49,7);c.closePath();c.fill();
  line(c,[[-41,-6],[-21,-12],[11,-12],[32,-8]],'#cde2df8a',1.5);
  line(c,[[-27,1],[-2,4],[25,4]],'#5b819183',1.2);
  ellipse(c,37,-5,2.2,2.2,'#122a35');
  ellipse(c,37.5,-5.7,.65,.65,'#fff2d4');
  for(let i=0;i<4;i++)line(c,[[21-i*5,-5],[19-i*5,4]],'#456779',1.6);
  if(carrying){
    poly(c,[[39,5],[54,3],[47,16],[34,13]],'#354a57');
    for(let i=0;i<3;i++)poly(c,[[41+i*4,5],[43+i*4,9],[45+i*4,5]],'#f4eee0');
    line(c,[[35,13],[48,17]],'#7b9da4',1.5);
  }else{
    line(c,[[37,8],[51,7]],'#344c57',2.2);
    poly(c,[[45,7],[47,10],[49,7]],'#f2e8db');
  }
  c.restore();
}
export function drawTorpedo(c,x,y,dir=1,enemy=false){
  c.save();c.translate(x,y);c.scale(dir,1);
  const metal=c.createLinearGradient(0,-4,0,4);
  metal.addColorStop(0,enemy?'#d99a84':'#e3e7d8');
  metal.addColorStop(.42,enemy?'#a75649':'#a8c4c1');
  metal.addColorStop(1,enemy?'#603a3c':'#526d77');
  poly(c,[[-16,-3.5],[9,-3.5],[16,0],[9,3.5],[-16,3.5]],metal);
  poly(c,[[-14,-3],[-20,-7],[-18,-1],[-14,0]],enemy?'#985548':'#849b9c');
  poly(c,[[-14,3],[-20,7],[-18,1],[-14,0]],enemy?'#874b45':'#708c91');
  line(c,[[-16,-4],[-16,4]],enemy?'#51393b':'#405d67',1);
  line(c,[[-11,-2],[9,-2]],enemy?'#edc3a48c':'#fff9e2a8',1);
  c.restore();
}
function coral(c,x,y,s,color,t){c.save();c.translate(x,y);c.scale(s,s);const wave=Math.sin(t*.8+x)*2;
  line(c,[[0,0],[1,-34],[wave-8,-60],[wave-12,-83]],color,8);
  line(c,[[0,-22],[24,-52],[28+wave,-81]],color,7);
  line(c,[[11,-40],[17+wave,-66]],color,5);
  line(c,[[-4,-43],[-24,-59],[-27+wave,-73]],color,5);c.restore();}
export function drawScene(c,g,{hud=true}={}){
  const t=g.time||0;c.clearRect(0,0,W,H);
  const water=c.createLinearGradient(0,SURFACE,0,H);water.addColorStop(0,'#2a8498');water.addColorStop(.4,'#12566d');water.addColorStop(1,'#092c49');c.fillStyle=water;c.fillRect(0,0,W,H);
  const sky=c.createLinearGradient(0,0,0,SURFACE+20);sky.addColorStop(0,'#112d49');sky.addColorStop(1,'#60b9bd');c.fillStyle=sky;c.fillRect(0,0,W,SURFACE+15);
  glow(c,970,28,180,'#fff4b846');
  // Light beams and depth haze.
  for(let i=0;i<6;i++){const x=70+i*215+Math.sin(t*.13+i)*18;
    poly(c,[[x,SURFACE],[x+55,SURFACE],[x+170,H],[x-90,H]],'rgba(113,232,222,.035)');}
  for(let i=0;i<32;i++){let x=(i*291+Math.sin(t*.7+i*2)*16)%W,y=160+(i*173)%440;
    ellipse(c,x,y,1.5+(i%3),1.5+(i%3),'#bcebd51c');}
  // Far ocean cliffs.
  poly(c,[[0,510],[70,480],[138,497],[220,454],[320,474],[395,446],[505,483],[620,451],[706,472],[810,433],[915,460],[1015,418],[1115,466],[1200,438],[1200,H],[0,H]],'#17495b');
  poly(c,[[0,568],[86,550],[173,578],[280,540],[365,557],[460,532],[550,568],[647,527],[733,553],[822,520],[906,546],[1025,503],[1118,537],[1200,508],[1200,H],[0,H]],'#0d3b51');
  // Sand and scattered stones.
  c.fillStyle='#153b4b';c.fillRect(0,FLOOR,W,H-FLOOR);poly(c,[[0,639],[120,630],[240,643],[354,626],[493,640],[610,633],[747,644],[889,629],[1020,643],[1154,630],[1200,640],[1200,H],[0,H]],'#446b6b');
  poly(c,[[0,656],[180,648],[290,661],[462,650],[614,664],[800,650],[965,660],[1200,650],[1200,H],[0,H]],'#a6a079');
  for(let i=0;i<40;i++){let x=(i*181)%W,y=648+(i*43)%63;ellipse(c,x,y,3+i%5,2,'#d1bd8a47');}
  for(const [x,y,s,col] of [[80,652,1.15,'#bf765c'],[206,658,.7,'#e8a268'],[426,650,1.3,'#bf6c65'],[757,652,.85,'#d58f61'],[1088,655,1.25,'#d46e60']])coral(c,x,y,s,col,t);
  for(let i=0;i<14;i++){const x=42+i*91,h=24+(i*31)%46;line(c,[[x,654],[x+Math.sin(t*.9+i)*8,654-h]],'#377b6b',3);ellipse(c,x+Math.sin(t*.9+i)*8,654-h,5,12,'#4da28b');}
  // Small rising bubbles, including the player's propeller trail.
  for(let i=0;i<22;i++){let x=(i*193)%W+Math.sin(t+i)*5,y=H-((t*(17+i%5*6)+i*131)%(H-SURFACE));bubble(c,x,y,2+i%4,.55);}
  for(const d of g.divers)drawDiver(c,d.x,d.y,d.vx>0?1:-1,t+d.bob);
  for(const e of g.enemies){
    if(e.type==='shark'){
      const dir=e.vx>0?1:-1;
      if(e.carry){c.save();c.translate(e.x+dir*68,e.y+12+Math.sin(e.carry.bob)*3);
        c.scale(.78,.78);drawDiver(c,0,0,-dir,t+e.carry.bob);c.restore();}
      drawShark(c,e.x,e.y,dir,t+e.bob,!!e.carry);
    } else drawSub(c,e.x,e.y,e.vx>0?1:-1,t,true,.86);
  }
  for(const s of g.shots)drawTorpedo(c,s.x,s.y,Math.sign(s.vx),s.owner==='enemy');
  if(g.patrol)drawSub(c,g.patrol.x,SURFACE+24,g.patrol.dir,t,true,1.05);
  if(g.player && (g.player.inv<=0||Math.floor(t*9)%2===0)){
    const p=g.player;drawSub(c,p.x,p.y,p.dir,t,false,1);
    if(g.refill===0 && p.y>SURFACE+40){for(let i=0;i<4;i++)bubble(c,p.x-p.dir*(74+i*15),p.y+Math.sin(t*6+i)*7,3+i%3,.6);}
  }
  for(const q of g.particles){c.globalAlpha=Math.min(1,q.life*1.6);ellipse(c,q.x,q.y,2.5+q.life*3,2.5+q.life*3,q.color);c.globalAlpha=1;}
  // The surface goes over submerged actors.
  poly(c,Array.from({length:61},(_,i)=>[i*20,SURFACE+Math.sin(i*.9+t*2.7)*3]).concat([[W,SURFACE+12],[0,SURFACE+12]]),'#91d6d47d');
  line(c,Array.from({length:61},(_,i)=>[i*20,SURFACE+Math.sin(i*.9+t*2.7)*3]),'#c5eee4a8',2);
  if(hud)drawHud(c,g);
}
function drawHud(c,g){
  c.fillStyle='#061e32dc';c.fillRect(0,0,W,83);c.fillStyle='#9fdedc';c.font='600 13px Arial';c.letterSpacing='2px';
  c.fillText('SCORE',28,27);c.fillText('WAVE',255,27);c.fillText('DIVERS',395,27);c.fillText('OXYGEN',750,27);c.fillText('FLEET',1058,27);
  c.fillStyle='#f8e7bd';c.font='700 27px Arial';c.fillText(String(g.score).padStart(6,'0'),28,59);c.fillText(String(g.wave).padStart(2,'0'),255,59);
  for(let i=0;i<6;i++){ellipse(c,405+i*46,53,16,13,i<g.cargo?'#f2c774':'#335869');
    if(i<g.cargo){ellipse(c,405+i*46,49,4,4,'#285369');line(c,[[405+i*46,53],[405+i*46,59]],'#285369',2);}}
  c.fillStyle='#34596a';c.fillRect(751,42,258,19);c.fillStyle=g.oxygen<OXYGEN_WARNING?'#f37367':'#7dd4bb';c.fillRect(754,45,252*Math.max(0,g.oxygen),13);
  for(let i=0;i<Math.min(7,g.lives);i++){ellipse(c,1072+i*17,52,7,4,'#f0bd68');}
  if(g.oxygen<OXYGEN_WARNING&&g.phase==='playing'&&Math.floor(g.time*3)%2===0){c.fillStyle='#ff8e73';c.font='700 16px Arial';c.fillText('LOW OXYGEN',752,77);}
  if(g.messageTime>0&&g.message){c.fillStyle='#052b3bc7';c.fillRect(343,131,514,44);c.fillStyle='#f7dfaa';c.font='700 20px Arial';c.textAlign='center';c.fillText(g.message,W/2,160);c.textAlign='left';}
}
