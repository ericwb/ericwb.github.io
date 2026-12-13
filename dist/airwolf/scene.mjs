import { GLTFLoader } from './vendor/GLTFLoader.js';
import * as THREE from './vendor/three.module.js';

const S = Math.SQRT1_2;
export const toWorld = (lane, progress, height = 0) => new THREE.Vector3((lane - progress) * S, height, (-lane - progress) * S);
export const fromWorld = point => ({lane:(point.x-point.z)*S,progress:-(point.x+point.z)*S});
export const groundHeight = (lane, progress) =>
  .24*Math.sin(progress*.29+lane*.48)+.16*Math.sin(progress*.61-lane*.31)+Math.max(0,Math.abs(lane)-15)*.13;
const mat = (color, roughness=.8, metalness=.05, extra={}) => new THREE.MeshStandardMaterial({color,roughness,metalness,...extra});
const dark = mat(0x263843,.48,.35), steel=mat(0xa9bbb7,.42,.5), pale=mat(0xd9e4df,.48,.28);
const glass = mat(0x4b8e9d,.17,.35,{transparent:true,opacity:.93});
const tintedGlass = mat(0x244b5a,.13,.28,{transparent:true,opacity:.88});
const warning = mat(0xe48954,.35,.15,{emissive:0x6c2b11,emissiveIntensity:.5});
const box = (w,h,d,m) => new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
const sphere = (r,m,segments=12) => new THREE.Mesh(new THREE.SphereGeometry(r,segments,8),m);
const cylinder = (top,bottom,height,m,segments=10) => new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,height,segments),m);
const put = (group,mesh,x,y,z,cast=true) => {mesh.position.set(x,y,z);mesh.castShadow=cast;mesh.receiveShadow=true;group.add(mesh);return mesh;};
const paint = (group,lane,progress,height=0) => {group.position.copy(toWorld(lane,progress,groundHeight(lane,progress)+height));return group;};
const seeded = seed => () => {seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};

function strip(scene, center, width, material, offset=.055) {
  material.side=THREE.DoubleSide;
  const points=[];
  for(let progress=-30;progress<=185;progress+=1){
    const lane=center(progress);
    for(const side of [-1,1]) {
      const sideLane=lane+side*width/2;
      const p=toWorld(sideLane,progress,groundHeight(sideLane,progress)+offset);
      points.push(p.x,p.y,p.z);
    }
  }
  const index=[];for(let n=0;n<points.length/3-2;n+=2)index.push(n,n+2,n+1,n+1,n+2,n+3);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));geometry.setIndex(index);geometry.computeVertexNormals();
  if(width>1)material.map=surfaceDetail(geometry,width===5.5?"water":"soil");
  const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;scene.add(mesh);return mesh;
}

