import {W,H,SURFACE,ROWS,GOAL,WEEDS,TROPHY_WEIGHT,TUNA_WEIGHT,seabed,mouth,clamp} from './model.mjs?v=full-screen';
export const FISH_COLORS={2:['#7dabad','#c2d8c0','#4d7d8d'],4:['#c79745','#e9d79a','#87613b'],6:['#bc6f5d','#e1b99a','#794e4f'],8:['#2c4f7a','#c9d3dc','#13203a'],10:['#3456b8','#d3dbe8','#17246a']};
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
// ---- Trophy: a blue marlin, traced from a NOAA Fisheries reference illustration. Outline points are
// in that illustration's pixel space (fish facing left, mouth at x=175, midline y=280) and mapped
// so the mouth sits on the hook point. A thin spear bill, a tall front dorsal lobe running into a
// long low notched dorsal, long narrow pectorals, streamer pelvics and a deeply forked crescent tail.
// Navy back with pale blue bars, a bronze-olive band and a silver belly.
function marlinPath(c,P,pts,closed=true){c.beginPath();const pt=i=>P(pts[i][0],pts[i][1]);let [x0,y0]=pt(0);c.moveTo(x0,y0);for(let i=1;i<pts.length;i++){const [x,y]=pt(i);if(pts[i][2]||i===pts.length-1&&!closed)c.lineTo(x,y);else{const [nx,ny]=pt((i+1)%pts.length);c.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2)}}if(closed)c.closePath()}
const MARLIN={body:[[176,268,1],[205,252],[250,232],[320,222],[420,230],[520,246],[600,262],[655,270],[692,272,1],[692,287,1],[655,288],[600,294],[530,312],[450,326],[360,332],[290,326],[235,312],[195,296],[176,285,1]],
 bill:[[182,265,1],[120,269],[15,273,1],[120,277],[182,283,1]],jaw:[[205,287,1],[160,288],[124,287,1],[165,292],[208,295,1]],
 dorsal:[[246,236,1],[262,190],[284,140],[300,117,1],[304,150],[316,186],[334,207],[380,208],[430,216],[480,226],[525,238],[560,255,1],[530,258],[420,240],[320,232]],
 dorsal2:[[588,266,1],[606,248,1],[624,268,1]],anal:[[448,322,1],[468,345],[492,376,1],[500,346],[526,318,1]],anal2:[[586,296,1],[604,314,1],[620,293,1]],
 pectoral:[[262,304,1],[300,296],[340,289],[380,284,1],[342,296],[302,306],[266,314,1]],
 tail:[[678,266,1],[712,242],[748,206],[787,171,1],[762,214],[738,254],[722,279,1],[738,306],[760,352],[783,403,1],[746,364],[712,318],[678,294,1]]};
function drawMarlin(c,f,{x,y,angle,scale,hooked,opacity}){const L=f.length,t=f.animTime||0,beat=(f.phase||0)+t*(hooked?13:6.5),swing=Math.sin(beat),k=2.4/770,P=(ix,iy)=>[L*(.65-(ix-175)*k),L*(iy-280)*k];
 c.save();c.globalAlpha*=opacity;c.translate(x,y);c.rotate(angle);c.scale(f.dir*scale,scale);
 const navy='#17246a',fin='#1b2a6e',finLight='#5d7fd6';
 // Tail: its sweep foreshortens slightly about the root.
 {const [rx]=P(690,280),turn=1-(hooked?.6:.48)*(.5+.5*swing),flex=1+.08*Math.cos(beat),bend=Math.cos(beat)*(hooked?4:2.2);c.save();c.translate(rx,bend);c.scale(turn,flex);c.translate(-rx,0);marlinPath(c,P,MARLIN.tail);c.fillStyle=gradient(c,...P(690,280),...P(780,280),[[0,navy],[1,'#1e2c70']]);c.fill();c.save();c.clip();c.strokeStyle='rgba(120,150,230,.35)';c.lineWidth=.7;for(const [ex,ey] of [[770,190],[755,228],[755,335],[770,380]]){const [a,b]=P(688,280),[e,g]=P(ex,ey);c.beginPath();c.moveTo(a,b);c.lineTo(e,g);c.stroke()}c.restore();c.restore()}
 // Fins behind the body: the sail-like dorsal, second dorsal and anal fins.
 const [,dy]=P(300,232);c.save();c.translate(0,dy);c.scale(1,.9+.1*Math.sin(beat*.5+.6));c.translate(0,-dy);marlinPath(c,P,MARLIN.dorsal);c.fillStyle=gradient(c,...P(300,230),...P(300,120),[[0,'#22348a'],[1,fin]]);c.fill();c.save();c.clip();c.strokeStyle='rgba(110,150,240,.45)';c.lineWidth=.8;for(let ix=262;ix<550;ix+=11){const top=ix<300?118+(300-ix)*2.6:ix<334?118+(ix-300)*2.6:207+(ix-334)*.21,[a,b]=P(ix+12,236),[e,g]=P(ix,top);c.beginPath();c.moveTo(a,b);c.lineTo(e,g);c.stroke()}c.restore();
 c.strokeStyle='#0f1847';c.lineWidth=.8;c.beginPath();for(let ix=336;ix<556;ix+=7){const iy=207+(ix-334)*.215,[a,b]=P(ix,iy),[e,g]=P(ix+3.5,iy-3);c.moveTo(a,b);c.lineTo(e,g)}c.stroke();c.restore();
 for(const part of ['dorsal2','anal2']){marlinPath(c,P,MARLIN[part]);c.fillStyle=fin;c.fill()}
 {const [ax,ay]=P(486,322);c.save();c.translate(ax,ay);c.rotate(Math.sin(beat-.8)*.16);c.translate(-ax,-ay);marlinPath(c,P,MARLIN.anal);c.fillStyle=gradient(c,...P(480,320),...P(490,376),[[0,'#b8c4dc'],[1,'#6f86bf']]);c.fill();c.restore()}
 // Spear bill and short lower jaw.
 marlinPath(c,P,MARLIN.jaw);c.fillStyle='#2a3a6e';c.fill();marlinPath(c,P,MARLIN.bill);c.fillStyle=gradient(c,...P(100,266),...P(100,280),[[0,'#14205a'],[.5,'#3a54a8'],[1,'#1c2b6a']]);c.fill();
 // Body: navy back, blue upper flank, bronze-olive band, silver belly.
 marlinPath(c,P,MARLIN.body);c.fillStyle=gradient(c,...P(400,222),...P(400,332),[[0,'#141f5a'],[.22,'#2c4aa8'],[.4,'#4a68b8'],[.5,'#8d9468'],[.57,'#b3b79a'],[.68,'#d7dbe0'],[1,'#f3f5f7']]);c.fill();c.strokeStyle='rgba(15,24,70,.5)';c.lineWidth=.8;c.stroke();
 c.save();marlinPath(c,P,MARLIN.body);c.clip();
 // Pale blue vertical bars, a darker head cap and a travelling sheen.
 c.lineCap='round';for(let ix=262;ix<650;ix+=29){const [a,b]=P(ix,228),[e,g]=P(ix-5,300);c.strokeStyle='rgba(150,195,255,.5)';c.lineWidth=L*.018;c.beginPath();c.moveTo(a,b);c.lineTo(e,g);c.stroke()}c.lineCap='butt';
 c.fillStyle=gradient(c,...P(190,250),...P(250,250),[[0,'rgba(18,28,80,.55)'],[1,'rgba(18,28,80,0)']]);c.fillRect(...P(170,220),L*.3,L*.12);
 const u=((t*.16+(f.phase||0))%1.6)-.3,[sx]=P(175+u*520,280);c.fillStyle=gradient(c,sx-L*.2,0,sx+L*.2,0,[[0,'rgba(220,235,255,0)'],[.5,'rgba(220,235,255,.3)'],[1,'rgba(220,235,255,0)']]);c.fillRect(sx-L*.2,-L*.3,L*.4,L*.6);c.restore();
 // Peduncle keel, gill cover, eye and mouth line.
 marlinPath(c,P,[[650,276,1],[700,279,1],[650,283,1]]);c.fillStyle='#22306e';c.fill();
 {const [a,b]=P(248,252),[cx,cy]=P(262,284),[e,g]=P(250,314);c.strokeStyle='rgba(20,28,70,.55)';c.lineWidth=.9;c.beginPath();c.moveTo(a,b);c.quadraticCurveTo(cx,cy,e,g);c.stroke()}
 {const [a,b]=P(178,286),[e,g]=P(215,292);line(c,a,b,e,g,'#1c2550',.9)}
 {const [ex,ey]=P(203,275);ellipse(c,ex,ey,L*.034,L*.032,'#d9dfe6');ellipse(c,ex,ey,L*.024,L*.024,'#0b1220');ellipse(c,ex+L*.008,ey-L*.009,L*.007,L*.007,'#fff')}
 // Long narrow pectoral and streamer pelvics, lying back along the body; they move only a little.
 {const out=.5+.5*Math.sin(t*(hooked?11:5)+(f.phase||0)*1.7),[rx,ry]=P(266,308);c.save();c.translate(rx,ry);c.rotate(.05+(hooked?.62:.45)*out);c.scale(.85+.2*out,.8+.5*out);c.translate(-rx,-ry);marlinPath(c,P,MARLIN.pectoral);c.fillStyle=gradient(c,...P(266,300),...P(380,290),[[0,'#2c3f8c'],[1,fin]]);c.fill();c.restore();
  c.strokeStyle='rgba(170,190,225,.85)';c.lineWidth=L*.012;c.lineCap='round';for(const [n,[ex,ey]] of [[384,368],[368,374]].entries()){const w=Math.sin(t*(hooked?9:4.5)+n*.9+(f.phase||0)),[a,b]=P(286,322),[c1x,c1y]=P(318,336+w*10),[c2x,c2y]=P(350,352-w*12),[e,g]=P(ex,ey+w*14);c.beginPath();c.moveTo(a,b);c.bezierCurveTo(c1x,c1y,c2x,c2y,e,g);c.stroke()}c.lineCap='butt'}
 if(hooked){const [hx,hy]=P(176,282);ellipse(c,hx,hy,2.3,3.3,'#203b42')}
 c.restore()}
