import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { ops, roads, buildGrid, clamp, mix, SIZE, HALF, WATER, smooth } from './world.mjs?v=rope';
import * as sim from './sim.mjs?v=rope';
import { createTerrain } from './terrain.mjs?v=rope';
import { createModel, createBase, createBridge, createRunway, char } from './models.mjs?v=rope';
import { createFx } from './fx.mjs?v=rope';
import { createPost } from './post.mjs?v=rope';
import { createRotor } from './rotor.mjs?v=immersive';
import { edgePoint } from './hud.mjs?v=rope';
import { sounds } from './audio.mjs?v=rope';

const $=id=>document.getElementById(id);
const canvas=$('game'),stage=$('stage'),overlay=$('overlay');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
renderer.toneMapping=THREE.NoToneMapping;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const post=createPost(renderer),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(33,1.5,4,420);
const sun=new THREE.DirectionalLight(0xffffff,3);
sun.castShadow=true;sun.shadow.mapSize.set(3072,3072);sun.shadow.bias=-.0004;sun.shadow.normalBias=.05;sun.shadow.radius=2.2;
Object.assign(sun.shadow.camera,{left:-58,right:58,top:58,bottom:-58,near:10,far:260});
const fill=new THREE.HemisphereLight(0xffffff,0x666666,.5);
scene.add(sun,sun.target,fill);
// Night lighting: a landing light under the nose. Kept in every scene so
// shaders are not rebuilt between operations.
const lamp=new THREE.SpotLight(0xe8f0ff,0,70,.36,.7,1.1);scene.add(lamp,lamp.target);

