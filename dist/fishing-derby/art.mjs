import {W,H,SURFACE,ROWS,GOAL,priority,mouth,clamp} from './model.mjs?v=horizontal-fight';
const TAU=Math.PI*2;
function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,Math.abs(rx),Math.abs(ry),0,0,TAU);c.fill()}
function line(c,x1,y1,x2,y2,color,w=1){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
function path(c,draw,color){c.beginPath();draw(c);c.fillStyle=color;c.fill()}
function gradient(c,x,y,x2,y2,stops){const g=c.createLinearGradient(x,y,x2,y2);for(const [a,b]of stops)g.addColorStop(a,b);return g}
function text(c,value,x,y,font,color,align='left'){c.font=font;c.fillStyle=color;c.textAlign=align;c.fillText(value,x,y)}
function anglerPose(p,g){const t=g?.time??0,fish=p.fish===null?null:g?.fish[p.fish],fight=fish?.struggle??0,reel=p.reeling?1:0,crank=t*13+p.id*1.7,lift=Math.sin(clamp(p.landAge/.75,0,1)*Math.PI),tilt=Math.sin(t*1.6+p.id)*.012+clamp(p.vx*(p.id?-1:1)/190,-1,1)*.035-reel*(.1+Math.sin(t*6)*.035)+fight*.11-lift*.17;
 const hand={x:109+37*Math.cos(tilt)+3*Math.sin(tilt),y:194+37*Math.sin(tilt)-3*Math.cos(tilt)};
 return {tilt,crank,reel,fight,lift,hand};}
export function rodTip(p,g){const a=anglerPose(p,g);return{x:p.id?W-(236+(W-p.x-210)*.2):236+(p.x-210)*.2,y:132+Math.abs(p.vx)*.012+a.fight*22-a.reel*(8+Math.sin((g?.time??0)*6)*5)-a.lift*30}}
export function drawFish(c,f,{x=f.x,y=f.y,angle=0,scale=1,hooked=false,opacity=1}={}){const L=f.length,col=f.weight===2?['#7dabad','#c2d8c0','#4d7d8d']:f.weight===4?['#c79745','#e9d79a','#87613b']:['#bc6f5d','#e1b99a','#794e4f'];c.save();c.globalAlpha*=opacity;c.translate(x,y);c.rotate(angle);c.scale(f.dir*scale,scale);const wag=Math.sin((f.phase||0)+(f.animTime||0)*(hooked?18:10))*(hooked?12+12*(f.struggle??0):5);
 path(c,p=>{p.moveTo(-L*.68,0);p.quadraticCurveTo(-L*1.05,-7,-L*1.35,-17+wag);p.quadraticCurveTo(-L*1.42,1+wag,-L*1.27,18+wag);p.quadraticCurveTo(-L*.94,9,-L*.68,3)},col[2]);
 path(c,p=>{p.moveTo(-L*.35,-L*.26);p.quadraticCurveTo(-L*.17,-L*.62,L*.14,-L*.3);p.lineTo(L*.32,-L*.18)},col[2]);
 const fill=gradient(c,0,-L*.38,0,L*.38,[[0,col[2]],[.35,col[0]],[.8,col[1]],[1,col[0]]]);path(c,p=>{p.moveTo(L*.65,-2);p.quadraticCurveTo(L*.39,-L*.43,-L*.25,-L*.32);p.quadraticCurveTo(-L*.61,-L*.25,-L*.74,0);p.quadraticCurveTo(-L*.5,L*.34,-L*.08,L*.33);p.quadraticCurveTo(L*.48,L*.31,L*.65,2);p.lineTo(L*.65,-2)},fill);
 c.strokeStyle=col[2]+'70';c.lineWidth=.8;for(let x=-L*.5;x<L*.25;x+=L*.17){c.beginPath();c.moveTo(x,-L*.17);c.quadraticCurveTo(x-4,0,x,L*.18);c.stroke()}
 path(c,p=>{p.moveTo(-L*.12,2);p.quadraticCurveTo(-L*.02,L*.5,L*.27,L*.25);p.quadraticCurveTo(L*.05,L*.09,L*.1,1)},col[2]+'b0');
 c.strokeStyle=col[2];c.lineWidth=1.1;c.beginPath();c.moveTo(L*.28,-L*.23);c.quadraticCurveTo(L*.16,1,L*.3,L*.22);c.stroke();ellipse(c,L*.4,-L*.12,L*.105,L*.105,'#edf0d9');ellipse(c,L*.42,-L*.12,L*.06,L*.067,'#142e36');ellipse(c,L*.44,-L*.15,L*.021,L*.021,'#fff');line(c,L*.49,2,L*.65,0,'#32444a',1.2);if(hooked)ellipse(c,L*.64,0,2.3,3.3,'#203b42');c.restore()}
function drawSky(c,t){c.fillStyle=gradient(c,0,0,0,SURFACE,[[0,'#7ca9b6'],[.65,'#c7d7cd'],[1,'#f4dfb8']]);c.fillRect(0,0,W,SURFACE);const glow=c.createRadialGradient(784,140,5,784,140,125);glow.addColorStop(0,'#f7e7b280');glow.addColorStop(1,'#f7e7b200');c.fillStyle=glow;c.fillRect(600,30,360,240);ellipse(c,784,142,44,44,'#f7e6b8');
 path(c,p=>{p.moveTo(0,181);p.bezierCurveTo(160,147,213,174,315,158);p.bezierCurveTo(450,131,486,181,635,174);p.bezierCurveTo(810,149,1010,168,1200,138);p.lineTo(W,250);p.lineTo(0,250)},'#7f9d99');path(c,p=>{p.moveTo(0,206);p.bezierCurveTo(195,174,309,208,473,191);p.bezierCurveTo(730,164,860,220,1200,177);p.lineTo(W,SURFACE);p.lineTo(0,SURFACE)},'#567d7d');
 c.fillStyle='#e0ddbc';c.fillRect(898,138,12,39);path(c,p=>{p.moveTo(894,138);p.lineTo(919,138);p.lineTo(906,126)},'#8f6450');line(c,902,147,911,147,'#9a9a83',2);ellipse(c,906,177,22,3,'#486f70');
 for(let i=0;i<5;i++){const x=((i*253+t*(i%2?8:-6)+W*10)%(W+140))-70,y=100+i%3*13;line(c,x-7,y-2,x,y+2,'#557981',1.5);line(c,x,y+2,x+7,y-3,'#557981',1.5)}
}
function drawWater(c,t){c.fillStyle=gradient(c,0,SURFACE,0,H,[[0,'#70a6a4'],[.14,'#3f838b'],[.55,'#245c70'],[1,'#123548']]);c.fillRect(0,SURFACE,W,H-SURFACE);c.save();c.beginPath();c.rect(0,SURFACE,W,H-SURFACE);c.clip();
 for(let i=0;i<6;i++){c.fillStyle='#d7ead00b';c.beginPath();const x=180+i*230+Math.sin(t*.15+i)*20;c.moveTo(x,SURFACE);c.lineTo(x+26,SURFACE);c.lineTo(x+240,H);c.lineTo(x+75,H);c.fill()}
 for(let i=0;i<26;i++){const y=SURFACE+11+i*16,x=(i*139+Math.sin(t*.4+i)*25)%W;c.strokeStyle=`rgba(174,220,208,${.09*(1-i/28)})`;c.lineWidth=1;c.beginPath();c.ellipse(x,y,25+i*2,2,0,0,TAU);c.stroke()}
 for(let i=0;i<35;i++){const x=(i*97+Math.sin(t*.18+i)*14)%W,y=H-((t*(7+i%5)+i*89)%(H-SURFACE-15));c.strokeStyle='#d8eadb1b';c.lineWidth=.8;c.beginPath();c.arc(x,y,1.2+i%3*.65,0,TAU);c.stroke()}
 path(c,p=>{p.moveTo(0,759);for(let x=0;x<=W;x+=40)p.lineTo(x,751+Math.sin(x*.014)*11+Math.sin(x*.036)*4);p.lineTo(W,H);p.lineTo(0,H)},'#3d5c58');
 for(let i=0;i<39;i++){const x=(i*73)%W,h=20+i%7*8,base=766+Math.sin(x*.04)*7,sway=Math.sin(t*.9+i)*12;c.strokeStyle=i%2?'#5f8270':'#3b706c';c.lineWidth=3+i%3;c.beginPath();c.moveTo(x,base);c.bezierCurveTo(x-7,base-h*.3,x+sway+9,base-h*.7,x+sway,base-h);c.stroke()}
 for(let i=0;i<17;i++)ellipse(c,i*83,772+Math.sin(i*5)*10,10+i%4*7,3+i%3*2,i%2?'#608177':'#476961');c.restore();
 // Three depth tiers retain the original six fish rows.
 for(const [label,y]of [['2 LB',(ROWS[0]+ROWS[1])/2],['4 LB',(ROWS[2]+ROWS[3])/2],['6 LB',(ROWS[4]+ROWS[5])/2]]){text(c,label,31,y+4,'600 11px sans-serif','#b5d5ca7a');line(c,79,y-40,79,y+40,'#b5d5ca2a');line(c,74,y-40,79,y-40,'#b5d5ca2a');line(c,74,y+40,79,y+40,'#b5d5ca2a')}
}
function drawDock(c,right){c.save();if(right){c.translate(W,0);c.scale(-1,1)}for(const x of [39,168]){const worldX=right?W-x-9.5:x+9.5,bed=751+Math.sin(worldX*.014)*11+Math.sin(worldX*.036)*4;
 c.fillStyle=gradient(c,x,0,x+19,0,[[0,'#544d3e'],[.55,'#8b7d5c'],[1,'#615c49']]);c.fillRect(x,232,19,bed-232+5);
 c.fillStyle=gradient(c,0,SURFACE,0,bed,[[0,'#274e5080'],[1,'#123548bf']]);c.fillRect(x,SURFACE,19,bed-SURFACE+5);line(c,x+4,246,x+4,bed-3,'#d1b78020',1);
 // Silt covers the foot of each piling so it reads as embedded in the lakebed.
 ellipse(c,x+9.5,bed+5,18,6,'#3d5c58');}

 c.fillStyle='#544d3d';c.fillRect(0,230,206,14);c.fillStyle='#c6ac7d';c.fillRect(0,223,210,9);for(let x=8;x<200;x+=28){line(c,x,224,x,231,'#887558',1);ellipse(c,x+9,228,1.2,1.2,'#76664d')}c.fillStyle='#8c7554';c.fillRect(0,245,189,7);line(c,0,239,199,239,'#e0c59150',1);
 // A wicker catch basket, rather than an abstract score pile.
 c.fillStyle='#7e6547';c.beginPath();c.roundRect(35,199,38,26,4);c.fill();for(let x=39;x<71;x+=6)line(c,x,201,x,224,'#b69866',1);for(let y=205;y<225;y+=5)line(c,35,y,73,y,'#b69866',1);c.strokeStyle='#bda16d';c.lineWidth=3;c.beginPath();c.ellipse(54,200,20,5,0,0,TAU);c.stroke();c.restore()}
function drawAngler(c,p,g){const right=p.id===1,win=g.winner===p.id&&g.state!=='playing'&&g.state!=='title',motion=anglerPose(p,g),tilt=motion.tilt,t=g.time;c.save();if(right){c.translate(W,0);c.scale(-1,1)}c.translate(109,0);
 line(c,-17,210,-23,229,'#5a5d54',5);line(c,12,210,21,230,'#5a5d54',5);c.fillStyle='#786e56';c.fillRect(-23,207,44,5);
 // Thigh, bent knee, shin and boots read as a seated fisherman.
 line(c,0,199,23,207,'#4f625a',15);line(c,23,207,26,223,'#4f625a',11);c.fillStyle='#354c47';c.beginPath();c.roundRect(21,219,20,8,3);c.fill();
 c.save();c.translate(0,194);c.rotate(tilt);path(c,q=>{q.moveTo(-10,9);q.quadraticCurveTo(-17,-12,-10,-24);q.quadraticCurveTo(6,-30,15,-13);q.lineTo(15,9)},p.id?'#bb8257':'#5f9486');line(c,-7,-21,-8,7,p.id?'#e6ba7d':'#a3c5a0',4);
 if(win){line(c,-5,-16,14,-5,p.id?'#b77d56':'#639781',8);line(c,14,-5,37,-3,'#d6b48f',6);ellipse(c,37,-3,5,4,'#e4c5a1')}
 // The free arm follows the rotating handle; the other hand keeps its grip on the pole.
 const crankX=32+Math.cos(motion.crank)*6*motion.reel,crankY=3+Math.sin(motion.crank)*6*motion.reel;
 line(c,-6,-16,7,0,p.id?'#b77d56':'#639781',8);line(c,7,0,crankX,crankY,'#d6b48f',6);ellipse(c,crankX,crankY,4.5,4,'#e4c5a1');
 const shoulder={x:7,y:-16},hand=win?{x:30,y:-55+Math.sin(t*5)*3}:{x:37,y:-3};line(c,shoulder.x,shoulder.y,19,win?-39:-5,p.id?'#c89565':'#7bad94',9);line(c,19,win?-39:-5,hand.x,hand.y,'#d6b48f',7);ellipse(c,hand.x,hand.y,5,4,'#e4c5a1');
 ellipse(c,3,-37,11,14,'#dbb28e');path(c,q=>{q.moveTo(10,-42);q.lineTo(18,-35);q.lineTo(10,-31)},'#dbb28e');line(c,10,-38,12,-38,'#334a44',1.5);line(c,9,-29,14,-30,'#875c4c',1);c.fillStyle='#586756';c.beginPath();c.roundRect(-11,-53,27,12,5);c.fill();line(c,-18,-42,22,-42,'#d5c28b',4);line(c,-9,-48,14,-48,p.id?'#9b694e':'#a1b285',3);c.restore();c.restore();
 // Pole is drawn in world coordinates, and the line begins at its real tip.
 const tip=rodTip(p,g),handX=p.id?W-motion.hand.x:motion.hand.x,handY=motion.hand.y;c.strokeStyle='#4b5c47';c.lineWidth=4;c.beginPath();c.moveTo(handX-12*(p.id?-1:1),handY+10);c.quadraticCurveTo((handX+tip.x)/2,110+motion.fight*24-motion.lift*15,tip.x,tip.y);c.stroke();c.strokeStyle='#d5c383';c.lineWidth=1.3;c.stroke();const side=p.id?-1:1,spoolX=handX-side*5,spoolY=handY+6;
 ellipse(c,spoolX,spoolY,7,7,'#324e50');ellipse(c,spoolX,spoolY,3.8,3.8,'#b4b6a0');
 const handleX=spoolX+side*Math.cos(motion.crank)*6*motion.reel,handleY=spoolY+Math.sin(motion.crank)*6*motion.reel;
 line(c,spoolX,spoolY,handleX,handleY,'#ddcc9d',2);ellipse(c,handleX,handleY,2.3,2.3,'#e4c5a1')}
function drawLine(c,p,g){const tip=rodTip(p,g);c.strokeStyle=p.id?'#f8d29d9c':'#d5f1dfac';c.lineWidth=1.35;c.beginPath();c.moveTo(tip.x,tip.y);c.quadraticCurveTo(tip.x+(p.x-tip.x)*.65+Math.sin(g.time*2)*2,(tip.y+p.y)/2,p.x-10,p.y-14);c.stroke();c.save();c.translate(p.x,p.y);c.strokeStyle='#e4dfbb';c.lineWidth=2.2;c.lineJoin='round';c.beginPath();c.moveTo(-10,-14);c.lineTo(-10,0);c.quadraticCurveTo(-10,9,-3,9);c.quadraticCurveTo(4,9,4,2);c.lineTo(0,0);c.stroke();if(p.fish===null)ellipse(c,1,-1,3.2,2,'#d4a08c');c.restore()}
function drawShark(c,s,t){c.save();c.translate(s.x,s.y);c.scale(s.dir,1);const wag=Math.sin(t*4)*7,open=s.state==='bite'?Math.sin(clamp(s.age/.23,0,1)*Math.PI*.7)*15:s.state==='chew'?Math.max(0,Math.sin(s.age*22))*7:0;
 path(c,p=>{p.moveTo(-71,-4);p.lineTo(-122,-37+wag);p.quadraticCurveTo(-114,-4,-99,4);p.lineTo(-119,27+wag);p.quadraticCurveTo(-91,21,-71,4)},'#416778');path(c,p=>{p.moveTo(-14,-20);p.lineTo(1,-66);p.quadraticCurveTo(8,-36,28,-22)},'#3b6072');path(c,p=>{p.moveTo(-8,8);p.lineTo(-24,44);p.quadraticCurveTo(0,32,31,10)},'#3a6577');
 const body=gradient(c,0,-23,0,23,[[0,'#3c6074'],[.45,'#6d969f'],[.73,'#99b6b2'],[1,'#c2cec0']]);path(c,p=>{p.moveTo(-83,-1);p.quadraticCurveTo(-43,-23,19,-24);p.quadraticCurveTo(69,-24,98,-6);p.quadraticCurveTo(107,1,91,6);p.lineTo(64,8);p.quadraticCurveTo(80,10,92,10+open);p.quadraticCurveTo(58,29,8,23);p.quadraticCurveTo(-38,18,-83,4)},body);
 if(open>1){path(c,p=>{p.moveTo(60,5);p.lineTo(95,5);p.lineTo(91,11+open);p.quadraticCurveTo(77,16,60,5)},'#172e3b');for(let x=68;x<94;x+=6)path(c,p=>{p.moveTo(x,5);p.lineTo(x+3,11);p.lineTo(x+5,5)},'#f1edcf');for(let x=76;x<92;x+=7)path(c,p=>{p.moveTo(x,10+open);p.lineTo(x+3,5+open);p.lineTo(x+5,10+open)},'#e1e2cc')}
 line(c,60,5,93,6,'#385e6a',1.4);for(let i=0;i<3;i++){c.strokeStyle='#3e6674';c.lineWidth=1.6;c.beginPath();c.moveTo(41-i*7,-12);c.quadraticCurveTo(35-i*7,0,40-i*7,10);c.stroke()}ellipse(c,73,-9,3.5,3,'#1c3540');ellipse(c,74,-10,1,1,'#c5d8d0');line(c,92,-7,96,-6,'#3f6773',1);c.restore()}
function drawSurface(c,t){for(let i=0;i<2;i++){c.strokeStyle=i?'#d8e4c04a':'#bbe0cc86';c.lineWidth=i?1:2;c.beginPath();for(let x=0;x<=W;x+=8){const y=SURFACE+Math.sin(x*.028+t*1.7+i)*2+i*5;if(x)c.lineTo(x,y);else c.moveTo(x,y)}c.stroke()}for(let i=0;i<10;i++)line(c,650+i*25+Math.sin(t+i)*7,SURFACE+7+i*5,697+i*19,SURFACE+7+i*5,'#eedfa72a',1.5)}
function drawHud(c,g){const first=priority(g);for(const p of g.players){const x=p.id?W-248:28,color=p.id?'#f0be83':'#bde1c6',label=g.mode==='cpu'?(p.id?'CPU':'YOU'):`PLAYER ${p.id+1}`;c.fillStyle='#183b43dd';c.beginPath();c.roundRect(x,22,220,83,12);c.fill();line(c,x+14,23,x+205,23,color+'65',1);text(c,label,x+16,45,'600 11px sans-serif',color);text(c,String(p.score).padStart(2,'0'),x+15,84,'600 35px sans-serif','#f4ecd4');text(c,'LB',x+65,82,'600 11px sans-serif',color);text(c,p.caught+' landed',x+202,48,'11px sans-serif','#a7c5c3','right');c.fillStyle='#30565a';c.fillRect(x+96,71,107,6);c.fillStyle=color;c.fillRect(x+96,71,107*Math.min(1,p.score/GOAL),6);if(p.fish!==null){const f=g.fish[p.fish],status=first===p?(p.id&&g.mode==='cpu'?(p.reeling?'REELING':'FISH ON'):p.id?'ENTER · FAST REEL':'SPACE · FAST REEL'):'WAITING FOR REEL';c.fillStyle='#21464ee8';c.beginPath();c.roundRect(x,109,220,24,6);c.fill();text(c,`${f.weight} LB · ${status}`,x+110,125,'600 11px sans-serif',color,'center')}else if(g.state==='playing')text(c,p.id&&g.mode==='cpu'?'WATCH YOUR RIVAL':p.id?'ARROWS · MOVE LINE':g.mode==='cpu'?'WASD / ARROWS · MOVE LINE':'WASD · MOVE LINE',x+110,124,'10px sans-serif','#3d6265','center')}
 text(c,'FISHING DERBY',W/2,49,'600 23px sans-serif','#264b53','center');text(c,'FIRST TO 99 LB',W/2,72,'600 11px sans-serif','#4b6e70','center');const minutes=Math.floor(g.elapsed/60),seconds=Math.floor(g.elapsed%60);text(c,`${minutes}:${String(seconds).padStart(2,'0')}`,W/2,92,'11px sans-serif','#587b7e','center');
 if(g.state==='celebrating'||g.state==='over'){const who=g.mode==='cpu'?(g.winner===0?'YOU WIN!':'CPU WINS'):`PLAYER ${g.winner+1} WINS`;c.fillStyle='#e8e2bded';c.beginPath();c.roundRect(437,154,326,57,14);c.fill();text(c,who,600,191,'600 25px sans-serif','#2a5256','center')}
}
export function render(c,g,{effects=[],showHud=true}={}){c.save();c.clearRect(0,0,W,H);drawSky(c,g.time);drawWater(c,g.time);for(const f of g.fish)f.animTime=g.time;
 for(const f of g.fish)if(f.state==='free')drawFish(c,f,{angle:Math.sin(g.time*1.4+f.phase)*.025});
 for(const p of g.players)drawLine(c,p,g);
 for(const f of g.fish)if(f.state==='hooked'){const p=g.players[f.owner];c.save();c.translate(p.x,p.y);c.rotate(f.angle);drawFish(c,f,{x:-f.dir*f.length*.65,y:2,hooked:true,opacity:.96});c.restore()}
 drawShark(c,g.shark,g.time);
 for(const f of g.fish){if(f.state==='landed'){const u=clamp(f.age/.85,0,1),endX=f.owner?W-54:54;drawFish(c,f,{x:f.startX+(endX-f.startX)*u,y:f.startY+(207-f.startY)*u-Math.sin(u*Math.PI)*115,angle:f.angle+f.dir*u*2,scale:1-u*.45,opacity:1-clamp((f.age-.85)/.2,0,1)})}if(f.state==='eaten'){const u=clamp(f.age/.3,0,1);drawFish(c,f,{x:f.x+(g.shark.x+g.shark.dir*86-f.x)*u,y:f.y+(g.shark.y+8-f.y)*u,angle:f.angle*(1-u),scale:1-u,opacity:1-u})}}
 drawSurface(c,g.time);drawDock(c,false);drawDock(c,true);for(const p of g.players)drawAngler(c,p,g);for(const e of effects){const a=clamp(e.life/e.duration,0,1);if(e.text){text(c,e.text,e.x,e.y,'600 20px sans-serif',`rgba(32,77,80,${a})`,'center')}else if(e.kind==='bubble'){c.strokeStyle=`rgba(208,237,223,${a*.75})`;c.lineWidth=1.4;c.beginPath();c.arc(e.x,e.y,e.r,0,TAU);c.stroke()}else ellipse(c,e.x,e.y,e.r,e.r*1.8,`rgba(207,235,219,${a})`)}if(showHud)drawHud(c,g);c.restore()}