// ---- Trophy: a bluefin tuna. A deep torpedo body with a pointed snout and large eye, a low spiny first
// dorsal, sickle second dorsal and anal fins, rows of yellow finlets, a keeled tail stalk and a stiff
// crescent tail. Tuna swim with the body nearly rigid and a fast, powerful tail beat.
function drawTuna(c,f,{x,y,angle,scale,hooked,opacity}){const L=f.length,t=f.animTime||0,beat=(f.phase||0)+t*(hooked?20:13),swing=Math.sin(beat);
 c.save();c.globalAlpha*=opacity;c.translate(x,y);c.rotate(angle);c.scale(f.dir*scale,scale);
 const navy='#13203a',steel='#2c4f7a',silver='#c3ccd4',belly='#eef1f3',yellow='#f2c84b',dark='#1a2438';
 const top=u=>-L*(.33*Math.sin(Math.PI*Math.min(1,Math.max(0,(u+.75)/1.47)))**.85+.035),bot=u=>L*(.3*Math.sin(Math.PI*Math.min(1,Math.max(0,(u+.75)/1.47)))**.85+.035);
 // Stiff crescent tail with a fast, strong sweep.
 {const root=-L*.76,turn=1-(hooked?.55:.45)*(.5+.5*swing),bend=Math.cos(beat)*(hooked?2.5:1.2),reach=-L*.36*turn,span=L*.5;c.fillStyle=gradient(c,root,0,root+reach,0,[[0,dark],[1,'#2a3956']]);c.beginPath();c.moveTo(root+3,-L*.04);
  c.bezierCurveTo(root+reach*.3,-L*.14+bend*.3,root+reach*.65,-span*.72+bend*.8,root+reach,-span+bend);c.bezierCurveTo(root+reach*.8,-span*.55+bend,root+reach*.6,-L*.12+bend*.7,root+reach*.55,bend*.5);
  c.bezierCurveTo(root+reach*.6,L*.12+bend*.7,root+reach*.8,span*.55+bend,root+reach*.98,span*.98+bend);c.bezierCurveTo(root+reach*.65,span*.72+bend*.8,root+reach*.3,L*.14+bend*.3,root+3,L*.04);c.closePath();c.fill()}
 // Sickle second dorsal and anal fins (behind the body), low spiny first dorsal.
 const sickle=(bx,sgn)=>{c.beginPath();c.moveTo(bx+L*.06,sgn*(-top(bx/L)*0+0)+(sgn<0?top(bx/L+.06):bot(bx/L+.06))*.92);c.quadraticCurveTo(bx-L*.04,sgn*L*.42,bx-L*.2,sgn*L*.5);c.quadraticCurveTo(bx-L*.1,sgn*L*.34,bx-L*.12,(sgn<0?top(bx/L-.12):bot(bx/L-.12))*.92);c.closePath()};
 sickle(-L*.08,-1);c.fillStyle=gradient(c,0,-L*.28,0,-L*.5,[[0,steel],[1,'#7b7a4e']]);c.fill();sickle(-L*.12,1);c.fillStyle=gradient(c,0,L*.26,0,L*.5,[[0,silver],[1,'#9a9564']]);c.fill();
 c.fillStyle=navy;c.beginPath();c.moveTo(L*.22,top(.22)*.95);c.lineTo(L*.16,-L*.46);c.lineTo(L*.1,-L*.43);c.lineTo(L*.04,-L*.41);c.lineTo(-L*.02,-L*.38);c.lineTo(-L*.06,top(-.06)*.95);c.closePath();c.fill();
 // Body: navy back, steel-blue upper flank, silver sides and belly.
 const body=q=>{q.moveTo(L*.74,0);for(let u=.72;u>=-.76;u-=.04)q.lineTo(L*u,top(u));for(let u=-.76;u<=.72;u+=.04)q.lineTo(L*u,bot(u));q.closePath()};
 path(c,body,gradient(c,0,-L*.36,0,L*.33,[[0,navy],[.28,steel],[.47,'#7f9bb5'],[.58,silver],[1,belly]]));c.strokeStyle='rgba(15,24,45,.5)';c.lineWidth=.9;c.stroke();
 c.save();path(c,body,'rgba(0,0,0,0)');c.clip();
 // A metallic iridescent band, pale spots on the lower flank and a travelling sheen.
 c.fillStyle=gradient(c,0,-L*.14,0,-L*.04,[[0,'rgba(120,200,230,0)'],[.5,'rgba(120,200,230,.28)'],[1,'rgba(120,200,230,0)']]);c.fillRect(-L*.8,-L*.16,L*1.6,L*.14);
 for(let i=0;i<11;i++)for(let j=0;j<3;j++){const px=L*(.34-i*.09),py=L*(.04+j*.055);ellipse(c,px,py,L*.012,L*.022,'rgba(240,245,250,.45)')}
 const u=((t*.2+(f.phase||0))%1.6)-.3,sx=L*(.7-u*1.6);c.fillStyle=gradient(c,sx-L*.2,0,sx+L*.2,0,[[0,'rgba(230,240,255,0)'],[.5,'rgba(230,240,255,.3)'],[1,'rgba(230,240,255,0)']]);c.fillRect(sx-L*.2,-L*.4,L*.4,L*.8);c.restore();
 // Yellow finlets along the top and bottom of the tail stalk, fluttering.
 for(let i=0;i<8;i++){const u=-.3-i*.055,fl=Math.sin(beat+i*.7)*.12;for(const sgn of [-1,1]){if(sgn>0&&i===0)continue;const bx=L*u,by=sgn<0?top(u):bot(u);c.save();c.translate(bx,by);c.rotate(sgn*(-.35+fl));c.fillStyle=yellow;c.beginPath();c.moveTo(0,0);c.lineTo(-L*.045,sgn*L*.055);c.lineTo(-L*.05,0);c.closePath();c.fill();c.strokeStyle='rgba(60,50,20,.5)';c.lineWidth=.5;c.stroke();c.restore()}}
 // Keel on the tail stalk.
 path(c,q=>{q.moveTo(-L*.6,-L*.012);q.lineTo(-L*.8,0);q.lineTo(-L*.6,L*.012)},dark);
 // Pectoral fin: strokes out and folds back in.
 {const out=.5+.5*Math.sin(t*(hooked?12:6)+(f.phase||0)*1.7);c.save();c.translate(L*.34,L*.02);c.rotate(.1+(hooked?.55:.4)*out);c.scale(.85+.2*out,.8+.45*out);c.fillStyle=gradient(c,0,0,-L*.32,0,[[0,steel],[1,navy]]);c.beginPath();c.moveTo(0,-L*.03);c.bezierCurveTo(-L*.12,-L*.05,-L*.24,-L*.02,-L*.34,L*.05);c.bezierCurveTo(-L*.2,L*.04,-L*.1,L*.04,0,L*.03);c.closePath();c.fill();c.restore()}
 // Head: gill cover, mouth line and the large eye.
 c.strokeStyle='rgba(20,28,50,.55)';c.lineWidth=1;c.beginPath();c.moveTo(L*.4,-L*.22);c.quadraticCurveTo(L*.3,0,L*.4,L*.2);c.stroke();line(c,L*.73,L*.015,L*.6,L*.05,'#1a2230',1);
 ellipse(c,L*.53,-L*.06,L*.058,L*.056,'#d7dde3');ellipse(c,L*.535,-L*.06,L*.04,L*.04,'#0b1220');ellipse(c,L*.548,-L*.074,L*.012,L*.012,'#fff');if(hooked)ellipse(c,L*.66,0,2.3,3.3,'#203b42');
 c.restore()}