const moods={
  valley:{sun:[-.6,.68,.48],color:0xffe2ba,power:3.9,sky:[0x86a9d0,0xdedcd0,0x6a6a52],fill:1.1,env:1.05,fog:0xb9c0b8,far:[90,360],exposure:.9,lift:[.004,.008,.014],gain:[1.03,1,.96],bloom:.06,sat:.94},
  canyon:{sun:[.62,.68,.38],color:0xffddb6,power:3.9,sky:[0x86aad6,0xe6d6c0,0x94755c],fill:1.05,env:1,fog:0xd8bfa6,far:[100,380],exposure:.8,lift:[.01,.006,.012],gain:[1.02,1,.97],bloom:.06,sat:.88},
  night:{sun:[-.5,.72,-.42],color:0xb9caf0,power:1.15,sky:[0x1b2a42,0x3b4a60,0x15191e],fill:.9,env:.85,fog:0x141d28,far:[70,300],exposure:1.25,lift:[.004,.008,.016],gain:[.97,1,1.05],bloom:.17,sat:.72}
};
const pmrem=new THREE.PMREMGenerator(renderer),envs={};
function environment(mood){
  const m=moods[mood];
  if(envs[mood])return envs[mood];
  const s=new THREE.Scene(),c=m.sky.map(h=>new THREE.Color(h)),d=new THREE.Vector3(...m.sun).normalize();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50,48,32),new THREE.ShaderMaterial({side:THREE.BackSide,uniforms:{a:{value:c[0]},b:{value:c[1]},g:{value:c[2]},d:{value:d},l:{value:new THREE.Color(m.color)},p:{value:m.power}},
    vertexShader:'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform vec3 a,b,g,d,l;uniform float p;varying vec3 v;void main(){vec3 n=normalize(v);vec3 c=n.y>0.?mix(b,a,pow(n.y,.5)):mix(b*.7,g,smoothstep(0.,-.16,n.y));
      float k=max(0.,dot(n,d));c+=l*(pow(k,300.)*p*5.+pow(k,9.)*.13*p);float w=sin(n.x*7.+sin(n.z*5.)*2.)*sin(n.z*9.+n.y*11.);c+=b*.35*smoothstep(.35,.9,w)*smoothstep(.05,.3,n.y);gl_FragColor=vec4(c,1.);}`})));
  return envs[mood]=pmrem.fromScene(s,.01).texture;
}

const aircraft=await new GLTFLoader().loadAsync(new URL('./airwolf.glb?v=blender-flight',import.meta.url).href);
const ship=aircraft.scene;ship.scale.setScalar(1.23);
ship.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
const mainRotor=ship.getObjectByName('MainRotor'),tailRotor=ship.getObjectByName('TailRotor');
scene.add(ship);
// Winch rope: short segments along a swinging curve from the side door.
const ROPE=18,ropeUp=new THREE.Vector3(0,1,0),ropeA=new THREE.Vector3(),ropeB=new THREE.Vector3(),ropeC=new THREE.Vector3(),ropeP=new THREE.Vector3(),ropeQ=new THREE.Vector3(),ropeD=new THREE.Object3D();
const rope=new THREE.InstancedMesh(new THREE.CylinderGeometry(.075,.075,1,7),new THREE.MeshStandardMaterial({color:0xd9bd84,roughness:.9}),ROPE);
rope.castShadow=true;rope.frustumCulled=false;rope.visible=false;
const hook=new THREE.Group();
{const m=new THREE.MeshStandardMaterial({color:0xe08a24,roughness:.45,metalness:.3}),ring=new THREE.Mesh(new THREE.TorusGeometry(.27,.075,8,18),m),ball=new THREE.Mesh(new THREE.SphereGeometry(.17,12,8),m);ball.position.y=.38;hook.add(ring,ball);hook.traverse(o=>{o.castShadow=true;});}
hook.visible=false;scene.add(rope,hook);
let ropeOut=0;
const loadTop=u=>u.kind==='pilot'?1.5:u.kind==='recorder'?1.1:1.55;
function syncRope(dt){
  const p=state.player,u=p.crash?null:p.winching,w=u?sim.ropeAt(p.winch):null;
  ropeOut=w?w.out:Math.max(0,ropeOut-dt*2.4);
  rope.visible=hook.visible=ropeOut>.02&&!p.crash;
  if(!rope.visible)return;
  // Use whichever door faces the camera, so the rope is never behind the hull.
  const c=Math.cos(p.heading),n=-Math.sin(p.heading),side=c*eye.x+n*eye.z>0?1:-1;
  ropeA.set(p.x+c*side*1.5,p.y-.1,p.z+n*side*1.5);
  if(u){ropeC.set(u.x,u.y+loadTop(u),u.z);}
  const sway=Math.sin(time*2.6)*.5*ropeOut*(w&&w.lift>0?1.3:.7);
  ropeB.lerpVectors(ropeA,ropeC,ropeOut);ropeB.x+=sway*(w&&w.out===1?0:1);ropeB.z+=sway*.6*(w&&w.out===1?0:1);
  const len=ropeA.distanceTo(ropeB);
  ropeD.position.lerpVectors(ropeA,ropeB,.5);const mx=ropeD.position.x-p.vx*.06-sway*.5,my=ropeD.position.y-len*.06,mz=ropeD.position.z-p.vz*.06-sway*.3;
  const at=(t,v)=>{const q=1-t;return v.set(q*q*ropeA.x+2*q*t*mx+t*t*ropeB.x,q*q*ropeA.y+2*q*t*my+t*t*ropeB.y,q*q*ropeA.z+2*q*t*mz+t*t*ropeB.z);};
  at(0,ropeP);
  for(let i=0;i<ROPE;i++){
    at((i+1)/ROPE,ropeQ);ropeD.position.lerpVectors(ropeP,ropeQ,.5);const l=ropeP.distanceTo(ropeQ)||.001;
    ropeD.scale.set(1,l*1.06,1);ropeD.quaternion.setFromUnitVectors(ropeUp,ropeQ.sub(ropeP).divideScalar(l));ropeD.updateMatrix();rope.setMatrixAt(i,ropeD.matrix);at((i+1)/ROPE,ropeP);
  }
  rope.instanceMatrix.needsUpdate=true;hook.position.copy(ropeB);hook.rotation.y=time*1.6;
  // The load hangs from the hook, turning slowly as it is reeled in.
  const m=u&&models.get(u.id);
  if(m&&w.lift>0){m.up=w.lift;m.group.position.set(ropeB.x,ropeB.y-loadTop(u),ropeB.z);m.group.rotation.y=(m.turn??=m.group.rotation.y)+w.lift*2.4;m.group.rotation.z=sway*.16;if(m.head)m.head.rotation.z=.12;}
  if(u&&p.winch>.02&&(w.out<1||w.lift>0)&&(ropeTick-=dt)<=0){ropeTick=.11;play('winch',w.lift>0?1:.6);}
}
let ropeTick=0;

const fx=createFx(scene,(x,z)=>state?Math.max(WATER,state.grid.sample(x,z)):0);
const lands=new Map(),models=new Map(),shotMeshes=new Map();
let state,land,wrecks=[],phase='ready',soundOn=true,best=0,previous=performance.now(),time=0,shake=0,hurt=0,notes=[],audio,rotor,mapOpen=false,selected=1,lockBeep=0;
try{best=Number(localStorage.getItem('airwolf-best'))||0;}catch{}

function loadLand(i){
  if(!lands.has(i)){
    const grid=buildGrid(i),t=createTerrain(i,grid),props=new THREE.Group(),home=ops[i].home,pad=createBase(i);
    pad.position.set(home.x,grid.sample(home.x,home.z)+.1,home.z);props.add(pad);
    if(i===0)props.add(createBridge(-16,22,-20,1.35,-.02));
    if(i===2){
      props.add(createRunway());
      const c=document.createElement('canvas');c.width=c.height=128;const k=c.getContext('2d'),r=k.createRadialGradient(64,64,2,64,64,64);r.addColorStop(0,'#fff');r.addColorStop(.35,'#777');r.addColorStop(1,'#000');k.fillStyle=r;k.fillRect(0,0,128,128);
      const map=new THREE.CanvasTexture(c),glow=new THREE.MeshBasicMaterial({map,color:new THREE.Color(.62,.4,.19),blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
      const pool=(x,z,s)=>{const g=new THREE.PlaneGeometry(s,s,10,10);g.rotateX(-Math.PI/2);const p=g.attributes.position;for(let n=0;n<p.count;n++)p.setY(n,Math.max(grid.sample(x+p.getX(n),z+p.getZ(n)),x+p.getX(n)>-46&&x+p.getX(n)<74&&Math.abs(z+p.getZ(n))<116?.82:-9)+.12);const m=new THREE.Mesh(g,glow);m.position.set(x,0,z);props.add(m);};
      for(const u of ops[i].units)if(u.route===undefined&&/^(radar|hangar|power|bunker|prison|barracks|tower)$/.test(u.kind))pool(u.x+(u.kind==='hangar'?-9:0),u.z+(u.kind==='hangar'?0:5),{tower:15,radar:22}[u.kind]||27);
      for(let z=-90;z<=90;z+=36)pool(50,z,24);pool(home.x,home.z,34);
    }
    t.group.add(props);scene.add(t.group);lands.set(i,{...t,grid,chart:chart(i,grid)});
  }
  for(const [k,l] of lands)l.group.visible=k===i;
  land=lands.get(i);
  const m=moods[ops[i].theme];
  sun.color.set(m.color);sun.intensity=m.power;fill.color.set(m.sky[0]);fill.groundColor.set(m.sky[2]);fill.intensity=m.fill;
  scene.environment=environment(ops[i].theme);scene.environmentIntensity=m.env;scene.fog=new THREE.Fog(m.fog,...m.far);scene.background=new THREE.Color(m.fog);
  lamp.intensity=i===2?300:0;
  const L=post.look;L.exposure.value=m.exposure;L.bloom.value=m.bloom;L.sat.value=m.sat;L.lift.value.set(...m.lift);L.gain.value.set(...m.gain);
  for(const s of [fx.dark]){const u=s.m.uniforms;u.light.value.set(m.color).multiplyScalar(m.power*.42);u.sky.value.set(m.sky[1]).multiplyScalar(i===2?.35:.4);}
}
// Relief chart for the minimap and the tactical map.
function chart(i,grid){
  const n=384,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),img=g.createImageData(n,n),S=HALF*2+24;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const X=x/n*S-S/2,Z=y/n*S-S/2,h=grid.sample(X,Z),l=clamp(.62+(grid.sample(X-2,Z-2)-grid.sample(X+2,Z+2))*.11,.25,1.25),k=(y*n+x)*4,t=clamp(h/22,0,1);
    const p=h<WATER?[38,70,84]:[[mix(112,170,t),mix(128,166,t),mix(88,140,t)],[mix(146,196,t),mix(104,140,t),mix(74,98,t)],[mix(54,104,t),mix(66,118,t),mix(76,128,t)]][i].map(v=>v*l);
    img.data.set([...p,255],k);
  }
  g.putImageData(img,0,0);g.lineJoin='round';g.lineCap='round';
  if(i===2){g.fillStyle='#8f989c';g.fillRect((-46+S/2)/S*n,(-116+S/2)/S*n,120/S*n,232/S*n);g.fillStyle='#4a5054';g.fillRect((-38+S/2)/S*n,(-116+S/2)/S*n,26/S*n,232/S*n);}
  for(const [w,col] of [[5,'#0005'],[2.6,'#e5d9b8']])for(const line of roads[i]){g.strokeStyle=col;g.lineWidth=w;g.beginPath();line.forEach((p,k)=>g[k?'lineTo':'moveTo']((p[0]+S/2)/S*n,(p[1]+S/2)/S*n));g.stroke();}
  return {canvas:c,S};
}
function clearViews(){
  for(const m of models.values())scene.remove(m.group);models.clear();
  for(const w of wrecks)scene.remove(w.group);wrecks=[];
  for(const m of shotMeshes.values())scene.remove(m);shotMeshes.clear();fx.clear();
}
function load(level,score=0){
  clearViews();selected=level;loadLand(level-1);
  state=sim.create(level,score,land.grid);phase='ready';notes=[];mapOpen=false;shake=hurt=0;ship.visible=true;
  $('level-name').textContent='· '+state.op.name;
  for(const b of $('routes').children)b.setAttribute('aria-pressed',String(+b.value===level));
  snapCamera();
}

// ---- drawing the state -------------------------------------------------
const shells={};
function shotMesh(r){
  if(r.kind==='round'||r.kind==='flak'||r.kind==='shell')return null;
  if(!shells[r.kind]){
    const g=new THREE.Group(),big=r.kind!=='rocket',s=big?1:.72,body=new THREE.MeshStandardMaterial({color:r.kind==='sam'?0xb8b4a4:0xd8d8d0,roughness:.5,metalness:.3}),dark=new THREE.MeshStandardMaterial({color:0x2b2c2c,roughness:.6});
    const a=(geo,m,z,rot=1)=>{const o=new THREE.Mesh(geo,m);if(rot)o.rotation.x=-Math.PI/2;o.position.z=z;g.add(o);return o;};
    a(new THREE.CylinderGeometry(.11*s,.11*s,1.5*s,12),body,0);a(new THREE.ConeGeometry(.11*s,.32*s,12),dark,-.9*s);
    for(let i=0;i<4;i++){const f=new THREE.Mesh(new THREE.BoxGeometry(.5*s,.02,.28*s),dark);f.rotation.z=i*Math.PI/2+.785;f.position.z=.6*s;g.add(f);if(big){const q=f.clone();q.scale.set(.7,1,.6);q.position.z=-.3;g.add(q);}}
    shells[r.kind]=g;
  }
  const m=shells[r.kind].clone();scene.add(m);return m;
}
const near=(x,z)=>clamp(1-Math.hypot(x-state.player.x,z-state.player.z)/90,.08,1);
const play=(name,...a)=>{if(soundOn&&audio&&audio.state==='running')try{sounds[name](audio,...a);}catch{}};
const earth=[[.34,.31,.21],[.6,.42,.29],[.25,.27,.29]];
function events(){
  for(const e of state.events){
    if(e.type==='say')notes=[{text:e.text,time:e.time},...notes].slice(0,2);
    if(e.type==='launch'){
      const r=e.shot,v=near(r.x,r.z);play(r.kind,v);
      if(r.kind==='round'){fx.glow(r.x,r.y,r.z,1.5,[7,4.6,1.6],.045);const c=Math.random()*.8;fx.puffAt({x:r.x,y:r.y-.3,z:r.z,vx:-r.vz*.04,vy:c,vz:r.vx*.04,g:12,s0:.12,s1:.12,life:.5,c:[.9,.65,.25],a:1});}
      else if(r.kind==='flak'||r.kind==='shell'){fx.glow(r.x,r.y,r.z,r.kind==='shell'?3.4:1.5,[8,4.4,1.5],.06);if(r.kind==='shell'){fx.dust(r.x,r.y-1,r.z,7,earth[state.index],6);fx.flash(r.x,r.y,r.z,260);}}
      else{fx.glow(r.x,r.y,r.z,2.4,[8,5,2],.08);for(let i=0;i<5;i++)fx.smoke(r.x,r.y,r.z,.9,1,.6,.4,.5);}
    }
    if(e.type==='impact'){
      const {x,y,z,shot:r,unit}=e,v=near(x,z);
      if(r.kind==='round'||r.kind==='flak'){
        if(unit){fx.sparks(x,y,z,5,7);fx.glow(x,y,z,1.1,[7,4,1.4],.05);if(r.mine)play('hit',v);}
        else if(e.wet)fx.spray(x,y,z,4,6);else{fx.dust(x,y,z,2,earth[state.index],2.4);if(Math.random()<.3)fx.sparks(x,y+.1,z,2,5);}
      }else{
        if(e.wet&&!unit){fx.spray(x,y,z,34,13);play('boom',v*.5);}
        else{fx.boom(x,y,z,r.kind==='rocket'?.55:.9);play('boom',v*(r.kind==='rocket'?.55:.8));if(!unit)land.control.scorch(x,z,2.2);}
        shake=Math.max(shake,.25*v);
      }
    }
    if(e.type==='fizzle'&&e.shot.kind!=='round'&&e.shot.kind!=='flak')fx.boom(e.shot.x,e.shot.y,e.shot.z,.3);
    if(e.type==='destroyed')wreck(e.unit);
    if(e.type==='hurt'){hurt=1;shake=Math.max(shake,Math.min(.7,e.amount*.035));play('hurt');fx.sparks(state.player.x,state.player.y,state.player.z,10,8);}
    if(e.type==='down'){fx.boom(state.player.x,state.player.y,state.player.z,.9);play('boom',1);}
    if(e.type==='crashed'){const p=state.player;fx.boom(p.x,p.y,p.z,2.2);land.control.scorch(p.x,p.z,6);ship.visible=false;play('boom',1);shake=1;}
    if(e.type==='respawn'){ship.visible=true;snapCamera();}
    if(e.type==='pickup'||e.type==='delivered')play('pickup');
    if(e.type==='mission')play('mission');
    if(e.type==='empty')play('empty');
    if(e.type==='alarm')play('alarm');
  }
  state.events.length=0;
}
const force={radar:1.3,launcher:2.2,tankFarm:3,power:2.2,hangar:2,jet:1.5,bunker:3,boss:3.2,heli:1.4,prison:.5,hut:.9,tower:.7,aa:.9};
function wreck(u){
  const m=models.get(u.id);if(!m)return;models.delete(u.id);
  const k=force[u.kind]||1.2;
  fx.boom(u.x,u.y+u.tall,u.z,k);play('boom',near(u.x,u.z)*Math.min(1,.5+k*.2));shake=Math.max(shake,near(u.x,u.z)*k*.2);
  if(u.kind!=='prison')char(m.group);
  const w={group:m.group,m,u,t:0,air:u.air,vx:u.vx||0,vz:u.vz||0,vy:1,spin:Math.random()<.5?-1:1,burn:u.air?14:{tankFarm:60,bunker:40,hangar:36,power:40}[u.kind]||18,size:{tankFarm:3.4,hangar:3,bunker:3,power:2.8,boss:3.4}[u.kind]||1.7,next:0};
  if(!u.air)settle(w);
  wrecks.push(w);if(wrecks.length>50)scene.remove(wrecks.shift().group);
}
function settle(w){
  const {u,m,group:g}=w;w.down=true;land.control.scorch(g.position.x,g.position.z,w.size*2.1+1.5);
  const squash={tankFarm:.45,hangar:.42,bunker:.72,power:.5,radar:.62,barracks:.4,hut:.38,prison:.5,tower:.28}[u.kind];
  if(squash){g.scale.y=squash;g.rotation.z+=(Math.random()-.5)*.1;}
  else if(!u.air)g.rotation.z+=(Math.random()-.5)*.24;
  // Turrets and dishes are thrown clear by the blast.
  if(m.head&&u.kind!=='tower'){w.toss={o:m.head,vx:(Math.random()-.5)*5,vy:9+Math.random()*4,vz:(Math.random()-.5)*5,floor:u.kind==='radar'?.5:.3};}
}
function stepWrecks(dt){
  for(const w of wrecks){
    w.t+=dt;const g=w.group;
    if(w.air&&!w.down){
      w.vy-=dt*8;g.position.x+=w.vx*dt;g.position.y+=w.vy*dt;g.position.z+=w.vz*dt;g.rotation.y+=w.spin*dt*3.6;g.rotation.z+=w.spin*dt*.7;
      const floor=Math.max(WATER,land.grid.sample(g.position.x,g.position.z));
      if(g.position.y<floor+.5){g.position.y=floor+.3;fx.boom(g.position.x,floor,g.position.z,w.size*.9);play('boom',near(g.position.x,g.position.z));if(floor<=WATER){g.visible=false;w.burn=0;fx.spray(g.position.x,floor,g.position.z,40,14);}settle(w);}
    }
    if(w.toss){const s=w.toss,o=s.o;s.vy-=dt*20;o.position.x+=s.vx*dt;o.position.y+=s.vy*dt;o.position.z+=s.vz*dt;o.rotation.x+=dt*3;o.rotation.z+=dt*2;if(o.position.y<s.floor){o.position.y=s.floor;w.toss=null;}}
    if(w.t<w.burn&&near(g.position.x,g.position.z)>.1){
      w.next-=dt;if(w.next<=0){w.next=.085;const s=w.size*(1-.6*w.t/w.burn),a=Math.random()*6.28,r=Math.random()*s*.6,x=g.position.x+Math.cos(a)*r,y=g.position.y+.6,z=g.position.z+Math.sin(a)*r;
        fx.fire(x,y,z,s*1.1,.6);if(Math.random()<.6)fx.smoke(x,y+s,z,s*1.25,3.2,.06+Math.random()*.05,.5,4);}
    }
  }
}
function syncUnits(dt){
  const p=state.player;
  for(const u of state.units){
    let m=models.get(u.id);
    if(!m){m=createModel(u.kind,state.index);models.set(u.id,m);scene.add(m.group);}
    const g=m.group;g.position.set(u.x,u.y,u.z);
    // Let go too early and the load drops back to the ground.
    if(m.up>0&&p.winching!==u){m.up=Math.max(0,m.up-dt*2.2);g.position.y+=m.up*6;g.rotation.z=0;if(!m.up)m.turn=undefined;}
    if(u.air){g.rotation.set(-.006*Math.hypot(u.vx,u.vz)*1.4,u.heading,-(u.vx*Math.cos(u.heading)-u.vz*Math.sin(u.heading))*.02,'YXZ');
      if(u.kind==='boss'&&u.hp<u.maxHp*.5&&Math.random()<dt*22)fx.smoke(u.x,u.y+1,u.z,1.4,1.6,.1,.5,1);}
    else if(u.route!==undefined||u.kind==='tank'||u.kind==='truck'){
      const f=sim.forward(u.heading),h=(x,z)=>u.route!==undefined?sim.bridge(state,x,z):land.grid.sample(x,z);
      const pitch=Math.atan2(h(u.x+f.x*2,u.z+f.z*2)-h(u.x-f.x*2,u.z-f.z*2),4),roll=Math.atan2(h(u.x-f.z*1.2,u.z+f.x*1.2)-h(u.x+f.z*1.2,u.z-f.x*1.2),2.4);g.rotation.set(pitch,u.heading,roll,'YXZ');
      if(Math.hypot(u.vx,u.vz)>1&&state.index!==2&&Math.random()<dt*9&&near(u.x,u.z)>.3)fx.dust(u.x-f.x*2.6,u.y,u.z-f.z*2.6,1,earth[state.index],1.4);
    }else g.rotation.y=u.heading;
    if(m.head){
      if(u.kind==='radar')m.head.rotation.y+=dt*1.1;
      else if(m.wave){m.head.rotation.z=.25+Math.sin(time*6+u.id)*.5;g.rotation.y=Math.atan2(p.x-u.x,p.z-u.z);}
      else{m.head.rotation.y=u.aim;}
    }
    for(const [o,axis,rate] of m.spin)o.rotation[axis]+=dt*rate;
    if(m.lamp)m.lamp.visible=Math.sin(time*5)>0;
    if(u.kind==='pilot'&&!(m.up>0)&&Math.random()<dt*7&&near(u.x,u.z)>.2)fx.puffAt({x:u.x+1.4,y:u.y+.3,z:u.z,vx:.9,vy:2,vz:.3,drag:.3,s0:.5,s1:2.4,life:2.2,c:[.95,.4,.12],a:.5,in:.1});
  }
  for(const [id,m] of models)if(!state.units.some(u=>u.id===id)){scene.remove(m.group);models.delete(id);}
}
const ahead=new THREE.Vector3(),minusZ=new THREE.Vector3(0,0,-1);
function syncShots(dt){
  const live=new Set();
  for(const r of state.shots){
    live.add(r.id);
    if(!shotMeshes.has(r.id))shotMeshes.set(r.id,shotMesh(r));
    const m=shotMeshes.get(r.id);
    if(m){
      m.position.set(r.x,r.y,r.z);ahead.set(r.vx,r.vy,r.vz);const v=ahead.length();ahead.divideScalar(v||1);m.quaternion.setFromUnitVectors(minusZ,ahead);
      const n=Math.max(1,Math.ceil(v*dt/.7));
      for(let i=0;i<n;i++){const t=i/n*dt+.02,x=r.x-r.vx*t-ahead.x,y=r.y-r.vy*t-ahead.y,z=r.z-r.vz*t-ahead.z;fx.puffAt({x,y,z,vx:(Math.random()-.5)*.7,vy:.3,vz:(Math.random()-.5)*.7,drag:1,s0:.35,s1:r.kind==='rocket'?1.3:1.9,life:r.kind==='rocket'?.7:1.3,c:[.62,.6,.57],a:.34,in:.05});}
      fx.glow(r.x-ahead.x*1.2,r.y-ahead.y*1.2,r.z-ahead.z*1.2,1.1,[8,4.4,1.6],.03);
    }else{
      const own=r.kind==='round',big=r.kind==='shell';
      fx.bright.add({t:0,x:r.x,y:r.y,z:r.z,vx:r.vx,vy:r.vy,vz:r.vz,drag:0,g:0,r:0,spin:0,streak:own?.032:.04,s0:big?.55:own?.2:.34,s1:0,life:.03,c:own?[7,4.8,1.9]:big?[9,3.4,.8]:[9,2,.7],a:1});
      if(!own)fx.glow(r.x,r.y,r.z,big?1.7:1,[6,1.5,.4],.03,.5);
    }
  }
  for(const [id,m] of shotMeshes)if(!live.has(id)){if(m)scene.remove(m);shotMeshes.delete(id);}
}
function syncShip(dt){
  const p=state.player;
  ship.position.set(p.x,p.y+(p.landed?0:.06*Math.sin(time*2.3)),p.z);
  ship.rotation.set(p.pitch,p.heading,p.bank,'YXZ');
  mainRotor.rotation.y+=dt*31;tailRotor.rotation.x+=dt*42;
  const floor=Math.max(WATER,land.grid.sample(p.x,p.z)),gap=p.y-floor,low=smooth(10,3,gap);
  if(!p.crash&&phase==='playing'){
    // Rotor wash follows the surface below.
    const wet=land.grid.sample(p.x,p.z)<WATER;
    if(!wet&&Math.random()<dt*46*(.25+low)){const a=Math.random()*6.28,r=2.5+Math.random()*2.5,v=6+Math.random()*5,c=earth[state.index];fx.puffAt({x:p.x+Math.cos(a)*r,y:floor+.3,z:p.z+Math.sin(a)*r,vx:Math.cos(a)*v+p.vx*.2,vy:.7,vz:Math.sin(a)*v+p.vz*.2,drag:1.5,s0:.8,s1:4,life:1.5,c,a:.07+.27*low,in:.15,fade:1.3});}
    if(wet&&low>.3&&Math.random()<dt*40*low){const a=Math.random()*6.28,r=4+Math.random()*2;fx.puffAt({x:p.x+Math.cos(a)*r,y:WATER+.2,z:p.z+Math.sin(a)*r,vx:Math.cos(a)*6,vy:1.6,vz:Math.sin(a)*6,drag:1.3,g:3,s0:.4,s1:2,life:.8,c:[.85,.92,.94],a:.28});}
    const bad=1-p.hull/150;if(bad>.5&&Math.random()<dt*36*bad){const f=sim.forward(p.heading);fx.smoke(p.x-f.x*1.5,p.y+.8,p.z-f.z*1.5,.8+bad,1.5,.5-.46*bad,.45,1.2);if(bad>.78)fx.fire(p.x-f.x,p.y+.8,p.z-f.z,1,.25);}
  }else if(p.crash&&ship.visible&&Math.random()<dt*50){fx.smoke(p.x,p.y+.8,p.z,1.9,2,.06,.7,2);fx.fire(p.x,p.y+.5,p.z,2,.4);}
  land.step(time,p,wetWash(gap));
  syncRope(dt);
  const f=sim.forward(p.heading);lamp.position.set(p.x+f.x*2.2,p.y-.6,p.z+f.z*2.2);lamp.target.position.set(p.x+f.x*17,floor,p.z+f.z*17);lamp.target.updateMatrixWorld();
}
const wetWash=gap=>state.player.crash?0:smooth(11,4,gap);
const focus=new THREE.Vector3(),eye=new THREE.Vector3(Math.sin(.5)*.66,.96,Math.cos(.5)*.66).normalize();
let zoom=78;
function aimCamera(dt){
  const p=state.player,f=sim.forward(p.heading),k=dt?1-Math.exp(-dt*2.4):1,fast=Math.hypot(p.vx,p.vz);
  ahead.set(p.x+p.vx*.34+f.x*6.5,0,p.z+p.vz*.34+f.z*6.5);
  const y=Math.max(WATER,land.grid.sample(p.x,p.z))+3;
  focus.x+=(ahead.x-focus.x)*k;focus.z+=(ahead.z-focus.z)*k;focus.y+=(y-focus.y)*k*.6;
  const want=(camera.aspect<1?96:72)+fast*.34+(mapOpen?0:0);zoom+=(want-zoom)*(dt?1-Math.exp(-dt*1.3):1);
  camera.position.copy(focus).addScaledVector(eye,zoom);
  if(shake>.01){camera.position.x+=Math.sin(time*71)*shake*.7;camera.position.y+=Math.sin(time*83)*shake*.7;}
  camera.lookAt(focus.x+(shake>.01?Math.sin(time*67)*shake*.3:0),focus.y,focus.z);
  const m=moods[state.op.theme],d=new THREE.Vector3(...m.sun).normalize(),q=116/3072*8;
  // Move the shadow frame in whole texels so edges do not crawl.
  sun.target.position.set(Math.round(focus.x/q)*q,0,Math.round((focus.z-4)/q)*q);sun.position.copy(sun.target.position).addScaledVector(d,120);sun.target.updateMatrixWorld();
  camera.updateMatrixWorld();fx.dark.m.uniforms.sun.value.copy(d).transformDirection(camera.matrixWorldInverse);
}
function snapCamera(){zoom=78;focus.set(state.player.x,3,state.player.z);aimCamera(0);}

// ---- heads-up display ---------------------------------------------------
const sight=$('sight'),hud=sight.parentElement,ctx=sight.getContext('2d'),v3=new THREE.Vector3();
const project=(x,y,z)=>{v3.set(x,y,z).project(camera);return [(v3.x*.5+.5)*canvas.clientWidth,(.5-v3.y*.5)*canvas.clientHeight];};
const colors={radar:'#ff8a5c',rescue:'#7ff0c8',recorder:'#ffb454'};
const markOf=u=>u.kind==='pilot'?'#7ff0c8':u.kind==='recorder'?'#ffb454':u.kind==='crateFuel'?'#ff6b57':u.kind==='crateAmmo'?'#ffd766':u.kind==='crateHull'?'#7cd6f2':u.mission||u.kind==='boss'||u.kind==='prison'?'#ff8a5c':null;
function drawMap(x,y,size,full,span=0){
  const {canvas:c,S}=land.chart,p=state.player,view=full?S:span,cx=full?0:clamp(p.x,-S/2+view/2,S/2-view/2),cz=full?0:clamp(p.z,-S/2+view/2,S/2-view/2),k=size/view;
  ctx.save();ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
  ctx.drawImage(c,(cx-view/2+S/2)/S*c.width,(cz-view/2+S/2)/S*c.width,view/S*c.width,view/S*c.width,x,y,size,size);
  const at=(a,b)=>[x+size/2+(a-cx)*k,y+size/2+(b-cz)*k];
  const [hx,hy]=at(state.home.x,state.home.z);ctx.fillStyle='#f4f7ee';ctx.strokeStyle='#10242b';ctx.lineWidth=2;ctx.beginPath();ctx.arc(hx,hy,full?9:6,0,7);ctx.fill();ctx.stroke();ctx.fillStyle='#10242b';ctx.font=`bold ${full?12:9}px Outfit,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('H',hx,hy+.5);
  for(const u of state.units){
    const [a,b]=at(u.x,u.z),col=markOf(u),r=full?5:3.4;
    if(full&&u.kind==='sam'&&sim.networkUp(state,u)){ctx.strokeStyle='#ff51408a';ctx.lineWidth=1;ctx.beginPath();ctx.arc(a,b,54*k,0,7);ctx.stroke();}
    if(!col){if(u.kind==='hut')continue;ctx.fillStyle=u.kind==='sam'?'#ff5140':'#ffffffb0';ctx.fillRect(a-1.5,b-1.5,3,3);continue;}
    ctx.fillStyle=col;ctx.strokeStyle='#0d1c22';ctx.lineWidth=1.5;ctx.beginPath();
    if(u.kind.startsWith('crate'))ctx.rect(a-r+1,b-r+1,2*r-2,2*r-2);else if(u.kind==='pilot'||u.kind==='recorder')ctx.arc(a,b,r,0,7);else{ctx.moveTo(a,b-r-1);ctx.lineTo(a+r+1,b);ctx.lineTo(a,b+r+1);ctx.lineTo(a-r-1,b);ctx.closePath();}
    ctx.fill();ctx.stroke();
  }
  const [px,py]=at(p.x,p.z);ctx.translate(px,py);ctx.rotate(-p.heading);ctx.fillStyle='#9dfff0';ctx.strokeStyle='#08222a';ctx.lineWidth=1.5;ctx.beginPath();const s=full?1.5:1;ctx.moveTo(0,-8*s);ctx.lineTo(5*s,6*s);ctx.lineTo(0,3*s);ctx.lineTo(-5*s,6*s);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
}
function target(){
  // The nearest thing that advances the current mission.
  const p=state.player,near=l=>l.sort((a,b)=>sim.gap(p,a)-sim.gap(p,b))[0];
  if(state.stage==='home')return state.home;if(state.boss?.hp>0)return state.boss;
  if(p.aboard.length>=6)return state.home;
  const m=sim.current(state);if(!m)return null;
  return near(state.units.filter(u=>u.mission===m.id))||(m.id==='rescue'?(p.aboard.length?state.home:near(state.units.filter(u=>u.kind==='prison'))):null);
}
let lastArrow=null;
const ahead3=o=>v3.set(o.x,o.y||0,o.z).applyMatrix4(camera.matrixWorldInverse).z<-camera.near;
function drawSight(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const s=Math.min(2,devicePixelRatio||1);if(sight.width!==Math.round(w*s)||sight.height!==Math.round(h*s)){sight.width=Math.round(w*s);sight.height=Math.round(h*s);}
  ctx.setTransform(s,0,0,s,0,0);ctx.clearRect(0,0,w,h);ctx.textBaseline='alphabetic';lastArrow=null;
  const p=state.player,small=w<700,top=hud.querySelector('.hud-top').offsetHeight;
  if(mapOpen){
    const size=Math.min(h-top-(small?16:36),w*(small?.52:.6)),x=small?8:24,y=top+(small?8:18);
    ctx.fillStyle='#07141ad8';ctx.fillRect(0,0,w,h);drawMap(x,y,size,true);ctx.strokeStyle='#a5cfc9';ctx.lineWidth=1;ctx.strokeRect(x,y,size,size);
    const tx=x+size+(small?10:28),tw=w-tx-(small?6:22);ctx.textAlign='left';let ty=y+(small?10:16);
    const line=(t,font,c,gap)=>{ctx.font=font;ctx.fillStyle=c;let row='';for(const word of t.split(' ')){if(ctx.measureText(row+word).width>tw&&row){ctx.fillText(row,tx,ty);ty+=gap;row='';}row+=word+' ';}ctx.fillText(row,tx,ty);ty+=gap;};
    line(state.op.name.toUpperCase(),`700 ${small?12:20}px Outfit,sans-serif`,'#f0cb8b',small?16:28);
    for(const m of state.missions){const ok=m.done>=m.need;line((ok?'✓ ':'')+m.title+'  '+m.done+'/'+m.need,`600 ${small?9:15}px Outfit,sans-serif`,ok?'#8fe3bd':'#eef5f0',small?11:19);if(!ok&&!small)line(m.hint,'12px DM Sans,sans-serif','#a9bfbd',16);ty+=small?3:8;}
    if(!small)for(const [c,t] of [['#ff6b57','■ Fuel'],['#ffd766','■ Ammunition'],['#7cd6f2','■ Hull repair'],['#7ff0c8','● Survivor'],['#ff8a5c','◆ Objective'],['#ff5140','○ Live missile battery']])line(t,'600 12px DM Sans,sans-serif',c,17);
    return;
  }
  const lock=p.missiles&&!p.crash?sim.aimAt(state,62,.62,true)||sim.aimAt(state,58,.5):null;
  ctx.lineWidth=2;ctx.textAlign='center';ctx.font=`600 ${small?9:11}px Outfit,sans-serif`;
  if(!p.crash){
    const aim=sim.aimAt(state,44,.13),f=sim.forward(p.heading),ax=aim?aim.x:p.x+f.x*30,az=aim?aim.z:p.z+f.z*30,[x,y]=project(ax,aim?aim.y+aim.tall:Math.max(WATER,land.grid.sample(ax,az)),az);
    ctx.strokeStyle=aim?'#ff6d4d':'#f4f0d8c0';ctx.beginPath();ctx.arc(x,y,aim?11:8,0,7);ctx.stroke();for(let i=0;i<4;i++){const a=i*Math.PI/2;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*5,y+Math.sin(a)*5);ctx.lineTo(x+Math.cos(a)*15,y+Math.sin(a)*15);ctx.stroke();}
  }
  for(const u of state.units){
    const d=sim.gap(p,u);if(d>62)continue;
    const [x,y]=project(u.x,u.y+u.tall*2+.8,u.z);
    if(u===lock){const [a,b]=project(u.x,u.y+u.tall,u.z),r=20+u.radius*3;ctx.strokeStyle='#ffdd74';for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){ctx.beginPath();ctx.moveTo(a+i*r,b+j*(r-8));ctx.lineTo(a+i*r,b+j*r);ctx.lineTo(a+i*(r-8),b+j*r);ctx.stroke();}}
    if(sim.canGrab(u)&&u===p.winching)continue;
    if(sim.canGrab(u)){ctx.fillStyle=markOf(u);ctx.strokeStyle='#08161bcc';ctx.lineWidth=3;const t={pilot:'SURVIVOR',recorder:'RECORDER',crateFuel:'FUEL',crateAmmo:'AMMO',crateHull:'REPAIR'}[u.kind];ctx.strokeText(t,x,y-6);ctx.fillText(t,x,y-6);ctx.lineWidth=2;}
    else if(u.hp<u.maxHp&&u.kind!=='boss'){ctx.fillStyle='#0b1a20d0';ctx.fillRect(x-18,y-4,36,5);ctx.fillStyle='#ffcf7a';ctx.fillRect(x-17,y-3,34*u.hp/u.maxHp,3);}
    if(u.kind==='sam'&&u.lock>0){ctx.strokeStyle='#ff4633';ctx.beginPath();ctx.arc(x,y-10,8,-1.57,-1.57+6.28*u.lock);ctx.stroke();}
    if(u.kind==='sam'&&!sim.networkUp(state,u)){ctx.fillStyle='#9fb8b6';ctx.fillText('BLIND',x,y-6);}
  }
  const q=p.winching;if(q){const at=project(p.x,p.y,p.z),x=at[0]+(small?44:74),y=at[1]-34;ctx.strokeStyle='#0008';ctx.lineWidth=6;ctx.beginPath();ctx.arc(x,y+34,14,0,7);ctx.stroke();ctx.strokeStyle='#7ff0c8';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y+34,14,-1.57,-1.57+6.28*p.winch);ctx.stroke();}
  // Off-screen arrow to the objective, and a warning for incoming missiles.
  const goal=target(),size=small?78:Math.min(168,h*.25),edge=(o,col,text)=>{
    // Use the ground direction: a target behind the camera would project mirrored.
    const dx=o.x-focus.x,dz=o.z-focus.z,c=Math.cos(.5),n=Math.sin(.5);
    const {x:X,y:Y,angle:a}=edgePoint(dx*c-dz*n,(dx*n+dz*c)*.82,w,h,top,size+(small?6:16));lastArrow={X,Y,w,h,top,size};ctx.save();ctx.translate(X,Y);ctx.fillStyle=col;ctx.strokeStyle='#08161b';ctx.lineWidth=3;if(text){ctx.strokeText(text,0,24);ctx.fillText(text,0,24);}ctx.rotate(a);ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(-7,-9);ctx.lineTo(-3,0);ctx.lineTo(-7,9);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();};
  if(goal){const gy=(goal.y||0)+2,[x,y]=project(goal.x,gy,goal.z),col=goal===state.home?'#f4f7ee':markOf(goal)||'#ff8a5c',d=Math.round(sim.gap(p,goal)*5);if(!ahead3(goal)||x<20||x>w-20||y<top+44||y>h-20)edge(goal,col,d+' m');else if(goal.kind!=='pilot'&&goal.kind!=='recorder'){ctx.fillStyle=col;ctx.beginPath();const b=Math.sin(time*5)*3-(goal===state.home?0:22);ctx.moveTo(x,y+b);ctx.lineTo(x-7,y-11+b);ctx.lineTo(x+7,y-11+b);ctx.fill();}}
  const inbound=state.shots.filter(r=>r.kind==='sam');for(const r of inbound){const [x,y]=project(r.x,r.y,r.z);if(!ahead3(r)||x<0||x>w||y<top||y>h)edge(r,'#ff4633');else{ctx.strokeStyle='#ff4633';ctx.lineWidth=2;ctx.strokeRect(x-10,y-10,20,20);}}
  if(inbound.length&&Math.sin(time*16)>0){ctx.font=`700 ${small?11:15}px Outfit,sans-serif`;ctx.fillStyle='#ff5a42';ctx.fillText('MISSILE · BREAK ACROSS IT',w/2,top+(small?26:40));}
  if(state.boss?.hp>0){const bw=Math.min(340,w*.5),x=w/2-bw/2,y=top+(small?8:14);ctx.fillStyle='#0b1a20d8';ctx.fillRect(x-2,y-2,bw+4,9);ctx.fillStyle='#ff6a48';ctx.fillRect(x,y,bw*state.boss.hp/state.boss.maxHp,5);}
  const mx=w-size-(small?6:16),my=h-size-(small?6:16);drawMap(mx,my,size,false,150);ctx.strokeStyle='#a5cfc999';ctx.lineWidth=1;ctx.strokeRect(mx+.5,my+.5,size,size);
}
const bar=(id,v,max,low)=>{$(id+'-bar').style.width=clamp(v/max*100,0,100)+'%';$(id+'-bar').style.backgroundColor=v<max*low?'#ff6649':'';};
function updateHud(){
  const p=state.player,F=sim.FULL;
  $('score').textContent=String(state.score).padStart(6,'0');$('best').textContent=state.chain>1?'×'+state.chain+' CHAIN':'BEST '+String(Math.max(best,state.score)).padStart(6,'0');
  $('health').textContent=Math.ceil(p.hull);bar('health',p.hull,F.hull,.3);$('fuel').textContent=Math.ceil(p.fuel)+'%';bar('fuel',p.fuel,F.fuel,.22);
  $('rounds').textContent=p.rounds;bar('rounds',p.rounds,F.rounds,.15);$('rockets').textContent=p.rockets;bar('rockets',p.rockets,F.rockets,.15);$('missiles').textContent=p.missiles;bar('missiles',p.missiles,F.missiles,.2);
  $('aboard').textContent=p.aboard.length+'/'+F.seats;$('lives').textContent=state.lives;
  const m=sim.current(state);$('objective').textContent=state.stage==='home'?'RETURN TO BASE AND LAND':state.stage==='boss'?'DESTROY '+state.op.boss.toUpperCase():m?m.title.toUpperCase()+' · '+m.done+'/'+m.need:'';
  const text=notes[0]?.text||'';if($('stage-status').textContent!==text)$('stage-status').textContent=text;
}