// World-space UVs keep shore, road and grass detail stable as the camera flies.
function surfaceDetail(geometry, kind){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d'), random=seeded(418);
  ctx.fillStyle='#edebdf';
  ctx.fillRect(0,0,256,256);
  for(let i=0;i<7200;i++){
    const x=random()*256, y=random()*256;
    ctx.fillStyle=random()<.5?'rgba(48,52,42,.22)':'rgba(255,255,255,.62)';
    ctx.fillRect(x,y,kind==='water'?3+random()*12:1+random()*3, .6+random()*1.3);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.colorSpace=THREE.SRGBColorSpace;
  const points=geometry.attributes.position, uv=[];
  for(let i=0;i<points.count;i++)uv.push(points.getX(i)/6,points.getZ(i)/6);
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return texture;
}

// Each tier has irregular hanging branch tips and a shaded interior.
function firCrown(){
  const random=seeded(82), vertices=[], colors=[], indices=[];
  for(let tier=0;tier<7;tier++){
    const radius=.92*(1-tier/8), base=tier*.24-.85;
    for(let branch=0;branch<13;branch++){
      const angle=(branch+tier*.47)*Math.PI*2/13;
      const length=radius*(.76+.24*random()), start=vertices.length/3;
      for(const [spread,rise,reach,tone] of [[0,.66,.12,.68],[-.31,.05,.74,.87],[0,-.18,1,1.1],[.31,.06,.74,.93]]){
        vertices.push(Math.cos(angle+spread)*length*reach,base+rise,Math.sin(angle+spread)*length*reach);
        colors.push(.68*tone,.86*tone,.63*tone);
      }
      indices.push(start,start+2,start+1,start,start+3,start+2);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

const river=p=>8+2.2*Math.sin(p/19)+.7*Math.sin(p/5);
function terrain(scene){
  const pos=[],color=[],index=[];const c=new THREE.Color();
  for(let p=-60;p<=220;p+=1){for(let l=-60;l<=60;l+=1){const v=toWorld(l,p,groundHeight(l,p));pos.push(v.x,v.y,v.z);
    const n=Math.sin(l*.31+p*.13)*.025+Math.sin(p*.16-l*.23)*.021;
    const edge=Math.min(1,Math.max(0,Math.abs(l)-14)/16);
    c.setHSL(.355-.045*edge,.29+.08*edge,Math.max(.16,.255+n-.07*edge));color.push(c.r,c.g,c.b);
  }}
  const cols=121,rows=281;for(let row=0;row<rows-1;row++)for(let col=0;col<cols-1;col++){const a=row*cols+col,b=a+cols;index.push(a,b,a+1,a+1,b,b+1);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));geometry.setIndex(index);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:surfaceDetail(geometry,"grass"),vertexColors:true,roughness:1,side:THREE.DoubleSide}));mesh.receiveShadow=true;scene.add(mesh);

  strip(scene,river,7.2,mat(0x726d51,.97),.58);
  strip(scene,river,5.5,mat(0x216879,.2,.2,{emissive:0x0c4255,emissiveIntensity:.16}),.72);
  const road=p=>-10+2*Math.sin(p/32);
  strip(scene,road,3.8,mat(0x675b45,.96),.4);
  strip(scene,p=>road(p)-1.78,.12,mat(0xb7a977,.96),.45);
  strip(scene,p=>road(p)+1.78,.12,mat(0xb7a977,.96),.45);
  const rnd=seeded(8572),trunkGeo=new THREE.CylinderGeometry(.13,.21,1,7),crownGeo=firCrown();
  const trunks=new THREE.InstancedMesh(trunkGeo,mat(0x655344),165),crowns=new THREE.InstancedMesh(crownGeo,mat(0x53866e,.95,0,{vertexColors:true,side:THREE.DoubleSide}),165),crowns2=new THREE.InstancedMesh(crownGeo,mat(0x61896b,.95,0,{vertexColors:true,side:THREE.DoubleSide}),165);
  const dummy=new THREE.Object3D();let count=0;
  for(let i=0;i<165;i++){const p=-25+rnd()*210,l=-24+rnd()*48;if(Math.abs(l-river(p))<5||Math.abs(l-road(p))<3||[30,50,76,96,122,151].some(q=>Math.abs(p-q)<4&&Math.abs(l)<8))continue;
    const base=toWorld(l,p,groundHeight(l,p)),size=.7+rnd()*1.25;
    dummy.position.copy(base).add(new THREE.Vector3(0,size*.5,0));dummy.scale.set(size,size,size);dummy.updateMatrix();trunks.setMatrixAt(count,dummy.matrix);
    dummy.position.y=base.y+size*1.65;dummy.rotation.y=rnd()*6.28;dummy.updateMatrix();crowns.setMatrixAt(count,dummy.matrix);
    dummy.position.y=base.y+size*2.3;dummy.scale.set(size*.72,size*.72,size*.72);dummy.updateMatrix();crowns2.setMatrixAt(count,dummy.matrix);count++;
  }
  for(const mesh of [trunks,crowns,crowns2]){mesh.count=count;mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);}
  const rockGeo=new THREE.IcosahedronGeometry(1,1),rockMat=mat(0x77807a,.96);
  for(let i=0;i<85;i++){const p=-22+rnd()*205,l=-23+rnd()*46;if(Math.abs(l-river(p))<4||Math.abs(l-road(p))<2.8)continue;const rock=new THREE.Mesh(rockGeo,rockMat);rock.position.copy(toWorld(l,p,groundHeight(l,p)+.16));rock.scale.set(.3+rnd()*.6,.18+rnd()*.4,.4+rnd()*.7);rock.rotation.y=rnd()*6.28;rock.castShadow=true;rock.receiveShadow=true;scene.add(rock);}
}