// ---- Crab: walks sideways along the seabed on jointed legs, claws raised and snapping now and then.
function drawCrab(c,k,g){const x=k.x,y=seabed(x)+3,walking=k.pause<=0,step=k.walk*14,bob=walking?Math.abs(Math.sin(step))*1.2:0,body='#c4553a';
 softShadow(c,x,y+4,38,5,.4);c.save();c.translate(x,y-15.5-bob*1.3);c.scale(1.3,1.3);
 for(const s of [-1,1])for(let i=0;i<4;i++){const ph=step+i*1.6+(s>0?Math.PI:0),lift=walking?Math.max(0,Math.sin(ph))*4:0,swing=walking?Math.cos(ph)*2:0,hx=s*(9+i*1.6),hy=1+i*1.6,kx=s*(18+i*2.2)+swing,ky=-5+i*2.4-lift,fx=s*(23+i*2.6)+swing*1.4,fy=14+bob-lift*.6;
  limb(c,hx,hy,kx,ky,3.6,3,shade(body,.12));limb(c,kx,ky,fx,fy,3,1.4,shade(body,.2))}
 // Claws: arm segments up to a wrist, then a proper chela: a swollen palm, a fixed lower finger, and a
 // hinged upper finger (dactyl) whose dark tip meets it. The left claw snaps; the right one grips the sign.
 const tipCol='#3b1c14';
 // Arm joints for the right side (mirrored for the left). The pincer continues straight along the forearm;
 // the sign-holding right arm reaches outward so its pincer closes across the upright stick.
 const ARM={free:{ex:17,ey:-14,wx:16,wy:-21},hold:{ex:14,ey:-11,wx:21,wy:-15}},armAng=a=>Math.atan2(a.wy-a.ey,a.wx-a.ex);
 for(const s of [-1,1]){const a=s>0?ARM.hold:ARM.free;limb(c,s*8,-3,s*a.ex,a.ey,4.4,4,body);limb(c,s*a.ex,a.ey,s*a.wx,a.wy,4,4.4,body)}
 const holdAng=armAng(ARM.hold),gx=ARM.hold.wx+12.5*Math.cos(holdAng),gy=ARM.hold.wy+12.5*Math.sin(holdAng);
 // A little wooden sign reading "Kelly", its stick held between the right claw's fingers; it sways as the crab walks.
 {const sway=walking?Math.sin(step*.5)*.07:Math.sin(k.claw*1.1)*.025;c.save();c.translate(gx,gy);c.rotate(sway);
  line(c,0,5,0,-26,'#6b4a2b',2.2);line(c,-.5,5,-.5,-26,'rgba(255,230,190,.25)',.7);
  c.translate(0,-32);c.fillStyle=gradient(c,0,-7,0,7,[[0,'#e8c992'],[1,'#b98c55']]);c.beginPath();c.roundRect(-17,-7,34,14,2);c.fill();
  c.strokeStyle='#5a3c22';c.lineWidth=1.1;c.stroke();ellipse(c,0,5,1,1,'#4a3220');
  c.fillStyle='#3a2414';c.font='700 10px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('Kelly',0,.5);c.restore()}
 for(const s of [-1,1]){const holding=s>0,arm=holding?ARM.hold:ARM.free,ang=armAng(arm),open=holding?.2:.08+.42*Math.max(0,Math.sin(k.claw*2.3+s*1.4))**3,
  edge='rgba(90,30,20,.55)',finger=(x0,x1)=>gradient(c,x0,0,x1,0,[[0,shade(body,.05)],[.65,shade(body,.2)],[1,tipCol]]);
  c.save();c.translate(s*arm.wx,arm.wy);c.scale(s,1);c.rotate(ang);c.strokeStyle=edge;c.lineWidth=.7;
  // fixed finger (pollex), curving up to its tip
  c.fillStyle=finger(8,17.5);c.beginPath();c.moveTo(7.5,3.6);c.quadraticCurveTo(14,3.8,17.4,-.3);c.quadraticCurveTo(13.5,1.2,8,-.1);c.closePath();c.fill();c.stroke();
  // palm (propodus)
  c.fillStyle=gradient(c,0,-6,0,6,[[0,lit(body,.35)],[.55,body],[1,shade(body,.35)]]);c.beginPath();c.moveTo(-2.5,-2.4);c.bezierCurveTo(0,-6.6,7.6,-6.6,9.2,-2.6);c.lineTo(9.2,1.6);c.bezierCurveTo(7,6.4,0,6.4,-2.5,2.4);c.closePath();c.fill();c.stroke();
  ellipse(c,3,-3.2,2.2,1,'rgba(255,225,200,.35)');
  // movable finger (dactyl), hinged at the top of the palm
  c.save();c.translate(8.6,-2.6);c.rotate(-open);c.fillStyle=finger(0,9);c.beginPath();c.moveTo(-.6,-2.5);c.quadraticCurveTo(6.6,-3.4,8.8,2.3);c.quadraticCurveTo(5,1.4,-.6,1.9);c.closePath();c.fill();c.stroke();c.restore();
  c.restore()}
 for(const s of [-1,1]){line(c,s*4,-7,s*5.5,-14,shade(body,.25),1.6);ellipse(c,s*5.5,-15,2,2,'#141414');ellipse(c,s*5.1,-15.6,.6,.6,'#fff')}
 const g2=c.createRadialGradient(-4,-6,1,0,0,18);g2.addColorStop(0,lit(body,.38));g2.addColorStop(.6,body);g2.addColorStop(1,shade(body,.4));c.fillStyle=g2;c.beginPath();c.moveTo(-15,2);c.quadraticCurveTo(-16,-9,0,-10);c.quadraticCurveTo(16,-9,15,2);c.quadraticCurveTo(10,8,0,8);c.quadraticCurveTo(-10,8,-15,2);c.fill();
 c.strokeStyle='rgba(90,30,20,.5)';c.lineWidth=.8;c.stroke();for(const [sx,sy] of [[-7,-4],[5,-6],[-2,1],[8,0],[-10,-1]])ellipse(c,sx,sy,1.2,.9,'rgba(255,220,190,.35)');line(c,-3,6,3,6,'rgba(70,20,15,.5)',1);
 c.restore()}

export function drawFish(c,f,{x=f.x,y=f.y,angle=0,scale=1,hooked=false,opacity=1}={}){if(f.trophy)return (f.kind==='tuna'?drawTuna:drawMarlin)(c,f,{x,y,angle,scale,hooked,opacity});const L=f.length,col=FISH_COLORS[f.weight]??FISH_COLORS[6];c.save();c.globalAlpha*=opacity;c.translate(x,y);c.rotate(angle);c.scale(f.dir*scale,scale);const beat=(f.phase||0)+(f.animTime||0)*(hooked?18:10),swing=Math.sin(beat);
 // Tail: a slim peduncle opening into two rounded lobes with a notch, membrane between fin rays.
 // Seen from the side, the side-to-side beat reads as the tail turning toward and away from us:
 // it foreshortens and flexes rather than flapping up and down.
 {const root=-L*.66,turn=1-(hooked?.42+.22*(f.struggle??0):.3)*(.5+.5*swing),bend=Math.cos(beat)*(hooked?4.5:2),tip=-L*.56*turn,U={x:root+tip,y:-L*.44+bend},D={x:root+tip*.97,y:L*.44+bend},N={x:root+tip*.62,y:bend*.8+1};
  const fin=gradient(c,root,0,root+tip,0,[[0,col[2]],[.55,col[2]+'d8'],[1,col[0]+'a8']]);c.fillStyle=fin;c.beginPath();c.moveTo(root+2,-L*.075);c.bezierCurveTo(root+tip*.35,-L*.1,root+tip*.75,-L*.3+bend*.6,U.x,U.y);c.quadraticCurveTo(root+tip*.8,-L*.16+bend,N.x,N.y);c.quadraticCurveTo(root+tip*.8,L*.17+bend,D.x,D.y);c.bezierCurveTo(root+tip*.75,L*.3+bend*.6,root+tip*.35,L*.11,root+2,L*.085);c.closePath();c.fill();
  c.strokeStyle=col[2]+'b0';c.lineWidth=.6;for(let k=0;k<7;k++){const u=k/6,ex=k<3?U.x+(N.x-U.x)*(u/.5):N.x+(D.x-N.x)*((u-.5)/.5),ey=k<3?U.y+(N.y-U.y)*(u/.5):N.y+(D.y-N.y)*((u-.5)/.5);c.beginPath();c.moveTo(root+1,(u-.5)*L*.12);c.quadraticCurveTo(root+tip*.5,(u-.5)*L*.42+bend*.5,ex,ey);c.stroke()}
  c.strokeStyle=col[1]+'70';c.lineWidth=.9;c.beginPath();c.moveTo(U.x,U.y);c.quadraticCurveTo(root+tip*.8,-L*.16+bend,N.x,N.y);c.quadraticCurveTo(root+tip*.8,L*.17+bend,D.x,D.y);c.stroke()}
 // Dorsal fin: soft, rounded and rayed, its edge rippling gently.
 {const t=f.animTime||0,base=[[-L*.4,-L*.25],[L*.2,-L*.3]],edge=[];for(let k=0;k<=8;k++){const u=k/8,x=-L*.4+u*L*.6,h=Math.sin(Math.min(1,u*1.15)*Math.PI)**.7;edge.push([x+u*-L*.04,-L*.27-h*L*.3-Math.sin(t*5+u*6+(f.phase||0))*1.1*h])}
  c.fillStyle=gradient(c,0,-L*.27,0,-L*.6,[[0,col[2]],[1,col[2]+'b8']]);c.beginPath();c.moveTo(...base[0]);for(const pt of edge)c.lineTo(...pt);c.lineTo(...base[1]);c.closePath();c.fill();
  c.strokeStyle=col[0]+'80';c.lineWidth=.55;for(let k=1;k<8;k++){const [ex,ey]=edge[k];c.beginPath();c.moveTo(-L*.4+k/8*L*.6,-L*.26);c.lineTo(ex,ey+.5);c.stroke()}}
 // Anal fin: small and rayed under the rear of the belly.
 {const flex=Math.sin(beat*.5+1)*1.2;c.fillStyle=col[2]+'c8';c.beginPath();c.moveTo(-L*.38,L*.27);c.quadraticCurveTo(-L*.46,L*.45+flex,-L*.6,L*.4+flex);c.quadraticCurveTo(-L*.6,L*.3,-L*.58,L*.2);c.closePath();c.fill();c.strokeStyle=col[0]+'70';c.lineWidth=.5;for(const k of [.3,.55,.8]){c.beginPath();c.moveTo(-L*(.4+k*.16),L*.25);c.lineTo(-L*(.44+k*.15),L*.42+flex);c.stroke()}}
 const fill=gradient(c,0,-L*.38,0,L*.38,[[0,col[2]],[.35,col[0]],[.8,col[1]],[1,col[0]]]);path(c,p=>{p.moveTo(L*.65,-2);p.quadraticCurveTo(L*.39,-L*.43,-L*.25,-L*.32);p.quadraticCurveTo(-L*.61,-L*.25,-L*.74,0);p.quadraticCurveTo(-L*.5,L*.34,-L*.08,L*.33);p.quadraticCurveTo(L*.48,L*.31,L*.65,2);p.lineTo(L*.65,-2)},fill);c.strokeStyle=col[2]+'99';c.lineWidth=.9;c.stroke();c.fillStyle='rgba(255,252,236,.26)';c.beginPath();c.ellipse(L*.02,-L*.19,L*.42,L*.055,-.04,0,TAU);c.fill();c.fillStyle='rgba(10,30,40,.16)';c.beginPath();c.ellipse(-L*.1,L*.2,L*.42,L*.07,0,0,TAU);c.fill();
 c.strokeStyle=col[2]+'70';c.lineWidth=.8;for(let x=-L*.5;x<L*.25;x+=L*.17){c.beginPath();c.moveTo(x,-L*.17);c.quadraticCurveTo(x-4,0,x,L*.18);c.stroke()}

 // Pectoral fin: rooted just behind the gill and pointing toward the tail. Each stroke swings it out,
 // away from the flank (flaring as it turns toward the viewer), then folds it back in along the body.
 {const beat=(f.animTime||0)*(hooked?15:6.5)+(f.phase||0)*1.7,out=.5+.5*Math.sin(beat);c.save();c.translate(L*.15,L*.09);c.rotate(-(.12+(hooked?1.05:.8)*out));c.scale(.82+.28*out,.7+.6*out);
  path(c,p=>{p.moveTo(0,-1.6);p.quadraticCurveTo(-L*.17,-L*.08,-L*.36,0);p.quadraticCurveTo(-L*.31,L*.05,-L*.27,L*.08);p.quadraticCurveTo(-L*.2,L*.12,0,1.8);p.closePath()},col[2]+'c4');
  c.strokeStyle=col[0]+'90';c.lineWidth=.6;for(const k of [-.04,.02,.07]){c.beginPath();c.moveTo(-1,0);c.lineTo(-L*.3,L*k);c.stroke()}c.restore()}
 c.strokeStyle=col[2];c.lineWidth=1.1;c.beginPath();c.moveTo(L*.28,-L*.23);c.quadraticCurveTo(L*.16,1,L*.3,L*.22);c.stroke();ellipse(c,L*.4,-L*.12,L*.105,L*.105,'#edf0d9');ellipse(c,L*.42,-L*.12,L*.06,L*.067,'#142e36');ellipse(c,L*.44,-L*.15,L*.021,L*.021,'#fff');line(c,L*.49,2,L*.65,0,'#32444a',1.2);if(hooked)ellipse(c,L*.64,0,2.3,3.3,'#203b42');c.restore()}
// Dense weed beds: tall swaying strands that reach up to each bed's top edge.
function drawWeeds(c,t){for(const w of WEEDS){ellipse(c,w.x+w.w/2,770,w.w*.62,9,'#2f524c');for(let i=0;i<15;i++){const x=w.x+4+i*(w.w-8)/14,base=772,top=w.top+(i*37%23),sway=Math.sin(t*.8+i*1.7+w.x)*9;c.strokeStyle=i%3===0?'#4f7a5c':i%3===1?'#3a6853':'#5d8a62';c.lineWidth=3.2-i%2;c.beginPath();c.moveTo(x,base);c.bezierCurveTo(x-6,base-(base-top)*.35,x+sway+7,base-(base-top)*.7,x+sway,top);c.stroke();if(i%2)ellipse(c,x+sway*.6+3,top+18+i%4*9,5,2,'#6b9469aa')}}}
// ---- Shading. The sun sits upper right of the bay. In each angler's local space (mirrored for
// the right pier) the sun is always in front of them, toward +x, so one light direction serves both.
const LIGHT={x:.62,y:-.78};
function mix(a,b,u){const x=parseInt(a.slice(1,7),16),y=parseInt(b.slice(1,7),16),ch=s=>Math.round(((x>>s)&255)*(1-u)+((y>>s)&255)*u);return '#'+[16,8,0].map(s=>ch(s).toString(16).padStart(2,'0')).join('')}
const lit=(c,u=.3)=>mix(c,'#fff3d6',u),shade=(c,u=.42)=>mix(c,'#10202a',u);
// A tapered, rounded limb shaded across its width, so it reads as a cylinder rather than a stroke.
function limb(c,ax,ay,bx,by,wa,wb,base){const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy)||1;let nx=-dy/len,ny=dx/len;if(nx*LIGHT.x+ny*LIGHT.y<0){nx=-nx;ny=-ny}const w=Math.max(wa,wb)/2,mx=(ax+bx)/2,my=(ay+by)/2;
 c.fillStyle=gradient(c,mx+nx*w,my+ny*w,mx-nx*w,my-ny*w,[[0,lit(base,.34)],[.35,base],[1,shade(base,.48)]]);
 c.beginPath();c.moveTo(ax+nx*wa/2,ay+ny*wa/2);c.lineTo(bx+nx*wb/2,by+ny*wb/2);c.lineTo(bx-nx*wb/2,by-ny*wb/2);c.lineTo(ax-nx*wa/2,ay-ny*wa/2);c.closePath();c.fill();
 c.beginPath();c.arc(ax,ay,wa/2,0,TAU);c.fill();c.beginPath();c.arc(bx,by,wb/2,0,TAU);c.fill()}