// ---- flow ---------------------------------------------------------------
function engine(){
  const on=soundOn&&phase==='playing'&&!mapOpen&&!document.hidden&&!state.player.burnt;
  if(on)try{audio??=new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{});rotor??=createRotor(audio);}catch(e){console.warn('Audio unavailable',e);}
  const p=state.player,f=sim.forward(p.heading);rotor?.({vLane:p.vx,vProgress:p.vz,bank:p.bank,lift:clamp(p.vy*.15,-1,1),f},on);
}
document.addEventListener('visibilitychange',engine);
const held=new Set(),mouse={fire:false};
const clearInput=()=>{held.clear();mouse.fire=false;};
function saveBest(){if(state.score<=best)return;best=state.score;try{localStorage.setItem('airwolf-best',String(best));}catch{}}
function showOverlay(title,copy,button,kicker,pick){clearInput();$('overlay-title').textContent=title;$('overlay-copy').textContent=copy;$('start').firstChild.textContent=button+' ';$('overlay-kicker').textContent=kicker;$('routes').hidden=!pick;overlay.hidden=false;stage.classList.add('menu-open');engine();}
function brief(level,score=0){load(level,score);showOverlay(state.op.name,state.op.brief,'Launch operation','OPERATION 0'+level+' / BRIEFING',true);}
function start(){
  if(phase==='paused')return togglePause();
  if(phase==='won'){const next=state.level%3+1;brief(next,next===1?0:state.score);return;}
  if(phase==='lost')load(state.level,state.entry);
  phase='playing';overlay.hidden=true;stage.classList.remove('menu-open');$('pause').disabled=false;$('pause').textContent='Pause';
  notes=[{text:'TAB OPENS THE MAP · '+state.missions[0].title.toUpperCase(),time:5}];engine();canvas.focus({preventScroll:true});
}
function togglePause(){
  if(phase==='playing'){phase='paused';$('pause').textContent='Resume';const m=sim.current(state);showOverlay('Flight paused.',m?m.title+': '+m.hint:'Finish the operation and land at base.','Resume flight','OPERATION ON HOLD',false);}
  else if(phase==='paused'){phase='playing';overlay.hidden=true;stage.classList.remove('menu-open');$('pause').textContent='Pause';engine();canvas.focus({preventScroll:true});}
}
function finish(){
  phase=state.phase;$('pause').disabled=true;saveBest();mapOpen=false;stage.classList.remove('map-open');
  const won=phase==='won',recap=state.kills+' targets destroyed · '+state.delivered+' people brought home · '+state.score+' points';
  showOverlay(won?(state.level<3?'Operation complete.':'Campaign complete.'):'All aircraft lost.',recap,won?(state.level<3?'Next: '+ops[state.level].name:'Fly again'):'Retry '+state.op.name,won?'MISSION CLEAR':'MISSION FAILED',!won);updateHud();
}
const toggleMap=()=>{if(phase!=='playing')return;mapOpen=!mapOpen;stage.classList.toggle('map-open',mapOpen);clearInput();engine();};
const on=(...c)=>c.some(k=>held.has(k))?1:0;
function input(){
  const i={turn:on('KeyA','ArrowLeft')-on('KeyD','ArrowRight'),ahead:on('KeyW','ArrowUp')-on('KeyS','ArrowDown'),across:on('KeyE')-on('KeyQ'),boost:!!on('ShiftLeft','ShiftRight'),cannon:mouse.fire||!!on('Space'),rocket:!!on('KeyJ')};
  const pad=navigator.getGamepads?.()[0];
  if(pad){const dz=v=>Math.abs(v)>.18?v:0,b=n=>pad.buttons[n]?.pressed;i.turn=clamp(i.turn-dz(pad.axes[0]),-1,1);if(dz(pad.axes[1]))i.ahead=-Math.sign(pad.axes[1]);if(dz(pad.axes[2]||0))i.across=clamp(pad.axes[2],-1,1);i.cannon||=b(7)||b(0);i.rocket||=b(6)||b(2);i.boost||=b(5);if(b(1)&&!input.b)sim.fire(state,'missile');input.b=b(1);}
  return i;
}
function frame(now){
  let elapsed=clamp((now-previous)/1000,0,.1);previous=now;const dt=elapsed;
  if(phase==='playing'&&!mapOpen){
    time+=dt;const keys=input();
    while(elapsed>0&&state.phase==='playing'){const d=Math.min(1/60,elapsed);sim.step(state,keys,d);elapsed-=d;}
    // Keep fast-dying models on screen for the frame their wreck is made.
    events();syncUnits(dt);stepWrecks(dt);syncShots(dt);syncShip(dt);fx.step(dt,camera.position);
    shake*=Math.exp(-dt*5);hurt*=Math.exp(-dt*3);if(state.player.hull<40&&!state.player.crash)hurt=Math.max(hurt,.25+.15*Math.sin(time*6));
    notes.forEach(n=>n.time-=dt);notes=notes.filter(n=>n.time>0);
    if(state.units.some(u=>u.lock>.05)&&(lockBeep-=dt)<=0){lockBeep=.28;play('lock');}
    aimCamera(dt);engine();
    if(state.phase!=='playing')finish();
  }else if(phase==='ready'){state.events.length=0;time+=dt;syncUnits(dt);syncShip(dt);fx.step(dt,camera.position);aimCamera(dt);}
  post.look.hurt.value=hurt*.5;
  post.render(scene,camera,time);
  if(phase==='playing'){updateHud();drawSight();}
  requestAnimationFrame(frame);
}
function resize(){
  const w=canvas.clientWidth||1200,h=canvas.clientHeight||760;
  // Cap the pixel count so very large screens stay smooth.
  const ratio=Math.min(devicePixelRatio||1,1.6,Math.sqrt(4.2e6/(w*h)));
  renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);post.resize(Math.round(w*ratio),Math.round(h*ratio));camera.aspect=w/h;camera.updateProjectionMatrix();
  for(const [k,v] of [['left',canvas.offsetLeft],['top',canvas.offsetTop],['width',canvas.offsetWidth],['height',canvas.offsetHeight]])hud.style[k]=v+'px';
}
brief(1);resize();requestAnimationFrame(frame);