const aircraft = await new GLTFLoader().loadAsync(new URL('./airwolf.glb?v=blender-flight', import.meta.url).href);

// A sky gradient and two soft cloud banks reflect in the cabin and glazing.
const skyCanvas=document.createElement('canvas');
skyCanvas.width=256;skyCanvas.height=128;
const sky=skyCanvas.getContext('2d');
const gradient=sky.createLinearGradient(0,0,0,128);
for(const [height,color] of [[0,'#809bb6'],[.43,'#d4e2e9'],[.50,'#ebefed'],[.54,'#728166'],[1,'#353d35']]){
  gradient.addColorStop(height,color);
}
sky.fillStyle=gradient;sky.fillRect(0,0,256,128);
for(const x of [57,193]){
  const cloud=sky.createRadialGradient(x,42,1,x,42,18);
  cloud.addColorStop(0,'#ffffff');cloud.addColorStop(1,'#ffffff00');
  sky.fillStyle=cloud;sky.fillRect(x-18,24,36,36);
}
const reflection=new THREE.CanvasTexture(skyCanvas);
reflection.mapping=THREE.EquirectangularReflectionMapping;
reflection.colorSpace=THREE.SRGBColorSpace;
aircraft.scene.traverse(part=>{
  if(part.isMesh)part.material.envMap=reflection;
});

export function createAirwolf(){
  const group = aircraft.scene.clone(true);
  group.traverse(part => {
    if(part.isMesh) part.castShadow = part.receiveShadow = true;
  });
  return {
    group,
    rotor: group.getObjectByName('MainRotor'),
    tailRotor: group.getObjectByName('TailRotor'),
    shadow: new THREE.Object3D()
  };
}

export function createTruck(){
  const group=new THREE.Group();
  put(group,box(1.45,.65,2.8,dark),0,.65,0);
  put(group,box(1.4,.81,.93,steel),0,1.28,-.89);
  put(group,box(1.18,.38,.04,glass),0,1.4,-1.37);
  put(group,box(1.42,.96,1.7,mat(0x707952)),0,1.22,.53);
  for(const side of [-1,1])for(const axle of [-.91,.88]){
    const wheel=put(group,cylinder(.38,.38,.25,dark),side*.73,.4,axle);
    wheel.rotation.z=Math.PI/2;
  }
  return group;
}

export function createHelicopter(color=0x5d737b,enemy=false){
  const group=new THREE.Group(),body=mat(color,.43,.45),stripe=enemy?warning:mat(0xe3e9e0,.55,.23);
  const hull=put(group,sphere(1,body,20),0,0,0);hull.scale.set(.82,.68,2.35);
  const nose=put(group,sphere(1,glass,20),0,.13,-1.45);nose.scale.set(.73,.53,1.03);
  put(group,box(1.4,.055,.12,stripe),0,.62,-.25);
  for(const side of [-1,1]){
    put(group,box(.035,.42,.85,tintedGlass),side*.78,.13,-.35);
    put(group,box(.055,.065,2.65,stripe),side*.79,-.18,.1);
    put(group,box(.045,.25,.46,dark),side*.81,-.15,.54);
    put(group,box(.12,.1,.4,steel),side*.47,.57,.71);
  }
  const boom=put(group,cylinder(.16,.33,3.3,body,10),0,.23,3.12);boom.rotation.x=Math.PI/2;
  const fin=put(group,box(.12,1.05,1.06,body),0,.64,4.7);fin.rotation.x=.22;
  put(group,box(.135,.13,.94,stripe),0,1.05,4.7);
  put(group,box(1.65,.12,.22,dark),0,-.6,4.8);
  for(const side of [-1,1]){
    put(group,box(.12,.11,3.25,dark),side*.9,-.74,.16);
    put(group,box(.08,.68,.08,steel),side*.83,-.43,-.75);
    put(group,box(.08,.68,.08,steel),side*.83,-.43,.86);
    const engine=put(group,cylinder(.34,.37,1.35,body),side*.5,.5,.42);engine.rotation.x=Math.PI/2;
  }
  const mast=put(group,cylinder(.09,.13,.64,steel),0,.94,.1);
  const rotor=new THREE.Group();rotor.position.set(0,1.3,.1);group.add(rotor);
  const rotorBlur=new THREE.Mesh(new THREE.CircleGeometry(3.52,48),new THREE.MeshBasicMaterial({color:0x9db0ae,transparent:true,opacity:.085,depthWrite:false,side:THREE.DoubleSide}));rotorBlur.rotation.x=-Math.PI/2;rotorBlur.position.y=-.025;rotor.add(rotorBlur);
  put(rotor,box(7.4,.055,.22,dark),0,0,0,false);
  put(rotor,box(.22,.055,7.4,dark),0,0,0,false);
  put(rotor,cylinder(.22,.22,.15,steel),0,.1,0,false);
  const tailRotor=new THREE.Group();tailRotor.position.set(.15,.72,4.75);group.add(tailRotor);
  put(tailRotor,box(.04,1.35,.11,dark),0,0,0,false);
  put(tailRotor,box(.04,.11,1.35,dark),0,0,0,false);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(1.9,24),new THREE.MeshBasicMaterial({color:0x061719,transparent:true,opacity:.3,depthWrite:false}));shadow.rotation.x=-Math.PI/2;
  return {group,rotor,tailRotor,shadow};
}