// Fill the current path, then trace a warm rim light along its sun-facing edge.
function rim(c,x0,x1,alpha=.55,width=1.3){c.strokeStyle=gradient(c,x0,0,x1,0,[[0,'rgba(255,236,190,0)'],[.6,'rgba(255,236,190,0)'],[1,`rgba(255,240,200,${alpha})`]]);c.lineWidth=width;c.stroke()}
function softShadow(c,x,y,rx,ry,alpha=.3){const g=c.createRadialGradient(x,y,0,x,y,rx);g.addColorStop(0,`rgba(28,22,14,${alpha})`);g.addColorStop(1,'rgba(28,22,14,0)');c.save();c.translate(x,y);c.scale(1,ry/rx);c.translate(-x,-y);c.fillStyle=g;c.beginPath();c.arc(x,y,rx,0,TAU);c.fill();c.restore()}
const OUTFITS=[{vest:'#4f7d6a',shirt:'#d9d1b4',trousers:'#46555f',boots:'#5a4632',hat:'#7d8458',band:'#4b5034',skin:'#deae88',hair:'#cfc8b8',beard:true},
 {vest:'#b6643a',shirt:'#7895aa',trousers:'#5b4a3a',boots:'#3b3631',hat:'#d4b479',band:'#7e3b2e',skin:'#c99068',hair:'#4b3426',beard:false}];
function drawStool(c){softShadow(c,6,222.5,40,4,.34);for(const [x1,x2] of [[-17,-23],[12,19]])limb(c,x1,210,x2,223.5,4.2,3.6,'#6b5a44');limb(c,-20,218,16,218,2.6,2.6,'#5e4f3b');
 c.fillStyle=gradient(c,0,205,0,213,[[0,'#b29770'],[.35,'#957b58'],[1,'#5f4e3a']]);c.beginPath();c.roundRect(-25,205,48,8,3);c.fill();line(c,-23,205.8,21,205.8,'#d9c39a',1)}
function drawLegs(c,o){const far=shade(o.trousers,.22);
 limb(c,-4,198,16,206,13,11,far);limb(c,16,206,19,218,10,8,far);drawBoot2(c,14,shade(o.boots,.25));
 limb(c,-2,199,23,206,14.5,12,o.trousers);limb(c,23,206,27,218,11,9,o.trousers);ellipse(c,22,204.5,3.4,2.4,lit(o.trousers,.18));drawBoot2(c,21,o.boots)}
function drawBoot2(c,x,col){c.save();c.translate(0,-2);c.fillStyle=gradient(c,x,215,x,227,[[0,lit(col,.22)],[.5,col],[1,shade(col,.4)]]);c.beginPath();c.moveTo(x,215);c.lineTo(x+10,215);c.quadraticCurveTo(x+12,219,x+18,219.5);c.quadraticCurveTo(x+22,221,x+21.5,225);c.lineTo(x-1,225);c.quadraticCurveTo(x-2,220,x,215);c.fill();line(c,x-1,226,x+21.5,226,'#1b1a17',2.2);line(c,x+11,218.6,x+17,219.4,'rgba(255,240,210,.35)',1);c.restore()}
function drawHand(c,x,y,o,r=4.6){const g=c.createRadialGradient(x+1.5,y-1.5,.5,x,y,r+1);g.addColorStop(0,lit(o.skin,.25));g.addColorStop(1,shade(o.skin,.28));c.fillStyle=g;c.beginPath();c.ellipse(x,y,r,r*.85,0,0,TAU);c.fill()}
function drawArm(c,sx,sy,ex,ey,hx,hy,o,far){const sleeve=far?shade(o.shirt,.25):o.shirt,skin=far?shade(o.skin,.2):o.skin;limb(c,sx,sy,ex,ey,9,8,sleeve);const kx=ex+(hx-ex)*.42,ky=ey+(hy-ey)*.42;limb(c,ex,ey,kx,ky,8,7.2,sleeve);limb(c,kx,ky,hx,hy,6,5.2,skin);limb(c,kx,ky,kx+(hx-kx)*.08,ky+(hy-ky)*.08,7.6,7,shade(sleeve,.12));drawHand(c,hx,hy,{skin})}
function torsoPath(c){c.beginPath();c.moveTo(-10,10);c.bezierCurveTo(-14,-2,-13.5,-17,-8,-24);c.quadraticCurveTo(0,-29.5,10,-24);c.quadraticCurveTo(17,-14,16,-2);c.quadraticCurveTo(16,7,12,10);c.closePath()}
function drawTorso(c,o){torsoPath(c);c.fillStyle=gradient(c,-16,0,17,0,[[0,shade(o.vest,.42)],[.55,o.vest],[1,lit(o.vest,.28)]]);c.fill();
 c.save();torsoPath(c);c.clip();c.fillStyle=gradient(c,0,-6,0,11,[[0,'rgba(0,0,0,0)'],[1,'rgba(10,20,25,.28)']]);c.fillRect(-20,-30,40,42);
 // The open vest shows the shirt down the front.
 c.fillStyle=gradient(c,10,0,17,0,[[0,shade(o.shirt,.15)],[1,lit(o.shirt,.2)]]);c.beginPath();c.moveTo(10,-25);c.quadraticCurveTo(13,-8,12,10);c.lineTo(20,10);c.lineTo(20,-25);c.fill();line(c,10.5,-24,12,9,shade(o.vest,.5),1.1);
 for(const [y,h] of [[-15,6],[-5,7]]){c.fillStyle=shade(o.vest,.18);c.beginPath();c.roundRect(1,y,8.5,h,1.5);c.fill();line(c,1,y+1.6,9.5,y+1.6,shade(o.vest,.5),.9);line(c,1.2,y+.4,9.2,y+.4,lit(o.vest,.3),.7)}
 line(c,-6,-23,-12,6,'rgba(255,255,255,.06)',3);c.restore();torsoPath(c);rim(c,-16,17,.5,1.2);
 path(c,q=>{q.moveTo(4,-26);q.lineTo(11,-24.5);q.lineTo(8,-20.5)},lit(o.shirt,.1));path(c,q=>{q.moveTo(4,-26);q.lineTo(-2,-25);q.lineTo(1,-21)},shade(o.shirt,.1))}
function headPath(c){c.beginPath();c.moveTo(-6,-30);c.bezierCurveTo(-9.5,-40,-6,-50,4,-50);c.bezierCurveTo(12,-50,15,-45,14.5,-39);c.quadraticCurveTo(15.5,-31,12.5,-27);c.quadraticCurveTo(7.5,-23,1,-25);c.quadraticCurveTo(-5,-26,-6,-30);c.closePath()}
function drawHead(c,o,id){limb(c,3,-24,4,-31,8,7.5,shade(o.skin,.12));
 // Hair at the nape, then the face, lit from the front.
 path(c,q=>{q.moveTo(-7,-43);q.quadraticCurveTo(-10,-34,-4,-29.5);q.lineTo(-1,-33);q.lineTo(-2,-43)},o.hair);
 headPath(c);const g=c.createRadialGradient(10,-41,1,4,-37,17);g.addColorStop(0,lit(o.skin,.22));g.addColorStop(.55,o.skin);g.addColorStop(1,shade(o.skin,.32));c.fillStyle=g;c.fill();rim(c,-6,15,.55,1.1);
 c.save();headPath(c);c.clip();const blush=c.createRadialGradient(9,-32,0,9,-32,5);blush.addColorStop(0,'rgba(214,104,84,.3)');blush.addColorStop(1,'rgba(214,104,84,0)');c.fillStyle=blush;c.fillRect(2,-38,14,12);
 // The hat brim casts a soft shadow across the brow.
 c.fillStyle=gradient(c,0,-46,0,-38,[[0,'rgba(40,24,14,.38)'],[1,'rgba(40,24,14,0)']]);c.fillRect(-10,-47,28,10);c.restore();
 ellipse(c,-1,-36,2.8,4,shade(o.skin,.22));c.strokeStyle=shade(o.skin,.45);c.lineWidth=.8;c.beginPath();c.arc(-1,-36,1.6,-1.2,1.4);c.stroke();
 path(c,q=>{q.moveTo(13,-41);q.quadraticCurveTo(18.5,-35.5,17.5,-33.2);q.quadraticCurveTo(15.5,-32,13.2,-33)},shade(o.skin,.1));ellipse(c,16.4,-34.6,1.1,.8,lit(o.skin,.45));
 ellipse(c,9.6,-38.2,1.35,1.6,'#1e2a2c');ellipse(c,10.1,-38.8,.45,.45,'#fff');line(c,8,-39.9,11.4,-39.6,shade(o.skin,.4),.9);line(c,7.2,-41.8,11.8,-41.6,shade(o.hair,.2),1.7);
 if(o.beard){c.fillStyle=gradient(c,0,-33,0,-24,[[0,lit(o.hair,.1)],[1,shade(o.hair,.25)]]);c.beginPath();c.moveTo(-3,-33);c.quadraticCurveTo(-1,-26,3,-24.4);c.quadraticCurveTo(9,-22.8,12.6,-26.4);c.quadraticCurveTo(14.5,-29.5,14.6,-32.2);c.quadraticCurveTo(12,-30.6,9.6,-31);c.quadraticCurveTo(5,-30.2,2,-33);c.closePath();c.fill();line(c,10.5,-31.6,15.5,-32.4,lit(o.hair,.15),2)}
 else{c.lineCap='round';line(c,11.2,-31.4,16,-31.9,o.hair,2.2);c.lineCap='butt';line(c,12.4,-29.1,14,-29.2,'#8c4e44',1)}
 // Fishing hat: brim underside, crown, band and the brim's lit top.
 ellipse(c,3,-43.2,21,4.4,shade(o.hat,.45));c.fillStyle=gradient(c,-9,0,15,0,[[0,shade(o.hat,.35)],[.6,o.hat],[1,lit(o.hat,.25)]]);c.beginPath();c.moveTo(-9,-45);c.bezierCurveTo(-8,-55,-2,-57,4,-57);c.bezierCurveTo(10,-57,14,-55,14.5,-45);c.closePath();c.fill();rim(c,-9,15,.45,1);
 c.fillStyle=gradient(c,-9,0,15,0,[[0,shade(o.band,.3)],[1,lit(o.band,.15)]]);c.fillRect(-8.6,-48.5,23,3.4);
 c.fillStyle=gradient(c,0,-48,0,-40,[[0,lit(o.hat,.35)],[1,shade(o.hat,.15)]]);c.beginPath();c.ellipse(3,-44.6,21,4,0,Math.PI,TAU);c.ellipse(3,-44.6,21,2.2,0,0,Math.PI);c.fill();
 if(id===0){line(c,-6,-49,-10,-53,'#c4513d',1.6);line(c,-6,-49,-9,-50.5,'#e6c25a',1.4);ellipse(c,-6,-49,1.1,1.1,'#2a2a2a')}}