for(const b of $('routes').children)b.addEventListener('click',()=>brief(+b.value));
$('start').addEventListener('click',start);$('pause').addEventListener('click',togglePause);
$('sound').addEventListener('click',()=>{soundOn=!soundOn;engine();$('sound').textContent=soundOn?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(soundOn));});
canvas.addEventListener('pointerdown',e=>{e.preventDefault();if(phase!=='playing')return;if(mapOpen)return toggleMap();if(e.button===2)sim.fire(state,'missile');if(e.button===0)mouse.fire=true;canvas.setPointerCapture(e.pointerId);});
for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,()=>{mouse.fire=false;});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const used=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyJ','KeyK','KeyQ','KeyE','ShiftLeft','ShiftRight']);
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(phase==='playing'){
    if(e.code==='Tab'){e.preventDefault();if(!e.repeat)toggleMap();return;}
    if(used.has(e.code)){e.preventDefault();if(!e.repeat&&!mapOpen){held.add(e.code);if(e.code==='KeyK')sim.fire(state,'missile');}}
  }
  if(e.repeat)return;
  if(e.code==='KeyP')togglePause();
  if(e.code==='KeyM')$('sound').click();
  if(e.code==='Enter'&&!overlay.hidden&&!e.target.closest?.('button')){e.preventDefault();start();}
});
document.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener('blur',clearInput);
for(const b of document.querySelectorAll('[data-control]')){
  const code=b.dataset.control;
  b.addEventListener('pointerdown',e=>{e.preventDefault();if(phase!=='playing')return;if(code==='Tab')return toggleMap();b.setPointerCapture(e.pointerId);if(code==='KeyK')return void sim.fire(state,'missile');held.add(code);});
  for(const t of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,()=>held.delete(code));
}
const watch=new ResizeObserver(resize);watch.observe(canvas);watch.observe(stage);
new MutationObserver(resize).observe(stage,{attributes:true,attributeFilter:['class']});
// Console and test helper.
window.airwolf={get state(){return state;},sim,brief,start,get map(){return mapOpen;},get arrow(){return lastArrow;},look:()=>{snapCamera();},info:()=>({...renderer.info.render,...renderer.info.memory})};