function createRadar(scene,lane,progress){
  const group=new THREE.Group();paint(group,lane,progress);scene.add(group);
  put(group,box(3,.45,3,mat(0x6c7773,.84)),0,.23,0);
  put(group,cylinder(.85,1.07,2.6,mat(0x899894,.78,.2)),0,1.7,0);
  put(group,box(1.85,.22,1.85,dark),0,3,0);
  put(group,cylinder(.12,.14,.75,steel),0,3.48,0);
  const dishPivot=new THREE.Group();dishPivot.position.y=3.9;group.add(dishPivot);
  const light=put(group,sphere(.17,mat(0xff554a,.25,0,{emissive:0xff3333,emissiveIntensity:2}),8),0,3.4,0,false);
  return {group,dishPivot,light};
}
export function createTurret(scene,lane,progress){
  const group=new THREE.Group();paint(group,lane,progress);scene.add(group);
  put(group,cylinder(1.25,1.5,.65,mat(0x6c7469)),0,.36,0);
  const head=new THREE.Group();head.position.y=.85;group.add(head);
  put(head,box(1.55,.7,1.25,dark),0,0,0);
  const barrel=put(head,cylinder(.16,.2,2.15,steel),0,.12,-1.25);barrel.rotation.x=Math.PI/2;
  put(head,cylinder(.24,.24,.13,dark),0,.12,-2.28);
  return {group,head};
}
export function createPilot(scene,lane,progress){
  const group=new THREE.Group();paint(group,lane,progress);scene.add(group);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.5,.07,8,36),new THREE.MeshBasicMaterial({color:0x6af0d1,transparent:true,opacity:.83}));ring.rotation.x=-Math.PI/2;ring.position.y=.08;group.add(ring);
  put(group,cylinder(.23,.29,.85,warning),0,.64,0);
  put(group,sphere(.24,mat(0xf0c8a2),10),0,1.25,0);
  for(const side of [-1,1]){put(group,box(.14,.63,.15,dark),side*.15,.05,0);put(group,box(.12,.54,.12,mat(0xe9b38d)),side*.36,.7,0);}
  const beacon=new THREE.PointLight(0x6af0d1,2.3,5);beacon.position.y=1.1;group.add(beacon);
  return {group,ring,beacon};
}
export function createPad(scene,lane,progress){
  const group=new THREE.Group();paint(group,lane,progress);scene.add(group);
  put(group,box(6,.28,6,mat(0x466d73,.7,.12)),0,.03,0);
  const textureCanvas=document.createElement('canvas');textureCanvas.width=256;textureCanvas.height=256;const c=textureCanvas.getContext('2d');c.fillStyle='#456f77';c.fillRect(0,0,256,256);c.strokeStyle='#b4efe4';c.lineWidth=15;c.strokeRect(24,24,208,208);c.fillStyle='#e1faf1';c.font='bold 170px Arial';c.textAlign='center';c.fillText('H',128,186);
  const tex=new THREE.CanvasTexture(textureCanvas);tex.colorSpace=THREE.SRGBColorSpace;
  const mark=new THREE.Mesh(new THREE.PlaneGeometry(5.9,5.9),new THREE.MeshBasicMaterial({map:tex,transparent:true}));mark.rotation.x=-Math.PI/2;mark.position.y=.19;group.add(mark);
  for(const x of [-2.7,2.7])for(const z of [-2.7,2.7]){const bulb=put(group,sphere(.14,mat(0x94f6e5,.2,0,{emissive:0x56dcc7,emissiveIntensity:1.5}),8),x,.36,z,false);}
  return {group};
}
export function createBuilding(scene,lane,progress){const group=new THREE.Group();paint(group,lane,progress);scene.add(group);put(group,box(4,2.2,5,mat(0x72817d)),0,1.1,0);const roof=put(group,box(4.45,.3,5.4,mat(0x384a4c,.6,.25)),0,2.36,0);roof.rotation.z=.06;for(const side of [-1,1]){put(group,box(.9,1.25,.08,glass),side*1.2,1.35,-2.56);}return {group};}
export function createExplosion(scene,point,color=0xf8a667){const group=new THREE.Group();group.position.copy(point);scene.add(group);const particles=[];for(let i=0;i<15;i++){const mesh=sphere(.12+Math.random()*.23,new THREE.MeshBasicMaterial({color,transparent:true,opacity:1}),6);group.add(mesh);const v=new THREE.Vector3((Math.random()-.5)*6,Math.random()*5,(Math.random()-.5)*6);particles.push({mesh,v});}return {group,particles,life:.65};}
export function createTracer(scene,a,b,color=0xffe2a3){const geometry=new THREE.BufferGeometry().setFromPoints([a,b]);const material=new THREE.LineBasicMaterial({color,transparent:true,opacity:1});const mesh=new THREE.Line(geometry,material);scene.add(mesh);return {mesh,life:.13};}