// Tapered rod with a cork grip, line guides and a shaded metal reel.
function drawRod(c,p,g,motion){const tip=rodTip(p,g),side=p.id?-1:1,handX=p.id?W-motion.hand.x:motion.hand.x,handY=motion.hand.y,bx=handX-12*side,by=handY+10,cx=(handX+tip.x)/2,cy=110+motion.fight*24-motion.lift*15,N=22,pt=u=>({x:(1-u)**2*bx+2*(1-u)*u*cx+u*u*tip.x,y:(1-u)**2*by+2*(1-u)*u*cy+u*u*tip.y});
 c.lineCap='round';for(let i=0;i<N;i++){const a=pt(i/N),b=pt((i+1)/N),u=i/N,cork=u<.14;line(c,a.x,a.y,b.x,b.y,cork?'#9a7348':mix('#2f3a2e','#56604a',u),cork?6.4:4.6*(1-u)+1.2*u);if(!cork)line(c,a.x,a.y-.6,b.x,b.y-.6,'rgba(226,216,170,.55)',Math.max(.5,1.4*(1-u)))}
 for(let i=1;i<4;i++){const a=pt(i*.035);line(c,a.x-1.5,a.y-2.8,a.x+1.5,a.y+2.8,'rgba(70,45,20,.45)',.8)}const w=pt(.15);line(c,w.x-side*.5,w.y-3.4,w.x+side*.5,w.y+3.4,'#c9b98a',1.6);
 for(const u of [.36,.56,.72,.86]){const a=pt(u),b=pt(u+.01),dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1,nx=-dy/l*side,ny=dx/l*side,r=2.1-u;c.strokeStyle='#d8dccf';c.lineWidth=.8;c.beginPath();c.arc(a.x+nx*r*1.5,a.y+Math.abs(ny)*r*1.5,r,0,TAU);c.stroke()}c.lineCap='butt';
 const sx=handX-side*5,sy=handY+6,mg=c.createRadialGradient(sx+side*2,sy-2.5,.5,sx,sy,8);mg.addColorStop(0,'#f2f3ea');mg.addColorStop(.45,'#9aa39c');mg.addColorStop(1,'#2c393c');c.fillStyle=mg;c.beginPath();c.arc(sx,sy,7.4,0,TAU);c.fill();
 c.strokeStyle='#26302f';c.lineWidth=.8;c.stroke();ellipse(c,sx,sy,4,4,p.id?'#e9c995':'#cfe9d8');ellipse(c,sx,sy,1.6,1.6,'#4f5a58');
 const hx=sx+side*Math.cos(motion.crank)*6*motion.reel,hy=sy+Math.sin(motion.crank)*6*motion.reel;line(c,sx,sy,hx,hy,'#d8d4c2',2.2);const kg=c.createRadialGradient(hx-.6,hy-.8,.2,hx,hy,2.8);kg.addColorStop(0,'#fff4dc');kg.addColorStop(1,'#8b6a48');c.fillStyle=kg;c.beginPath();c.arc(hx,hy,2.6,0,TAU);c.fill()}
function drawAngler(c,p,g){const right=p.id===1,win=g.winner===p.id&&g.state!=='playing'&&g.state!=='title',motion=anglerPose(p,g),tilt=motion.tilt,t=g.time,o=OUTFITS[p.id];c.save();if(right){c.translate(W,0);c.scale(-1,1)}c.translate(109,0);
 drawStool(c);drawLegs(c,o);
 c.save();c.translate(0,194);c.rotate(tilt);
 // The far arm works the crank (or keeps the rod during a celebration); the near arm grips the rod.
 const crank={x:32+Math.cos(motion.crank)*6*motion.reel,y:3+Math.sin(motion.crank)*6*motion.reel},farHand=win?{x:37,y:-3}:crank;
 drawArm(c,-4,-18,7,0,farHand.x,farHand.y,o,true);drawTorso(c,o);drawHead(c,o,p.id);
 const hand=win?{x:31,y:-57+Math.sin(t*5)*3}:{x:37,y:-3};drawArm(c,6,-17,win?24:19,win?-31:-5,hand.x,hand.y,o,false);c.restore();c.restore();
 drawRod(c,p,g,motion);
 // Redraw the gripping hand over the rod so the fingers wrap it.
 if(!win){c.save();if(right){c.translate(W,0);c.scale(-1,1)}c.translate(109,194);c.rotate(tilt);drawHand(c,37,-3,o,4.2);line(c,34.5,-4.6,39,-1.8,shade(o.skin,.3),.7);c.restore()}}

// ---- Sky: soft clouds, a blooming sun, hazy ridges with treelines and a lit lighthouse.
const CLOUDS=[{x:150,y:66,s:1.1,v:3.2},{x:440,y:44,s:.78,v:4.1},{x:1020,y:80,s:1.25,v:2.6},{x:660,y:100,s:.56,v:3.6},{x:1180,y:36,s:.7,v:4.4}];
function drawCloud(c,x,y,s){c.save();c.translate(x,y);c.scale(s,s);c.fillStyle=gradient(c,0,-30,0,22,[[0,'rgba(255,253,244,.95)'],[.55,'rgba(246,242,230,.9)'],[1,'rgba(184,203,208,.8)']]);c.beginPath();for(const [cx,cy,rx,ry] of [[-42,8,30,14],[-16,-6,28,21],[14,-12,30,24],[42,0,27,18],[66,10,22,11],[0,11,66,12]]){c.moveTo(cx+rx,cy);c.ellipse(cx,cy,rx,ry,0,0,TAU)}c.fill();c.fillStyle='rgba(255,236,196,.22)';c.beginPath();c.ellipse(26,-14,24,12,0,0,TAU);c.fill();c.restore()}
const ridge=(x,base,a,b,f1,f2,ph)=>base-a*Math.sin(x*f1+ph)-b*Math.sin(x*f2+ph*2.3);
function drawRidge(c,base,a,b,f1,f2,ph,bottom,top,low){c.fillStyle=gradient(c,0,base-a-b,0,bottom,[[0,top],[1,low]]);c.beginPath();c.moveTo(0,bottom);for(let x=0;x<=W;x+=10)c.lineTo(x,ridge(x,base,a,b,f1,f2,ph));c.lineTo(W,bottom);c.closePath();c.fill()}
// ---- Forest: irregular stands of tiered conifers and round broadleaf trees, with clearings.
// Each tree is lit on the side facing the sun, and its base sinks behind the ridge drawn over it.
const hash=(i,k)=>{const v=Math.sin(i*127.1+k*311.7)*43758.5453;return v-Math.floor(v)};
function conifer(c,x,y,h,dark,light,side){const w=h*.36,tiers=h>17?4:3;for(let i=0;i<tiers;i++){const top=y-h+i*h*.2,bot=top+h*(.34+i*.06),wb=w*(.42+i*.24),jag=Math.min(2.2,h*.07);
 c.fillStyle=dark;c.beginPath();c.moveTo(x,top);c.quadraticCurveTo(x+wb*.3,top+(bot-top)*.62,x+wb,bot);c.lineTo(x+wb*.55,bot-jag);c.lineTo(x+wb*.25,bot+jag*.3);c.lineTo(x-wb*.2,bot-jag*.6);c.lineTo(x-wb*.6,bot+jag*.2);c.lineTo(x-wb,bot);c.quadraticCurveTo(x-wb*.3,top+(bot-top)*.62,x,top);c.fill();
 c.fillStyle=light;c.beginPath();c.moveTo(x,top);c.quadraticCurveTo(x+side*wb*.3,top+(bot-top)*.62,x+side*wb,bot);c.lineTo(x+side*wb*.55,bot-jag);c.lineTo(x+side*wb*.12,bot);c.closePath();c.fill()}}
function broadleaf(c,x,y,h,dark,light,side){const r=h*.27,blobs=[[0,-h*.62,r*1.05],[-r*.8,-h*.42,r*.9],[r*.85,-h*.44,r*.85],[0,-h*.3,r*.95]];c.fillStyle=dark;c.beginPath();for(const [dx,dy,rr] of blobs){c.moveTo(x+dx+rr,y+dy);c.arc(x+dx,y+dy,rr,0,TAU)}c.fill();
 c.save();c.globalAlpha*=.55;c.fillStyle=light;c.beginPath();for(const [dx,dy,rr] of blobs.slice(0,3)){c.moveTo(x+dx+side*rr*.4+rr*.62,y+dy-rr*.25);c.arc(x+dx+side*rr*.4,y+dy-rr*.25,rr*.62,0,TAU)}c.fill();c.restore()}
function drawForest(c,layer,base,a,b,f1,f2,ph,row=0){const {size,dark,light,mid,seed:s0,density,clear}=layer,seed=s0+row*17,drop=row*size*.38;let i=0;for(let x=-14;x<W+14;i++){const r1=hash(i,seed),r2=hash(i,seed+1),r3=hash(i,seed+2);x+=density*(.55+r1*.9);
 // Low-frequency noise opens clearings and shapes rolling stands of taller trees.
 const n=Math.sin(x*.009+seed)+Math.sin(x*.023+seed*1.7)*.6;if(n<clear)continue;const h=size*(.62+r2*.55)*(1+.22*Math.sin(x*.016+seed*3)),y=ridge(x,base,a,b,f1,f2,ph)+h*.12+drop,side=x<784?1:-1,tone=row?(r3<.35?mid:dark):mid;
 if(r3>.87)broadleaf(c,x,y,h*.82,tone,light,side);else conifer(c,x,y,h,tone,light,side)}}
const FORESTS=[{size:10,dark:'#84a099',mid:'#8ea9a1',light:'rgba(214,224,206,.42)',seed:3,density:5,clear:-.95},{size:21,dark:'#4f7670',mid:'#5d837c',light:'rgba(170,196,170,.48)',seed:11,density:5.4,clear:-1.1},{size:27,dark:'#30574f',mid:'#3d655d',light:'rgba(138,172,140,.52)',seed:29,density:6,clear:-.85}];
const RIDGES=[[166,13,8,.0052,.013,.4,250,'#93ada6','#c6d0c0'],[196,10,6,.0071,.019,2.1,SURFACE,'#6c8f88','#87a297'],[236,6,4,.011,.027,4.2,SURFACE,'#4e746d','#5d7e72']];
// Hills, forest and lighthouse tower never change, so they are painted once at 2x and reused.
function paintHills(c){RIDGES.forEach((r,k)=>{const [base,a,b,f1,f2,ph]=r;drawRidge(c,...r);if(k===0)drawLighthouse(c);for(let row=0;row<2;row++)drawForest(c,FORESTS[k],base,a,b,f1,f2,ph,row);if(k<2){const top=base-2,bot=base+FORESTS[k].size*2.2;c.fillStyle=gradient(c,0,top,0,bot,[[0,'rgba(222,230,214,0)'],[.55,'rgba(222,230,214,.36)'],[1,'rgba(222,230,214,0)']]);c.fillRect(0,top,W,bot-top)}})}
let hillCache;
function hills(c){if(hillCache===undefined){hillCache=null;try{const make=typeof OffscreenCanvas!=='undefined'?()=>new OffscreenCanvas(W*2,SURFACE*2):typeof document!=='undefined'&&typeof document.createElement==='function'?()=>{const e=document.createElement('canvas');e.width=W*2;e.height=SURFACE*2;return e}:null;const canvas=make?.(),k=canvas?.getContext('2d');if(k){k.scale(2,2);paintHills(k);hillCache=canvas}}catch{hillCache=null}}
 const paint=()=>{if(hillCache)c.drawImage(hillCache,0,0,W,SURFACE);else paintHills(c)};paint();
 for(const [on,edge] of [[XL<0,0],[XR>W,2*W]])if(on){c.save();c.translate(edge,0);c.scale(-1,1);paint();c.restore()}}
