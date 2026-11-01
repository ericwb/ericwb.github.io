import {W,H,SURFACE,FLOOR} from './model.mjs';
const TAU=Math.PI*2;
function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
function line(c,pts,color,width=2){c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
function poly(c,pts,color){c.fillStyle=color;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();}
function glow(c,x,y,r,color){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');ellipse(c,x,y,r,r,g);}
function bubble(c,x,y,r,alpha=1){c.strokeStyle=`rgba(161,244,245,${.24*alpha})`;c.lineWidth=1.5;c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();ellipse(c,x-r*.28,y-r*.3,r*.16,r*.16,`rgba(225,255,255,${.5*alpha})`);}
export function drawSub(c,x,y,dir=1,t=0,enemy=false,scale=1){
  c.save();c.translate(x,y);c.scale(dir*scale,scale);
  const dark=enemy?'#263848':'#27434d',metal=enemy?'#b95e48':'#dba64e';
  glow(c,30,3,90,enemy?'#fb684018':'#8bf4dd23');
  // The shaft and blades are seen edge-on. Their narrow vertical blur changes
  // with the spin phase, without turning a front-facing propeller toward us.
  line(c,[[-55,5],[-77,5]],dark,5);
  ellipse(c,-78,5,3.5,17,enemy?'#d7a99a30':'#c9e9df36');
  const spin=t*19,bladeLift=Math.cos(spin)*8,bladeDepth=Math.sin(spin)*2;
  ellipse(c,-78+bladeDepth,5+bladeLift,2.5,7,enemy?'#e4a890a8':'#d7eee2b8');
  ellipse(c,-78-bladeDepth,5-bladeLift,2.5,7,enemy?'#e4a890a8':'#d7eee2b8');
  ellipse(c,-77,5,4,4,dark);
  // Tail planes and keel sit behind the pressure hull.
  poly(c,[[-46,-5],[-64,-23],[-68,-21],[-60,6]],enemy?'#844d48':'#a57c4d');
  poly(c,[[-48,10],[-65,24],[-67,22],[-59,2]],enemy?'#934f48':'#ad844f');
  poly(c,[[-25,15],[-15,29],[9,22],[14,15]],enemy?'#764544':'#9d7546');
  // Conning tower and its small forward window.
  c.fillStyle=enemy?'#6c403e':'#a97d43';c.beginPath();
  c.moveTo(-16,-12);c.lineTo(-12,-34);c.quadraticCurveTo(-11,-42,-3,-43);
  c.lineTo(18,-43);c.quadraticCurveTo(26,-42,28,-35);c.lineTo(32,-12);c.closePath();c.fill();
  const tower=c.createLinearGradient(0,-44,0,-11);
  tower.addColorStop(0,enemy?'#d1795b':'#f6d083');tower.addColorStop(1,enemy?'#8d493d':'#b6813f');
  c.fillStyle=tower;c.beginPath();c.moveTo(-10,-13);c.lineTo(-7,-37);
  c.quadraticCurveTo(-6,-39,0,-39);c.lineTo(18,-39);
  c.quadraticCurveTo(23,-38,24,-33);c.lineTo(28,-13);c.closePath();c.fill();
  line(c,[[0,-43],[0,-52],[8,-52]],enemy?'#a96857':'#d1b272',2.5);
  poly(c,[[14,-34],[22,-34],[24,-26],[13,-26]],'#234a61');
  line(c,[[15,-32],[21,-32]],'#9ad9dd',2);
  // A tapered pressure hull with shaded belly and narrow upper highlight.
  const hull=c.createLinearGradient(0,-20,0,25);
  hull.addColorStop(0,enemy?'#e18b67':'#ffe2a0');
  hull.addColorStop(.43,enemy?'#b75a46':'#eab85e');
  hull.addColorStop(.72,enemy?'#8f4239':'#bc8442');
  hull.addColorStop(1,enemy?'#4e3338':'#614d41');
  c.fillStyle=hull;c.beginPath();c.moveTo(-55,-4);
  c.bezierCurveTo(-37,-22,25,-24,51,-12);
  c.quadraticCurveTo(67,-7,68,1);c.quadraticCurveTo(65,9,51,14);
  c.bezierCurveTo(27,26,-38,25,-55,12);c.quadraticCurveTo(-62,4,-55,-4);c.fill();
  c.strokeStyle=enemy?'#542f35':'#6c603f';c.lineWidth=1.7;c.stroke();
  line(c,[[-46,-9],[-20,-15],[18,-15],[48,-8]],enemy?'#ffc29988':'#fff2bdad',2.2);
  line(c,[[-45,13],[-15,19],[22,19],[47,12]],enemy?'#542e39a6':'#6d5137a6',2);
  // Reinforced portholes, rivets and the aft ballast vent.
  for(const px of [-13,7,27]){
    ellipse(c,px,-1,7.6,7.6,enemy?'#55383a':'#806748');
    ellipse(c,px,-1,5.4,5.4,'#24526a');
    ellipse(c,px-1.2,-2.1,3.5,3.5,enemy?'#91c6cd':'#a6e5e8');
    ellipse(c,px-2.6,-3.4,1,1,'#f6ffff');
  }
  for(const px of [-45,-39,-33])line(c,[[px,3],[px+1,8]],enemy?'#60383b':'#6a593f',1.8);
  for(const px of [-48,41]){ellipse(c,px,-9,1.2,1.2,'#fff0c57c');ellipse(c,px,14,1.2,1.2,'#2b393d9c');}
  if(!enemy){ellipse(c,60,1,4.5,3.5,'#fff5c8');glow(c,67,2,55,'#ecf9c43b');}
  c.restore();
}
export function drawDiver(c,x,y,dir=1,t=0){
  c.save();c.translate(x,y+Math.sin(t*3)*2);c.scale(dir,1);
  glow(c,-7,-6,35,'#c7ffe631');
  line(c,[[-13,0],[-24,11+Math.sin(t*9)*5],[-33,8]],'#172f47',7);
  line(c,[[-8,2],[-18,14-Math.sin(t*9)*5],[-29,16]],'#1c384f',7);
  poly(c,[[-34,5],[-43,4],[-39,12],[-32,12]],'#f7b757');
  poly(c,[[-29,13],[-39,15],[-33,22],[-26,18]],'#f7b757');
  ellipse(c,-2,-1,20,8,'#f2c46e');
  ellipse(c,-5,-2,17,6,'#1a5267');
  ellipse(c,21,-4,8.5,8.5,'#dcaa81');
  poly(c,[[15,-11],[23,-14],[30,-9],[28,-3],[18,-5]],'#eece78');
  ellipse(c,22,-5,6,4,'#a6e6ec');
  line(c,[[5,3],[15,11],[22,8]],'#dbad7a',4);
  bubble(c,39,-16,3,.7);c.restore();
}
export function drawShark(c,x,y,dir=1,t=0,carrying=false){
  c.save();c.translate(x,y);c.scale(dir,1);
  const wag=Math.sin(t*8)*5;
  poly(c,[[-36,-3],[-62,-20+wag],[-56,4],[-63,21+wag],[-34,12]],'#698d9e');
  poly(c,[[-2,-10],[5,-31],[20,-11]],'#759caf');
  poly(c,[[0,7],[-8,25],[17,13]],'#587f94');
  ellipse(c,0,1,39,16,'#739bac');ellipse(c,12,7,25,8,'#d0d9ce');
  poly(c,carrying?[[23,5],[46,1],[36,18]]:[[25,8],[38,4],[31,14]],'#385064');
  ellipse(c,27,-6,2.5,2.5,'#122d38');
  line(c,carrying?[[25,12],[40,18]]:[[25,8],[38,10]],'#284356',2);
  for(let i=0;i<3;i++)line(c,[[11-i*7,-5],[9-i*7,3]],'#446879',1.5);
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
  for(const s of g.shots){glow(c,s.x,s.y,22,s.owner==='player'?'#ffdc8699':'#ff6d6b88');line(c,[[s.x-Math.sign(s.vx)*13,s.y],[s.x+Math.sign(s.vx)*12,s.y]],s.owner==='player'?'#ffdf90':'#ff806c',5);}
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
  c.fillStyle='#34596a';c.fillRect(751,42,258,19);c.fillStyle=g.oxygen<.22?'#f37367':'#7dd4bb';c.fillRect(754,45,252*Math.max(0,g.oxygen),13);
  for(let i=0;i<Math.min(7,g.lives);i++){ellipse(c,1072+i*17,52,7,4,'#f0bd68');}
  if(g.oxygen<.22&&g.phase==='playing'&&Math.floor(g.time*3)%2===0){c.fillStyle='#ff8e73';c.font='700 16px Arial';c.fillText('LOW OXYGEN',752,77);}
  if(g.messageTime>0&&g.message){c.fillStyle='#052b3bc7';c.fillRect(343,131,514,44);c.fillStyle='#f7dfaa';c.font='700 20px Arial';c.textAlign='center';c.fillText(g.message,W/2,160);c.textAlign='left';}
}