// Keep the wash in world space so low passes leave a wake along the river.
function rotorWash(scene){
  const count=128;
  const geometry=new THREE.PlaneGeometry(.085,.38);
  const material=new THREE.MeshBasicMaterial({transparent:true,opacity:.52,
    depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.InstancedMesh(geometry,material,count);
  mesh.frustumCulled=false;
  scene.add(mesh);
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  const particles=Array.from({length:count},()=>({life:0}));
  let cursor=0,budget=0;
  return (p,dt)=>{
    if(!p){
      for(const part of particles)part.life=0;
      mesh.count=budget=0;
      return;
    }
    const wet=Math.abs(p.lane-river(p.progress))<2.75;
    const road=Math.abs(p.lane+10-2*Math.sin(p.progress/32))<2;
    const strength=THREE.MathUtils.clamp((4.2-p.altitude)/2,0,1);
    budget+=dt*strength*(wet?230:road?115:54);
    while(budget>=1){
      budget--;
      const a=Math.random()*Math.PI*2;
      const r=1+Math.random()*1.6;
      const dx=Math.sin(a),dz=Math.cos(a);
      const speed=4+Math.random()*6;
      Object.assign(particles[cursor],{
        x:p.lane+r*dx,z:p.progress+r*dz,vx:speed*dx,vz:speed*dz,
        y:groundHeight(p.lane,p.progress)+(wet ? .78 : road ? .48 : .1),
        life:.34+Math.random()*.2,angle:Math.PI/4-a,
        tint:wet?0xc9fcff:road?0xe8c191:0xb4b274
      });
      cursor=(cursor+1)%count;
    }
    let visible=0;
    for(const part of particles){
      if(part.life<=0)continue;
      part.life-=dt;
      part.x+=part.vx*dt;
      part.z+=part.vz*dt;
      part.y+=part.life*dt*4;
      dummy.position.copy(toWorld(part.x,part.z,part.y));
      dummy.rotation.set(-Math.PI*.36,part.angle,0,'YXZ');
      dummy.scale.setScalar(Math.max(0,part.life*2.2));
      dummy.updateMatrix();
      mesh.setMatrixAt(visible,dummy.matrix);
      mesh.setColorAt(visible++,color.setHex(part.tint));
    }
    mesh.count=visible;
    if(visible)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  };
}

export function createScene(canvas){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.8));renderer.setSize(canvas.clientWidth||1200,canvas.clientHeight||760,false);
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x819d95);scene.fog=new THREE.FogExp2(0x819d95,.006);
  const camera=new THREE.OrthographicCamera(-21,21,13.3,-13.3,.1,180);
  const sun=new THREE.DirectionalLight(0xffe4b0,2);sun.position.set(-25,40,24);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-40;sun.shadow.camera.right=40;sun.shadow.camera.top=40;sun.shadow.camera.bottom=-40;sun.shadow.camera.near=1;sun.shadow.camera.far=110;sun.shadow.bias=-.0002;scene.add(sun,sun.target);
  scene.add(new THREE.HemisphereLight(0xe7f5e7,0x405247,1.1));
  terrain(scene);
  function follow(lane,progress){const target=toWorld(lane,progress+6,0);camera.position.copy(target).add(new THREE.Vector3(28,21,28));camera.lookAt(target);sun.position.copy(target).add(new THREE.Vector3(-25,40,24));sun.target.position.copy(target);sun.target.updateMatrixWorld();}
  function resize(){const w=canvas.clientWidth||1200,h=canvas.clientHeight||760;renderer.setSize(w,h,false);const ratio=w/h,visible=27;camera.left=-visible*ratio/2;camera.right=visible*ratio/2;camera.top=visible/2;camera.bottom=-visible/2;camera.updateProjectionMatrix();}
  resize();return {THREE,renderer,scene,camera,follow,resize,downwash:rotorWash(scene)};
}