function drawLighthouse(c){const lx=906,base=177;softShadow(c,lx,base,24,4,.25);c.fillStyle=gradient(c,lx-7,0,lx+7,0,[[0,'#b9b9a6'],[.55,'#f2efdc'],[1,'#c9c6b2']]);c.beginPath();c.moveTo(lx-7,base);c.lineTo(lx-5,base-38);c.lineTo(lx+5,base-38);c.lineTo(lx+7,base);c.fill();c.fillStyle=gradient(c,lx-6,0,lx+6,0,[[0,'#8e4636'],[.55,'#c2654c'],[1,'#94503e']]);c.fillRect(lx-6.4,base-24,12.8,6);c.fillStyle='#fff1b8';c.fillRect(lx-3.5,base-46,7,7);line(c,lx-7,base-38.5,lx+7,base-38.5,'#4a4f48',1.6);path(c,q=>{q.moveTo(lx-6,base-46);q.lineTo(lx,base-53);q.lineTo(lx+6,base-46)},'#8d4535')}
function drawSky(c,t){c.fillStyle=gradient(c,0,0,0,SURFACE,[[0,'#5d93ac'],[.42,'#9dc0c4'],[.78,'#e2dcc2'],[1,'#f5ddb0']]);c.fillRect(XL,YT,XR-XL,SURFACE-YT);
 const bloom=c.createRadialGradient(784,142,0,784,142,300);bloom.addColorStop(0,'rgba(255,241,204,.62)');bloom.addColorStop(.22,'rgba(255,233,186,.26)');bloom.addColorStop(1,'rgba(255,233,186,0)');c.fillStyle=bloom;c.fillRect(XL,YT,XR-XL,SURFACE-YT);
 const disc=c.createRadialGradient(776,133,2,784,142,45);disc.addColorStop(0,'#fffcec');disc.addColorStop(.72,'#fcefc6');disc.addColorStop(1,'#f3d999');c.fillStyle=disc;c.beginPath();c.arc(784,142,44,0,TAU);c.fill();
 for(const k of CLOUDS){const span=XR-XL+320,x=((k.x+t*k.v)%span+span)%span+XL-160;drawCloud(c,x,k.y,k.s)}
 for(let i=0;i<5;i++){const span=XR-XL+140,x=((i*253+t*(i%2?8:-6)+W*10)%span)+XL-70,y=100+i%3*13,f=Math.sin(t*6+i)*2.2;c.lineCap='round';line(c,x-7,y-2-f,x,y+2,'#4e6f78',1.5);line(c,x,y+2,x+7,y-3-f,'#4e6f78',1.5);c.lineCap='butt'}
 hills(c);const lamp=c.createRadialGradient(906,134,0,906,134,18);lamp.addColorStop(0,`rgba(255,244,190,${.45+.2*Math.sin(t*1.4)})`);lamp.addColorStop(1,'rgba(255,244,190,0)');c.fillStyle=lamp;c.fillRect(886,114,40,40);
 c.fillStyle=gradient(c,0,SURFACE-8,0,SURFACE,[[0,'rgba(214,201,160,0)'],[1,'rgba(214,201,160,.55)']]);c.fillRect(XL,SURFACE-8,XR-XL,8)}
// Visible view in world units: the 1200x800 world unless render() is given a wider immersive view.
let XL=0,XR=W,YT=0,YB=H;
// ---- Water: depth gradient, sunbeams, caustic shimmer, a rocky seabed and weed beds.
const ROCKS=[[118,766,24,12],[286,772,14,8],[596,770,27,13],[652,776,12,6],[934,767,21,11],[1104,772,17,9],[24,776,13,7],[1180,764,14,8]];
function drawWater(c,t){c.fillStyle=gradient(c,0,SURFACE,0,H,[[0,'#6aa6a2'],[.07,'#4b9196'],[.34,'#2c6d80'],[.7,'#1b4a63'],[1,'#0e2c42']]);c.fillRect(XL,SURFACE,XR-XL,YB-SURFACE);c.save();c.beginPath();c.rect(XL,SURFACE,XR-XL,YB-SURFACE);c.clip();
 const column=gradient(c,0,SURFACE,0,SURFACE+260,[[0,'rgba(255,240,196,.16)'],[1,'rgba(255,240,196,0)']]);c.fillStyle=column;c.beginPath();c.moveTo(740,SURFACE);c.lineTo(828,SURFACE);c.lineTo(900,SURFACE+260);c.lineTo(700,SURFACE+260);c.fill();
 for(let i=0;i<7;i++){const x=120+i*175+Math.sin(t*.17+i*1.3)*26,w=18+(i%3)*12;c.fillStyle=gradient(c,0,SURFACE,0,H,[[0,`rgba(222,242,214,${.1-i%2*.03})`],[.75,'rgba(222,242,214,0)']]);c.beginPath();c.moveTo(x,SURFACE);c.lineTo(x+w,SURFACE);c.lineTo(x+w+210,H);c.lineTo(x+60,H);c.fill()}
 c.lineWidth=1;for(let row=0;row<4;row++){c.strokeStyle=`rgba(225,245,226,${.13-row*.028})`;c.beginPath();for(let x=Math.floor(XL/6)*6;x<=XR+6;x+=6){const y=SURFACE+7+row*8+Math.sin(x*.045+t*(1.6+row*.3)+row)*1.6+Math.sin(x*.013-t*.7)*1.2;c.lineTo(x,y)}c.stroke()}
 for(let i=0;i<35;i++){const x=(i*97+Math.sin(t*.18+i)*14)%W,y=H-((t*(7+i%5)+i*89)%(H-SURFACE-15));c.strokeStyle='#d8eadb1b';c.lineWidth=.8;c.beginPath();c.arc(x,y,1.2+i%3*.65,0,TAU);c.stroke()}
 c.fillStyle=gradient(c,0,736,0,H,[[0,'#59735f'],[.4,'#45604f'],[1,'#2a3f3a']]);c.beginPath();const bx0=Math.floor(XL/20)*20,bx1=Math.ceil(XR/20)*20;c.moveTo(bx0,YB);for(let x=bx0;x<=bx1;x+=20)c.lineTo(x,751+Math.sin(x*.014)*11+Math.sin(x*.036)*4);c.lineTo(bx1,YB);c.fill();
 c.strokeStyle='rgba(150,180,150,.18)';c.lineWidth=1;for(let i=0;i<14;i++){const x=(i*91)%W,y=772+(i%4)*6;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+18,y-2,x+36,y);c.stroke()}
 for(const [x,y,rx,ry] of ROCKS){softShadow(c,x+4,y+ry*.6,rx*1.3,ry*.5,.4);const g=c.createRadialGradient(x+rx*.25,y-ry*.45,1,x,y,rx*1.1);g.addColorStop(0,'#90a294');g.addColorStop(.5,'#5d7366');g.addColorStop(1,'#2c3f3a');c.fillStyle=g;c.beginPath();c.ellipse(x,y,rx,ry,0,Math.PI,TAU);c.quadraticCurveTo(x+rx*.7,y+ry*.55,x,y+ry*.5);c.quadraticCurveTo(x-rx*.7,y+ry*.55,x-rx,y);c.fill();ellipse(c,x+rx*.2,y-ry*.55,rx*.35,ry*.16,'rgba(200,230,205,.22)')}
 const strands=[];for(let i=0;i<39;i++)strands.push([i,(i*73)%W]);for(let x=-37,i=39;x>XL-20;x-=73,i++)strands.push([i,x]);for(let x=W+37,i=80;x<XR+20;x+=73,i++)strands.push([i,x]);
 for(const [i,x] of strands){const h=20+i%7*8,base=766+Math.sin(x*.04)*7,sway=Math.sin(t*.9+i)*12;c.strokeStyle=i%2?'#5f8270':'#3b706c';c.lineWidth=3+i%3;c.lineCap='round';c.beginPath();c.moveTo(x,base);c.bezierCurveTo(x-7,base-h*.3,x+sway+9,base-h*.7,x+sway,base-h);c.stroke();c.strokeStyle='rgba(190,225,180,.22)';c.lineWidth=1;c.stroke();c.lineCap='butt'}
 drawWeeds(c,t);c.restore();
}
// Deeper water absorbs light: fish, shark and lines fade bluer toward the bottom.
function drawDepthHaze(c){c.fillStyle=gradient(c,0,SURFACE,0,H,[[0,'rgba(196,234,222,.1)'],[.12,'rgba(20,60,80,0)'],[1,'rgba(8,30,48,.32)']]);c.fillRect(XL,SURFACE,XR-XL,YB-SURFACE)}
// ---- Pier: lit deck planks, fascia board with grain and nails, round pilings and a woven catch basket.
function drawDock(c,right,p){c.save();if(right){c.translate(W,0);c.scale(-1,1)}
 // m: how far the view extends past this pier's edge of the world (immersive full screen); the pier runs back into it.
 const m=Math.max(0,right?XR-W:-XL),piles=[39,168];for(let x=39-129;x+19>-m;x-=129)piles.push(x);
 c.fillStyle=gradient(c,0,SURFACE,0,SURFACE+46,[[0,'rgba(8,28,38,.36)'],[1,'rgba(8,28,38,0)']]);c.fillRect(-m,SURFACE,214+m,46);
 for(const x of piles){const worldX=right?W-x-9.5:x+9.5,bed=751+Math.sin(worldX*.014)*11+Math.sin(worldX*.036)*4;
  c.fillStyle=gradient(c,x,0,x+19,0,[[0,'#3c362b'],[.3,'#8c7e60'],[.55,'#a29373'],[1,'#3a3529']]);c.fillRect(x,232,19,bed-232+5);
  c.strokeStyle='rgba(40,30,20,.22)';c.lineWidth=.8;for(const dx of [4,9,14]){c.beginPath();c.moveTo(x+dx,236);c.lineTo(x+dx+Math.sin(dx)*1.5,bed);c.stroke()}
  c.fillStyle=gradient(c,0,SURFACE,0,bed,[[0,'rgba(30,72,78,.55)'],[1,'rgba(14,46,66,.85)']]);c.fillRect(x,SURFACE,19,bed-SURFACE+5);
  c.fillStyle=gradient(c,0,SURFACE-3,0,SURFACE+14,[[0,'rgba(84,112,64,.9)'],[1,'rgba(64,96,70,0)']]);c.fillRect(x,SURFACE-3,19,17);
  for(let i=0;i<4;i++)ellipse(c,x+3+i*4.4,SURFACE+16+(i%2)*5,1.6,1.2,'rgba(206,206,180,.5)');
  // Silt covers the foot of each piling so it reads as embedded in the seabed.
  softShadow(c,x+9.5,bed+5,22,6,.45);ellipse(c,x+9.5,bed+5,15,4.5,'#4a665d')}
 c.strokeStyle='#c7ab78';c.lineWidth=2.2;for(let i=0;i<4;i++){c.beginPath();c.moveTo(168,236+i*3.2);c.lineTo(187,238.5+i*3.2);c.stroke()}
 limb(c,58,246,166,256,5,5,'#5d4f3c');
 c.fillStyle=gradient(c,0,238,0,247,[[0,'#3e3528'],[1,'#5a4c39']]);c.fillRect(-m,238,199+m,9);
 c.fillStyle=gradient(c,0,225,0,239,[[0,'#ad8f62'],[.5,'#94784f'],[1,'#6b573e']]);c.fillRect(-m,225,210+m,14);
 c.strokeStyle='rgba(70,50,30,.28)';c.lineWidth=.8;for(let i=0;i<3;i++){c.beginPath();for(let x=-Math.ceil(m/10)*10;x<=210;x+=10){const y=228+i*4+Math.sin(x*.05+i*2)*1.1;c.lineTo(x,y)}c.stroke()}
 line(c,104,225,104,239,'rgba(50,36,24,.55)',1);for(const x of [44,48,173,177])for(const y of [229,235]){ellipse(c,x,y,1.3,1.3,'#4d4336');ellipse(c,x-.35,y-.35,.5,.5,'#d9cdb0')}
 c.fillStyle=gradient(c,0,218,0,225,[[0,'#ead4a4'],[1,'#c6a874']]);c.fillRect(-m,218,212+m,7.5);for(let x=6-Math.ceil(m/21)*21;x<210;x+=21){line(c,x,218,x+2.4,225.5,'rgba(110,84,56,.6)',1)}line(c,-m,218.4,212,218.4,'rgba(255,246,220,.7)',1);line(c,-m,225.6,210,225.6,'rgba(30,20,10,.3)',1);
 c.fillStyle=gradient(c,206,0,213,0,[[0,'#8a7050'],[1,'#5d4b36']]);c.fillRect(206,218,6.5,21);
 // Mooring post and a coil of rope at the end of the pier.
 softShadow(c,197,220,12,3,.3);c.fillStyle=gradient(c,191,0,203,0,[[0,'#4a3f30'],[.45,'#9c8763'],[1,'#3f3628']]);c.fillRect(191,200,12,20);ellipse(c,197,200,6,2.2,'#b59d74');ellipse(c,197,200,3.6,1.2,'#8c7656');
 for(let i=0;i<3;i++){c.strokeStyle=i%2?'#b99b67':'#d2b685';c.lineWidth=2.2;c.beginPath();c.ellipse(169,219.5-i*1.6,11-i*2.6,3.2-i*.6,0,0,TAU);c.stroke()}
 drawBasket(c,p);c.restore()}
