import { GLTFLoader } from './vendor/GLTFLoader.js';
import * as THREE from './vendor/three.module.js';

import { tile, angle, river, road, canyon } from './stages.mjs?v=immersive';
let zone=1;
const S = Math.SQRT1_2;
export const toWorld = (lane, progress, height = 0) => new THREE.Vector3((lane - progress) * S, height, (-lane - progress) * S);
export const fromWorld = point => ({lane:(point.x-point.z)*S,progress:-(point.x+point.z)*S});
export const groundHeight = (lane, progress) => zone===3?0:terrainHeight(lane,progress);
const terrainHeight = (lane, progress) =>
  .24*Math.sin(angle(progress)*8+lane*.48)+.16*Math.sin(angle(progress)*17-lane*.31)+Math.min(.55,Math.max(0,Math.abs(lane)-15)*.04);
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
  for(let progress=0;progress<=tile;progress+=1){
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

// Connect successive contour lines into sandstone shelves. The inner contour
// also supplies the collision boundary, including at the tile seam.
function cliffs(group){
  const rng=seeded(559), boulders=[];
  for(const side of [-1,1]){
    const pos=[],colors=[],index=[];
    const bands=[[0,.08,0xa5714b],[.85,.32,0x763e2f],[1.7,1.7,0xc1643c],
      [2.4,1.86,0xe49358],[2.9,2.5,0x873d2e],[4.5,2.63,0xc27744],
      [5.3,3.6,0xac4c2e],[5.7,3.66,0xf7ae6d],[6.8,4.8,0xb15c3d],
      [10,5,0xe59456],[13,5.8,0x8d4834],[17,6,0xb56946],[52,6,0x995233]];
    const cols=bands.length;
    for(let p=0;p<=tile;p+=.5){
      const edge=canyon(p)[side<0?'left':'right'];
      bands.forEach(([out,h,tint],i)=>{
        const a=angle(p);
        const notch=Math.sin(a*13+i*.51)+Math.sin(a*28+i*.77)*.38+.18*Math.sin(a*52);
        const rough=p===tile||p===0?0:rng()-.5;
        const x=edge+side*(out+Math.min(i*.13,.95)*notch+rough*.23);
        const v=toWorld(x,p,h+rough*.23+.24*Math.sin(a*7+i));
        pos.push(v.x,v.y,v.z);
        const c=new THREE.Color(tint).multiplyScalar(.86+rough*.22+.1*notch);
        colors.push(c.r,c.g,c.b);
        if(p===0||!i)return;
        const j=pos.length/3-1;
        const ids=[j-cols-1,j-cols,j,j-cols-1,j,j-1];
        index.push(...(side<0?ids.reverse():ids));
      });
      if(rng()<.26){
        const s=.3+rng()*1.1;
        boulders.push([edge+side*rng(),p,s]);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const wall=new THREE.Mesh(geo,mat(0xffffff,1,0,{vertexColors:true,side:THREE.DoubleSide,
      flatShading:true,map:surfaceDetail(geo,'soil')}));
    wall.castShadow=wall.receiveShadow=true;
    group.add(wall);
  }
  const rock=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),mat(0x9a573a),boulders.length);
  const dummy=new THREE.Object3D();
  boulders.forEach(([l,p,s],i)=>{
    dummy.position.copy(toWorld(l,p,.36));
    dummy.scale.set(s,.8*s,s*1.2);
    dummy.rotation.set(.2,rng()*6,.2);
    dummy.updateMatrix();
    rock.setMatrixAt(i,dummy.matrix);
  });
  rock.castShadow=rock.receiveShadow=true;
  group.add(rock);
}

function airfield(group){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=2048;
  const g=canvas.getContext('2d'),random=seeded(212);
  g.fillStyle='#354651';g.fillRect(0,0,1024,2048);
  for(let x=0;x<1024;x+=64)for(let y=0;y<2048;y+=64){
    g.fillStyle='rgba(177,200,221,'+random()*.13+')';
    g.fillRect(x,y,63,63);
  }
  g.fillStyle='#1c2731';g.fillRect(424,0,176,2048);
  g.fillStyle='#e8dcb9';
  for(const x of [431,590])g.fillRect(x,0,3,2048);
  for(let y=0;y<2048;y+=64)g.fillRect(510,y,4,28);
  for(let i=0;i<6;i++){
    g.fillRect(447+9*i,96,6,62);
    g.fillRect(526+9*i,96,6,62);
  }
  g.font='bold 64px monospace';g.fillText('09',474,235);
  for(let y=0;y<2048;y+=256){
    g.strokeStyle='#d2ac63';g.lineWidth=2;
    for(const x of [115,640])g.strokeRect(x,y+17,260,214);
    g.fillStyle='#70f5ff';
    for(let k=0;k<8;k++)for(const x of [420,600])g.fillRect(x,y+k*32,5,5);
  }
  for(let i=0;i<50000;i++){
    g.fillStyle=random()<.5?'#ffffff15':'#00000030';
    g.fillRect(random()*1024,random()*2048,2,2);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const deck=new THREE.Group();
  deck.rotation.y=Math.PI/4;
  group.add(deck);
  const plane=put(deck,new THREE.Mesh(new THREE.PlaneGeometry(88,tile),
    mat(0xffffff,.84,.1,{map:texture})),0,-.05,-tile/2,false);
  plane.rotation.x=-Math.PI/2;
  const roof=mat(0x647d8c),windows=new THREE.MeshBasicMaterial({color:0xffb367});
  for(const side of [-1,1])for(let p=10;p<tile;p+=22){
    const x=side*(26+random()*4);
    put(deck,box(11,2.1,15,dark),x,1,-p);
    put(deck,box(11.4,.24,15.3,roof),x,2.13,-p);
    for(let j=-1;j<=1;j++)put(deck,box(.4,.2,2,windows),x-side*5.35,2.3,-p+j*4,false);
    put(deck,box(4.5,.62,2.4,steel),x,2.5,-p+4);
    put(deck,cylinder(1.35,1.48,1.1,steel,18),x,2.68,-p-3);
  }
}

function terrain(scene,level){
  const group=new THREE.Group();
  if(level===3)airfield(group);
  else{
    const pos=[],color=[],index=[],c=new THREE.Color();
    for(let p=0;p<=tile;p++)for(let l=-44;l<=44;l++){
      const v=toWorld(l,p,groundHeight(l,p));
      pos.push(v.x,v.y,v.z);
      const n=Math.sin(l*.31+angle(p)*4)*.027+Math.sin(angle(p)*17-l*.26)*.014;
      const edge=Math.min(1,Math.max(0,Math.abs(l)-12)/20);
      c.setHSL(.29+.07*edge,.27+.14*edge,.26+n-.09*edge);
      if(level===2)c.setHSL(.071+n*.17,.51,.49+n-.08*edge);
      color.push(c.r,c.g,c.b);
    }
    for(let row=0;row<tile;row++)for(let col=0;col<88;col++){
      const a=row*89+col,b=a+89;index.push(a,b,a+1,a+1,b,b+1);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const field=new THREE.Mesh(geometry,mat(0xffffff,1,0,{map:surfaceDetail(geometry,'grass'),vertexColors:true,side:THREE.DoubleSide}));
    field.receiveShadow=true;
    group.add(field);
  }
  if(level===2){
    cliffs(group);
    strip(group,p=>road(p,2),3.5,mat(0xb5784a),.32);
    for(const side of [-1,1])strip(group,p=>road(p,2)+side*.81,.18,mat(0x98603d),.36);
  }
  if(level===1){
    strip(group,river,7.2,mat(0x97835e,.97),.58);
    strip(group,river,5.5,mat(0x256a7a,.2,.2,{emissive:0x0c4255,emissiveIntensity:.16}),.82);
    strip(group,road,4.1,mat(0x464747,.96),.4);
    for(const side of [-1,1])strip(group,p=>road(p)+side*1.9,.09,mat(0xd7c78c),.46);
    const random=seeded(825);
    const trees=[],stones=[],marks=[];
    const dummy=new THREE.Object3D();
    function matrix(l,p,h,x,y,z,yaw=0){
      dummy.position.copy(toWorld(l,p,h));
      dummy.scale.set(x,y,z);
      dummy.rotation.y=yaw;
      dummy.updateMatrix();
      return dummy.matrix.clone();
    }
    function batch(geo,material,poses,shadows=true){
      const mesh=new THREE.InstancedMesh(geo,material,poses.length);
      poses.forEach((pose,i)=>mesh.setMatrixAt(i,pose));
      mesh.castShadow=shadows;
      mesh.receiveShadow=true;
      group.add(mesh);
    }
    for(let i=0;i<tile;i+=4){
      const l=road(i+2);
      marks.push(matrix(l,i+2,groundHeight(l,i+2)+.51,.09,.015,1.65,
        Math.PI/4-Math.atan2(road(i+2.5)-road(i+1.5),1)));
    }
    batch(new THREE.BoxGeometry(),mat(0xd6d0ad),marks,false);
    for(let i=0;i<1250;i++){
      const p=random()*tile,l=random()*82-41;
      if(Math.abs(l-river(p))<4 || Math.abs(l-road(p))<2.9 || Math.abs(p-54)<3 || Math.abs(p-136)<4)continue;
      const y=groundHeight(l,p);
      const size=.65+random()*1.3;
      if(random()<.27){
        stones.push(matrix(l,p,y+.1,size*.48,size*.28,size*.73,random()*6));
      }else if(Math.abs(l)>15 || (random()<.32 && Math.abs(l)>2)){
        trees.push(matrix(l,p,y+size*1.3,size,size*1.7,size,random()*6));
      }
    }
    batch(firCrown(),mat(0x467e5a,.91,0,{vertexColors:true,side:THREE.DoubleSide}),trees);
    batch(new THREE.IcosahedronGeometry(1,1),mat(0x77786b),stones);
    for(const p of [54,136]){
      const bridge=new THREE.Group();
      bridge.rotation.y=Math.PI/4;
      bridge.position.copy(toWorld(0,p,1.18));
      group.add(bridge);
      put(bridge,box(85,.28,3.6,mat(0x494d4a)),0,0,0);
      for(const side of [-1,1]){
        put(bridge,box(85,.16,.12,steel),0,.2,side*1.68);
        if(side===1)for(let x=-38;x<=38;x+=4)put(bridge,box(1.6,.03,.085,pale),x,.16,0,false);
      }
    }
  }
  const other=group.clone();
  scene.add(group,other);
  // Recycle a complete tile only while it is outside the camera.
  return center=>{
    const n=Math.floor(center/tile+.5);
    group.position.copy(toWorld(0,(n-1)*tile));
    other.position.copy(toWorld(0,n*tile));
  };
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
    const wet=zone===1 && Math.abs(p.lane-river(p.progress))<2.75;
    const onRoad=Math.abs(p.lane-road(p.progress,zone))<2;
    const strength=THREE.MathUtils.clamp((4.2-p.altitude)/2,0,1);
    budget+=dt*strength*(wet?230:onRoad?115:54);
    while(budget>=1){
      budget--;
      const a=Math.random()*Math.PI*2;
      const r=1+Math.random()*1.6;
      const dx=Math.sin(a),dz=Math.cos(a);
      const speed=4+Math.random()*6;
      Object.assign(particles[cursor],{
        x:p.lane+r*dx,z:p.progress+r*dz,vx:speed*dx,vz:speed*dz,
        y:groundHeight(p.lane,p.progress)+(wet ? .78 : onRoad ? .48 : .1),
        life:.34+Math.random()*.2,angle:Math.PI/4-a,
        tint:wet?0xc9fcff:onRoad?0xe8c191:0xb4b274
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
  const skyLight=new THREE.HemisphereLight(0xe7f5e7,0x405247,1.1);
  scene.add(skyLight);
  const daylight=new THREE.Color(0xffe4b0), sunset=new THREE.Color(0xffaa79);
  const noon=new THREE.Color(0xe7f5e7), dusk=new THREE.Color(0x84a8fd);
  const maps=new Map();
  let scrollTerrain;
  function setLevel(level){
    zone=level;
    if(!maps.has(level)){
      const layer=new THREE.Group();
      scene.add(layer);
      maps.set(level,{layer,scroll:terrain(layer,level)});
    }
    for(const [id,map] of maps)map.layer.visible=id===level;
    scrollTerrain=maps.get(level).scroll;
  }
  const viewOffset=new THREE.Vector3(28,28,28);
  function follow(scroll){
    const center=scroll+13;
    scrollTerrain(center);
    const late=zone===3?1:zone===2 ? .16:THREE.MathUtils.smoothstep(scroll,220,860);
    sun.color.lerpColors(daylight,sunset,late);
    skyLight.color.lerpColors(noon,dusk,late);
    sun.intensity=2-.73*late;
    if(zone===3){
      sun.color.setHex(0xc7d4ff);
      skyLight.color.setHex(0x778cbe);
    }
    // Equal camera offsets give all three world axes the same foreshortening.
    const target=toWorld(0,center,3.5);
    camera.position.copy(target).add(viewOffset);
    camera.lookAt(target);
    sun.position.copy(target).add(new THREE.Vector3(-16,42,19));
    sun.target.position.copy(target);
    sun.target.updateMatrixWorld();
  }
  function resize(){const w=canvas.clientWidth||1200,h=canvas.clientHeight||760;renderer.setSize(w,h,false);const ratio=w/h,visible=Math.max(33,34/ratio);camera.left=-visible*ratio/2;camera.right=visible*ratio/2;camera.top=visible-16.5;camera.bottom=-16.5;camera.updateProjectionMatrix();}
  resize();return {THREE,renderer,scene,camera,setLevel,follow,resize,downwash:rotorWash(scene)};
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

// Swept wings, contrasting flight markings and bright engine trails keep the
// fast aircraft distinguishable from the slower rotorcraft from directly above.
// Broad delta wing with independent banks of exhausts and glowing vents.
function createNightfall(scene,level){
  const group=new THREE.Group();
  scene.add(group);
  const armor=mat([0x344257,0x55342a,0x27364d][level-1],.39,.6),trim=mat([0xcf453b,0xe3b354,0x82dbee][level-1],.38,.45);
  const exhaust=new THREE.MeshBasicMaterial({color:0xff914c,toneMapped:false});
  const vents=[];
  for(const side of [-1,1]){
    const wing=new THREE.Shape();
    wing.moveTo(side*.55,4.8);
    wing.lineTo(side*7.8,-2.2);
    wing.lineTo(side*7.45,-3.5);
    wing.lineTo(side*2,-2.65);
    wing.lineTo(side*.55,-4);
    wing.closePath();
    const geo=new THREE.ExtrudeGeometry(wing,{depth:.43,bevelThickness:.14,bevelSize:.12,bevelSegments:2});
    const panel=put(group,new THREE.Mesh(geo,armor),0,-.44,0);
    panel.rotation.x=-Math.PI/2;
    for(let i=0;i<2;i++){
      const line=put(group,box(8.8,.12,i ? .13 : .37,i?pale:trim),side*(4-.22*i),.17,-.77+.66*i);
      line.rotation.y=-side*.77;
    }
    const pod=put(group,cylinder(.56,.71,5.2,dark,16),side*2,.38,.56);
    pod.rotation.x=Math.PI/2;
    put(group,box(.88,.38,3.35,trim),side*2,.88,.66);
    for(let n=0;n<5;n++)put(group,box(.72,.1,.16,dark),side*2,1.09,.24+n*.34);
    const fin=put(group,box(.19,.86,2.7,steel),side*3.2,.54,2.15);
    fin.rotation.y=-side*.2;
    const flare=put(group,sphere(.44,exhaust),side*2,.4,3.36,false);
    vents.push(flare);
    put(group,box(.67,.66,2.55,trim),side*5.34,.34,1.72);
    put(group,box(.41,.26,1.75,dark),side*5.34,.75,1.96);
    put(group,sphere(.19,exhaust),side*7.48,.12,2.57,false);
  }
  const body=put(group,sphere(1,armor,24),0,.4,0);
  body.scale.set(1.32,.96,5.55);
  const cabin=put(group,sphere(1,glass,20),0,1.03,-1.8);
  cabin.scale.set(.76,.58,1.82);
  put(group,box(1.55,.08,.12,dark),0,1.59,-1.7);
  put(group,box(.63,.16,2.9,trim),0,1.28,1.71);
  if(level>1)for(const side of [-1,1]){
    const x=side*4.5;
    if(level===2){
      put(group,box(.7,.47,6.8,armor),x,.5,.15);
      put(group,box(.74,.5,1.7,trim),x,.55,-2.5);
    }else{
      put(group,cylinder(1.59,1.85,.7,armor,24),x,.74,.2);
      put(group,cylinder(1.13,1.1,.2,trim,24),x,1.1,.2);
      put(group,cylinder(.72,.75,.42,dark,24),x,1.3,.2);
    }
  }
  return {group,vents};
}

export function createJet(scene,kind,level){
  if(kind==='boss')return createNightfall(scene,level);
  const group=new THREE.Group();
  scene.add(group);
  const fast=kind==='sweeper';
  const body=mat(fast?0xa12f26:0xc47921,.43,.42);
  const trim=mat(0xffd597,.45,.33);
  const light=new THREE.MeshBasicMaterial({color:0xffb444});
  const hull=put(group,sphere(1,body,16),0,0,0);
  hull.scale.set(.61,.47,2.6);
  const cockpit=put(group,sphere(1,tintedGlass),0,.33,-.8);
  cockpit.scale.set(.39,.29,1);
  for(const side of [-1,1]){
    const wing=put(group,box(2.35,.19,1.15,body),side*1.22,0,.19);
    wing.rotation.y=-side*(fast ? .77 : .39);
    put(wing,box(.17,.2,1.16,trim),side*.91,0,0);
    const engine=put(group,cylinder(.27,.34,1.86,dark),side*.72,.1,.65);
    engine.rotation.x=Math.PI/2;
    const flame=put(group,sphere(.22,light),side*.72,.1,1.68,false);
    flame.scale.z=1.65;
    put(group,box(1.08,.16,.61,trim),side*.67,.15,1.94).rotation.y=-side*.34;
    put(group,box(.09,.58,.78,body),side*.52,.41,1.74);
  }
  group.scale.set(fast ? .76 : .82,.83,fast ? 1.02 : .69);
  return {group};
}

export function createMine(scene,lane,progress){
  const group=paint(new THREE.Group(),lane,progress,1.1);
  scene.add(group);
  put(group,cylinder(1.2,1.3,.4,dark,12),0,.18,0);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    put(group,box(.23,.22,.58,warning),Math.sin(a)*.92,.43,Math.cos(a)*.92).rotation.y=a;
  }
  const light=put(group,sphere(.44,new THREE.MeshBasicMaterial({color:0xff5537})),0,.55,0);
  return {group,light};
}

export function createSupply(scene,lane,progress,kind){
  const group=paint(new THREE.Group(),lane,progress,1.2);
  group.rotation.y=Math.PI/4;
  scene.add(group);
  const stripe=new THREE.MeshBasicMaterial({color:kind==='gun'?0xffcb54:0x69dfff,toneMapped:false});
  put(group,box(2.05,.84,2.05,dark),0,0,0);
  for(const x of [-.88,.88])put(group,box(.18,.94,2.08,stripe),x,.02,0);
  for(const z of [-.94,.94])put(group,box(1.66,.93,.13,stripe),0,.02,z);
  for(const x of (kind==='gun'?[-.3,.3]:[0])){
    put(group,box(.18,.16,1,stripe),x,.5,.16);
    const arrow=put(group,cylinder(.01,.35,.56,stripe,4),x,.52,-.44);
    arrow.rotation.x=-Math.PI/2;
  }
  return {group};
}