export function createStation(scene,lane,progress) {
  const station=createRadar(scene,lane,progress);
  const {group,dishPivot}=station;
  const panel=mat(0x445966), trim=mat(0xd0dbc9);
  const base=put(group,box(4.6,.45,4.6,panel),0,.1,0);
  base.rotation.y=Math.PI/4;
  for (const x of [-1,1]) {
    put(group,box(.96,1.32,2,panel),x*1.36,.87,.05);
    for (let n=0;n<4;n++) put(group,box(.68,.065,.1,steel),x*1.36,.67+n*.18,1.07);
    put(group,box(.98,.13,2.05,warning),x*1.36,1.42,.05);
  }
  // A rotating parabolic dish with a visible feed and rim.
  const profile=[];
  for(let i=0;i<=12;i++) profile.push(new THREE.Vector2(i*.13,.0034*i*i));
  const dish=put(dishPivot,new THREE.Mesh(new THREE.LatheGeometry(profile,32),
    mat(0xcdd8d9,.49,.26,{side:THREE.DoubleSide})),0,.03,0);
  dish.rotation.x=.85;
  const rim=put(dish,new THREE.Mesh(new THREE.TorusGeometry(1.56,.055,6,32),warning),0,.49,0);
  rim.rotation.x=Math.PI/2;
  put(dish,cylinder(.04,.08,1.1,trim),0,.55,0);
  put(dish,sphere(.14,dark),0,1.14,0);
  return station;
}

export function createRelay(scene,lane,progress) {
  const group=paint(new THREE.Group(),lane,progress);
  scene.add(group);
  put(group,box(2.8,.4,2.8,dark),0,.2,0);
  for(const x of [-.71,.71]) {
    put(group,cylinder(.62,.62,2.05,steel,16),x,1.38,0);
    for(const y of [.63,2.16])put(group,cylinder(.65,.65,.22,warning,16),x,y,0);
    put(group,cylinder(.43,.58,.28,dark),x,2.53,0);
  }
  put(group,box(1.56,.15,.22,steel),0,2.68,0);
  put(group,sphere(.19,new THREE.MeshBasicMaterial({color:0x70efff})),0,2.93,0);
  return {group};
}

export function createPatrol(scene,lane,progress) {
  const group=createTruck();
  scene.add(group);
  paint(group,lane,progress);
  const head=new THREE.Group();
  head.position.set(0,1.92,.52);
  group.add(head);
  put(head,cylinder(.62,.73,.42,dark),0,0,0);
  for(const side of [-1,1]) {
    const barrel=put(head,cylinder(.095,.14,1.75,steel),side*.35,.16,-.7);
    barrel.rotation.x=Math.PI/2;
    put(group,box(.28,.22,.11,warning),side*.48,1.01,-1.39);
  }
  return {group,head};
}