function drawBasket(c,p){softShadow(c,54,225,30,4,.36);c.fillStyle=gradient(c,32,0,76,0,[[0,'#6a4d31'],[.55,'#b28a57'],[1,'#7a5a3a']]);c.beginPath();c.moveTo(32,201);c.lineTo(76,201);c.lineTo(71,224);c.quadraticCurveTo(54,227,37,224);c.closePath();c.fill();
 c.save();c.clip();for(let row=0;row<6;row++){const y=203+row*3.8;for(let x=30+(row%2)*4;x<78;x+=8){c.fillStyle='rgba(240,210,150,.22)';c.beginPath();c.ellipse(x+2,y,3.4,1.5,0,0,TAU);c.fill();c.fillStyle='rgba(50,30,15,.25)';c.fillRect(x+5.5,y-1.6,1.1,3.2)}}c.fillStyle=gradient(c,0,201,0,227,[[0,'rgba(0,0,0,0)'],[1,'rgba(30,18,8,.3)']]);c.fillRect(30,200,50,28);c.restore();
 ellipse(c,54,201,20,3.8,'#2e2116');
 // A fish tail peeks out for each of the most recent catches.
 const recent=(p?.catches??[]).slice(-3);c.save();c.beginPath();c.rect(28,170,52,31.5);c.clip();recent.forEach((w,i)=>{c.save();c.translate(45+i*9,198.5);c.rotate(Math.PI/2+(-.3+i*.3));miniFish(c,0,0,w,1.35);c.restore()});c.restore();
 c.strokeStyle=gradient(c,0,197,0,205,[[0,'#e2c590'],[1,'#8f6c42']]);c.lineWidth=3.4;c.beginPath();c.ellipse(54,201,21.5,4.6,0,0,TAU);c.stroke();c.strokeStyle='rgba(255,240,205,.45)';c.lineWidth=1;c.beginPath();c.ellipse(54,200,21,4,0,Math.PI*1.05,Math.PI*1.95);c.stroke()}
function drawSurface(c,t){c.fillStyle=gradient(c,0,SURFACE-2,0,SURFACE+5,[[0,'rgba(236,246,232,.0)'],[.5,'rgba(236,246,232,.38)'],[1,'rgba(236,246,232,0)']]);c.fillRect(XL,SURFACE-2,XR-XL,7);
 for(let i=0;i<2;i++){c.strokeStyle=i?'#d8e4c04a':'#d4ecdc9a';c.lineWidth=i?1:2;c.beginPath();for(let x=Math.floor(XL/8)*8;x<=XR+8;x+=8){const y=SURFACE+Math.sin(x*.028+t*1.7+i)*2+i*5;c.lineTo(x,y)}c.stroke()}
 // Glitter where the sun meets the water.
 for(let i=0;i<34;i++){const k=Math.sin(i*12.9898)*43758.5453,u=k-Math.floor(k),x=784+(u-.5)*(170+i*3),y=SURFACE-1+(i%5)*1.6,a=Math.max(0,Math.sin(t*3.1+i*1.7));if(a<.15)continue;line(c,x-3-a*3,y,x+3+a*3,y,`rgba(255,248,222,${.75*a})`,1.3)}}

function drawLine(c,p,g){const tip=rodTip(p,g),strain=clamp((p.tension-.35)/.65,0,1),shake=strain>.6?Math.sin(g.time*70)*strain*2.5:0,slack=1-clamp(p.tension*1.4,0,1),endX=p.x-(p.id?-10:10),endY=p.y-14;c.strokeStyle=strain>0?`rgba(${Math.round(230+10*strain)},${Math.round(200-110*strain)},${Math.round(170-90*strain)},${.7+.3*strain})`:p.id?'#f8d29d9c':'#d5f1dfac';c.lineWidth=1.35+strain*.9;c.beginPath();c.moveTo(tip.x,tip.y);c.quadraticCurveTo((tip.x+endX)/2+(tip.x+(p.x-tip.x)*.65-(tip.x+endX)/2)*slack+Math.sin(g.time*2)*2*slack+shake,(tip.y+endY)/2+shake,endX,endY);c.stroke();c.save();c.translate(p.x,p.y);if(p.id)c.scale(-1,1);c.strokeStyle='#e4dfbb';c.lineWidth=2.2;c.lineJoin='round';c.beginPath();c.moveTo(-10,-14);c.lineTo(-10,0);c.quadraticCurveTo(-10,9,-3,9);c.quadraticCurveTo(4,9,4,2);c.lineTo(0,0);c.stroke();if(p.fish===null&&!p.boot)ellipse(c,1,-1,3.2,2,'#d4a08c');c.restore()}
function drawBoot(c,b,t){if(b.state==='waiting')return;let x=b.x,y=b.y,angle=b.state==='hooked'?Math.sin(t*3)*.14:-.12;if(b.state==='tossed'){const u=clamp(b.age/1.1,0,1);x=b.startX+((b.owner?W-75:75)-b.startX)*u;y=b.startY+(211-b.startY)*u-Math.sin(u*Math.PI)*140;angle+=u*3;}c.save();c.translate(x,y);c.rotate(angle);if(b.state==='free')ellipse(c,0,0,30,4,'#071c2c55');const rubber=gradient(c,-16,-42,20,0,[[0,'#343d42'],[.5,'#111b22'],[1,'#050d14']]);path(c,p=>{p.moveTo(-17,-43);p.lineTo(7,-43);p.lineTo(6,-15);p.quadraticCurveTo(12,-12,24,-11);p.quadraticCurveTo(34,-10,33,-1);p.lineTo(-17,-1);p.quadraticCurveTo(-20,-9,-17,-19);p.closePath()},rubber);line(c,-15,-41,5,-41,'#667274',2.5);line(c,-16,-36,-16,-13,'#67727566',2);line(c,-17,0,32,0,'#030b12',5);for(let xx=-14;xx<32;xx+=7)line(c,xx,1,xx+3,1,'#596166',1);line(c,-11,-11,4,-10,'#78817a33',1);c.restore()}
function drawShark(c,s,t){c.save();c.translate(s.x,s.y);c.scale(s.dir,1);const wag=Math.sin(t*4)*7,open=s.state==='bite'?Math.sin(clamp(s.age/.23,0,1)*Math.PI*.7)*15:s.state==='chew'?Math.max(0,Math.sin(s.age*22))*7:0;
 path(c,p=>{p.moveTo(-71,-4);p.lineTo(-122,-37+wag);p.quadraticCurveTo(-114,-4,-99,4);p.lineTo(-119,27+wag);p.quadraticCurveTo(-91,21,-71,4)},'#416778');path(c,p=>{p.moveTo(-14,-20);p.lineTo(1,-66);p.quadraticCurveTo(8,-36,28,-22)},'#3b6072');
 const body=gradient(c,0,-23,0,23,[[0,'#3c6074'],[.45,'#6d969f'],[.73,'#99b6b2'],[1,'#c2cec0']]);path(c,p=>{p.moveTo(-83,-1);p.quadraticCurveTo(-43,-23,19,-24);p.quadraticCurveTo(69,-24,98,-6);p.quadraticCurveTo(107,1,91,6);p.lineTo(64,8);p.quadraticCurveTo(80,10,92,10+open);p.quadraticCurveTo(58,29,8,23);p.quadraticCurveTo(-38,18,-83,4)},body);c.strokeStyle='rgba(30,58,70,.55)';c.lineWidth=1.1;c.stroke();c.fillStyle='rgba(236,248,246,.24)';c.beginPath();c.ellipse(14,-16,56,3.6,-.02,0,TAU);c.fill();
 // Near-side pectoral fin: a broad blade joined along the lower flank just behind the gill slits,
 // sweeping down and back. Its base blends into the body; the blade strokes out and folds back in.
 {const beat=t*(s.state==='bite'?7:2.6),out=.5+.5*Math.sin(beat);c.save();c.translate(22,13);c.rotate(.26*(1-out)-.06*out);c.scale(1,.86+.22*out);
  c.fillStyle=gradient(c,0,-2,-24,36,[[0,'#8fb0b3'],[.3,'#6d929c'],[1,'#3a6474']]);c.beginPath();c.moveTo(13,-3);c.quadraticCurveTo(8,10,-8,22);c.quadraticCurveTo(-20,31,-32,38);c.quadraticCurveTo(-24,26,-19,16);c.quadraticCurveTo(-15,7,-12,-1);c.quadraticCurveTo(0,-5,13,-3);c.closePath();c.fill();
  c.strokeStyle='rgba(30,58,70,.45)';c.lineWidth=.9;c.beginPath();c.moveTo(12,1);c.quadraticCurveTo(8,10,-8,22);c.quadraticCurveTo(-20,31,-32,38);c.quadraticCurveTo(-24,26,-19,16);c.quadraticCurveTo(-15,7,-13,3);c.stroke();
  c.strokeStyle='rgba(230,245,242,.3)';c.lineWidth=1;c.beginPath();c.moveTo(9,4);c.quadraticCurveTo(4,12,-8,20);c.stroke();c.restore()}
 if(open>1){path(c,p=>{p.moveTo(60,5);p.lineTo(95,5);p.lineTo(91,11+open);p.quadraticCurveTo(77,16,60,5)},'#172e3b');for(let x=68;x<94;x+=6)path(c,p=>{p.moveTo(x,5);p.lineTo(x+3,11);p.lineTo(x+5,5)},'#f1edcf');for(let x=76;x<92;x+=7)path(c,p=>{p.moveTo(x,10+open);p.lineTo(x+3,5+open);p.lineTo(x+5,10+open)},'#e1e2cc')}
 line(c,60,5,93,6,'#385e6a',1.4);for(let i=0;i<3;i++){c.strokeStyle='#3e6674';c.lineWidth=1.6;c.beginPath();c.moveTo(41-i*7,-12);c.quadraticCurveTo(35-i*7,0,40-i*7,10);c.stroke()}ellipse(c,73,-9,3.5,3,'#1c3540');ellipse(c,74,-10,1,1,'#c5d8d0');line(c,92,-7,96,-6,'#3f6773',1);c.restore()}
// Catch tally: a mini fish per weight class with its count, right-aligned in the score panel.
export function miniFish(c,x,y,weight,s=1){const col=FISH_COLORS[weight]??FISH_COLORS[6];c.save();c.translate(x,y);c.scale(s,s);if(weight===TUNA_WEIGHT){path(c,p=>{p.moveTo(-6,0);p.quadraticCurveTo(-8.5,-2,-10.5,-5.5);p.quadraticCurveTo(-8.5,0,-10.5,5.5);p.quadraticCurveTo(-8.5,2,-6,0)},col[2]);path(c,p=>{p.ellipse(1,0,7.4,3.9,0,0,TAU)},col[0]);path(c,p=>{p.ellipse(1,1.4,6.6,2,0,0,TAU)},col[1]);for(const fx of [-3,-4.6])for(const sg of [-1,1])ellipse(c,fx,sg*2.4,.7,.7,'#f2c84b');ellipse(c,5,-.8,1,1,'#0b1220');c.restore();return}if(weight===TROPHY_WEIGHT){path(c,p=>{p.moveTo(-6,0);p.quadraticCurveTo(-9,-2,-10.5,-5);p.quadraticCurveTo(-9,0,-10.5,5);p.quadraticCurveTo(-9,2,-6,0)},col[2]);path(c,p=>{p.moveTo(-1,-2.6);p.lineTo(0,-6);p.lineTo(2.4,-2.6)},col[2]);path(c,p=>{p.ellipse(0,0,6.6,2.7,0,0,TAU)},col[0]);line(c,5,-.4,12,-.2,col[2],1.1);ellipse(c,4,-.7,.9,.9,'#142e36');c.restore();return}path(c,p=>{p.moveTo(-6,0);p.lineTo(-10,-4);p.lineTo(-10,4);p.closePath()},col[2]);path(c,p=>{p.ellipse(1,0,7,weight===TROPHY_WEIGHT?4.4:3.6,0,0,TAU)},col[0]);ellipse(c,4.4,-.8,1,1,'#142e36');c.restore()}
function drawTally(c,p,right,y){const counts=[TROPHY_WEIGHT,TUNA_WEIGHT,6,4,2].map(w=>[w,p.catches.filter(v=>v===w).length]).filter(([,n])=>n>0);if(!counts.length){text(c,'no catch yet',right-3,y+7,'11px sans-serif','#a7c5c3','right');return}let x=right;c.font='600 10px sans-serif';for(const [w,n]of counts){const label='×'+n,width=c.measureText(label).width;text(c,label,x,y+4,'600 10px sans-serif','#cfe0d8','right');x-=width+2;miniFish(c,x-8,y,w,w===TROPHY_WEIGHT?1.1:.9);x-=24}}
function drawTension(c,p,x,g){if(p.tension<=.02&&!p.reeling)return;const v=clamp(p.tension,0,1),color=v>.72?'#ee6b55':v>.45?'#e8b955':'#9fd6a8',pulse=v>.72?.85+.15*Math.sin(g.time*18):1;c.fillStyle='#21464ee8';c.beginPath();c.roundRect(x,136,220,16,6);c.fill();text(c,'LINE',x+10,148,'600 9px sans-serif','#a7c5c3');c.fillStyle='#30565a';c.fillRect(x+40,141,168,6);c.globalAlpha*=pulse;c.fillStyle=color;c.fillRect(x+40,141,168*v,6);c.globalAlpha/=pulse}
function drawHud(c,g){for(const p of g.players){const x=p.id?W-248:28,color=p.id?'#f0be83':'#bde1c6',label=g.mode==='cpu'?(p.id?'CPU':'YOU'):`PLAYER ${p.id+1}`;c.fillStyle='#183b43dd';c.beginPath();c.roundRect(x,22,220,83,12);c.fill();line(c,x+14,23,x+205,23,color+'65',1);text(c,label,x+16,45,'600 11px sans-serif',color);text(c,String(p.score).padStart(2,'0'),x+15,84,'600 35px sans-serif','#f4ecd4');text(c,'LB',x+65,82,'600 11px sans-serif',color);drawTally(c,p,x+205,41);c.fillStyle='#30565a';c.fillRect(x+96,71,107,6);c.fillStyle=color;c.fillRect(x+96,71,107*Math.min(1,p.score/GOAL),6);if(p.boot){c.fillStyle='#21464ee8';c.beginPath();c.roundRect(x,109,220,24,6);c.fill();text(c,p.id&&g.mode==='cpu'?'OLD BOOT · HAULING':'OLD BOOT · HOLD TO HAUL',x+110,125,'600 10px sans-serif',color,'center')}else if(p.fish!==null){const f=g.fish[p.fish],human=!(p.id&&g.mode==='cpu'),status=human&&p.tension>.72?'EASE OFF!':human?(p.id?'ENTER · FAST REEL':'SPACE · FAST REEL'):p.reeling?'REELING':p.tension>.5?'EASING OFF':'FISH ON';c.fillStyle='#21464ee8';c.beginPath();c.roundRect(x,109,220,24,6);c.fill();text(c,`${f.trophy?(f.kind==='tuna'?'TUNA · ':'MARLIN · '):''}${f.weight} LB · ${status}`,x+110,125,'600 11px sans-serif',color,'center');drawTension(c,p,x,g)}}
 text(c,'FISHING DERBY',W/2,49,'600 23px sans-serif','#264b53','center');text(c,'FIRST TO 99 LB',W/2,72,'600 11px sans-serif','#4b6e70','center');const minutes=Math.floor(g.elapsed/60),seconds=Math.floor(g.elapsed%60);text(c,`${minutes}:${String(seconds).padStart(2,'0')}`,W/2,92,'11px sans-serif','#587b7e','center');
 if(g.state==='celebrating'||g.state==='over'){const who=g.mode==='cpu'?(g.winner===0?'YOU WIN!':'CPU WINS'):`PLAYER ${g.winner+1} WINS`;c.fillStyle='#e8e2bded';c.beginPath();c.roundRect(437,154,326,57,14);c.fill();text(c,who,600,191,'600 25px sans-serif','#2a5256','center')}
}
export function render(c,g,{effects=[],showHud=true,view=null}={}){XL=view?Math.min(0,view.x0):0;XR=view?Math.max(W,view.x1):W;YT=view?Math.min(0,view.y0):0;YB=view?Math.max(H,view.y1):H;
 c.save();c.clearRect(XL,YT,XR-XL,YB-YT);drawSky(c,g.time);drawWater(c,g.time);if(g.boot.state==='free')drawBoot(c,g.boot,g.time);for(const f of g.fish)f.animTime=g.time;
 if(g.crab)drawCrab(c,g.crab,g);for(const f of g.fish)if(f.state==='free'||f.state==='fleeing')drawFish(c,f,{angle:Math.sin(g.time*1.4+f.phase)*.025});
 for(const p of g.players)drawLine(c,p,g);if(g.boot.state!=='free')drawBoot(c,g.boot,g.time);
 for(const f of g.fish)if(f.state==='hooked'){const p=g.players[f.owner];c.save();c.translate(p.x,p.y);c.rotate(f.angle);drawFish(c,f,{x:-f.dir*f.length*.65,y:2,hooked:true,opacity:.96});c.restore()}
 drawShark(c,g.shark,g.time);drawDepthHaze(c);
 for(const f of g.fish){if(f.state==='landed'){const u=clamp(f.age/.85,0,1),endX=f.owner?W-54:54;drawFish(c,f,{x:f.startX+(endX-f.startX)*u,y:f.startY+(207-f.startY)*u-Math.sin(u*Math.PI)*115,angle:f.angle+f.dir*u*2,scale:1-u*.45,opacity:1-clamp((f.age-.85)/.2,0,1)})}if(f.state==='eaten'){const u=clamp(f.age/.3,0,1);drawFish(c,f,{x:f.x+(g.shark.x+g.shark.dir*86-f.x)*u,y:f.y+(g.shark.y+8-f.y)*u,angle:f.angle*(1-u),scale:1-u,opacity:1-u})}}
 drawSurface(c,g.time);drawDock(c,false,g.players[0]);drawDock(c,true,g.players[1]);for(const p of g.players)drawAngler(c,p,g);for(const e of effects){const a=clamp(e.life/e.duration,0,1);if(e.text){text(c,e.text,e.x,e.y,'600 20px sans-serif',`rgba(32,77,80,${a})`,'center')}else if(e.kind==='bubble'){c.strokeStyle=`rgba(208,237,223,${a*.75})`;c.lineWidth=1.4;c.beginPath();c.arc(e.x,e.y,e.r,0,TAU);c.stroke()}else ellipse(c,e.x,e.y,e.r,e.r*1.8,`rgba(207,235,219,${a})`)}if(showHud)drawHud(c,g);c.restore()}
