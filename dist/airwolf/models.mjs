// Vehicles, aircraft and buildings. Parts are merged by material, so a
// detailed vehicle still costs only a few draw calls.
import * as THREE from './vendor/three.module.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import * as tex from './textures.mjs?v=theater';
import { seeded } from './world.mjs?v=theater';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
// Box with softened edges that catch the light.
function rbox(w,h,d,b=.05){
  b=Math.min(b,w/3,h/3,d/3);
  const s=new THREE.Shape(),x=w/2-b,y=h/2-b;s.moveTo(-x,-y);s.lineTo(x,-y);s.lineTo(x,y);s.lineTo(-x,y);s.closePath();
  const g=new THREE.ExtrudeGeometry(s,{depth:d-2*b,bevelThickness:b,bevelSize:b,bevelSegments:1,steps:1});g.translate(0,0,-d/2+b);return g;
}
const cyl=(a,b,h,n=18)=>new THREE.CylinderGeometry(a,b,h,n);
// Extruded side profile: points are [z,y], width across x.
function slab(points,w,b=.05){
  const s=new THREE.Shape();points.forEach((p,i)=>s[i?'lineTo':'moveTo'](p[0],p[1]));s.closePath();
  const g=new THREE.ExtrudeGeometry(s,{depth:w-2*b,bevelThickness:b,bevelSize:b,bevelSegments:1,steps:1});
  g.translate(0,0,-w/2+b);g.rotateY(-Math.PI/2);return g;
}
// Smooth fuselage through [z, half width, half height, centre y] stations.
function hull(stations,n=22,square=2.6){
  const pos=[],idx=[];
  for(const [z,w,h,y] of stations)for(let k=0;k<n;k++){
    const a=k/n*Math.PI*2,c=Math.cos(a),s=Math.sin(a),e=2/square;
    pos.push(Math.sign(c)*Math.abs(c)**e*w,y+Math.sign(s)*Math.abs(s)**e*h,z);
  }
  for(let i=0;i<stations.length-1;i++)for(let k=0;k<n;k++){const a=i*n+k,b=i*n+(k+1)%n;idx.push(a,a+n,b,b,a+n,b+n);}
  for(const [row,flip] of [[0,0],[stations.length-1,1]]){const c=pos.length/3,s=stations[row];pos.push(0,s[3],s[0]);for(let k=0;k<n;k++){const a=row*n+k,b=row*n+(k+1)%n;idx.push(...(flip?[c,b,a]:[c,a,b]));}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);
  // Stations run nose (−z) to tail (+z): face the triangles outward.
  g.computeVertexNormals();const q=g.attributes.normal,p=g.attributes.position;let dot=0;for(let k=0;k<n;k++){const i=(stations.length>>1)*n+k;dot+=q.getX(i)*p.getX(i);}
  if(dot<0){const ix=g.index.array;for(let i=0;i<ix.length;i+=3)[ix[i],ix[i+1]]=[ix[i+1],ix[i]];g.computeVertexNormals();}
  return g;
}
const materials=new Map();
function material(key){
  if(materials.has(key))return materials.get(key);
  const [name,hex]=key.split(':'),color=new THREE.Color(hex||'#ffffff'),w=tex.wear();
  const std=o=>new THREE.MeshStandardMaterial(o);
  const m={
    paint:()=>std({color,map:w.map,normalMap:w.normal,normalScale:new THREE.Vector2(.5,.5),roughness:.72,metalness:.12}),
    steel:()=>std({color:hex?color:0x77797a,map:w.map,roughness:.42,metalness:.75}),
    dark:()=>std({color:0x1b1c1d,roughness:.62,metalness:.35}),
    rubber:()=>std({color:0x17171a,roughness:.95}),
    glass:()=>std({color:0x0c1418,roughness:.06,metalness:.55,envMapIntensity:1.6}),
    concrete:()=>{const c=tex.concrete();return std({color,map:c.map,normalMap:c.normal,roughness:.92});},
    ribbed:()=>{const c=tex.ribbed();return std({color,map:c.map,normalMap:c.normal,roughness:.6,metalness:.35});},
    cloth:()=>std({color,roughness:1,map:tex.wear().map}),
    glow:()=>std({color:0x000000,emissive:color,emissiveIntensity:5}),
    lamp:()=>std({color:0x000000,emissive:color,emissiveIntensity:9})
  }[name]();
  materials.set(key,m);return m;
}
class Kit{
  constructor(scale=.5){this.sets=new Map();this.scale=scale;}
  add(key,g,x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1){
    g=g.index?g.toNonIndexed():g;
    const m=new THREE.Matrix4().compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),typeof s==='number'?V(s,s,s):V(...s));
    g.applyMatrix4(m);
    const p=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(p.count*2);
    for(let i=0;i<p.count;i+=3){
      // Box projection per triangle keeps texel density even on every part.
      const a=Math.abs(n.getX(i)+n.getX(i+1)+n.getX(i+2)),b=Math.abs(n.getY(i)+n.getY(i+1)+n.getY(i+2)),c=Math.abs(n.getZ(i)+n.getZ(i+1)+n.getZ(i+2));
      for(let k=i;k<i+3;k++){const [u,v]=b>=a&&b>=c?[p.getX(k),p.getZ(k)]:a>=c?[p.getZ(k),p.getY(k)]:[p.getX(k),p.getY(k)];uv[k*2]=u*this.scale+.13;uv[k*2+1]=v*this.scale+.37;}
    }
    const out=new THREE.BufferGeometry();out.setAttribute('position',p);out.setAttribute('normal',n);out.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    if(!this.sets.has(key))this.sets.set(key,[]);this.sets.get(key).push(out);return this;
  }
  both(key,make,x,...rest){for(const s of [-1,1]){const r=[...rest];if(r[3])r[3]*=s;if(r[4])r[4]*=s;this.add(key,make(s),x*s,...r);}return this;}
  tube(key,a,b,r=.05,n=7){const d=b.clone().sub(a),l=d.length(),g=cyl(r,r,l,n);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()));const c=a.clone().add(b).multiplyScalar(.5);return this.add(key,g,c.x,c.y,c.z);}
  build(){
    const group=new THREE.Group();
    for(const [key,list] of this.sets){const m=new THREE.Mesh(mergeGeometries(list),material(key));m.castShadow=!/^(glow|lamp)/.test(key);m.receiveShadow=true;group.add(m);}
    return group;
  }
}
const camo=[{a:'#8b9168',b:'#656c4c',c:'#a59d7c'},{a:'#cdae84',b:'#a1835f',c:'#d8be98'},{a:'#8a959b',b:'#656f76',c:'#a0a9ad'}];
const wheel=(k,x,y,z,r=.48,w=.36)=>{k.add('rubber',new THREE.TorusGeometry(r*.74,r*.3,8,20),x,y,z,0,Math.PI/2).add('rubber',cyl(r*.9,r*.9,w*.8,20),x,y,z,0,0,Math.PI/2).add('steel:#6a6a62',cyl(r*.48,r*.48,w*1.04,10),x,y,z,0,0,Math.PI/2).add('dark',cyl(r*.17,r*.17,w*1.2,8),x,y,z,0,0,Math.PI/2);};
function tracks(k,half,len,y=.5,r=.46){
  for(const s of [-1,1]){
    const n=Math.round(len*4.2),x=s*half;
    for(let i=0;i<n;i++){const z=-len/2+(i+.5)*len/n;k.add('dark',rbox(.62,.075,len/n*.8,.02),x,.06,z);k.add('dark',rbox(.62,.075,len/n*.8,.02),x,y*2+.02,z);}
    for(const e of [-1,1])for(let i=0;i<7;i++){const a=i/6*Math.PI-Math.PI/2;k.add('dark',rbox(.62,.075,.2,.02),x,y+.04+Math.sin(a)*(y-.02),e*(len/2+Math.cos(a)*(y-.02)),e*-(a-Math.PI/2)+Math.PI,0,0);}
    for(let i=0;i<6;i++)k.add('rubber',cyl(r*.86,r*.86,.5,16),x,y-.04,-len/2+.1+i*(len-.2)/5,0,0,Math.PI/2).add('steel:#55564e',cyl(r*.5,r*.5,.56,10),x,y-.04,-len/2+.1+i*(len-.2)/5,0,0,Math.PI/2);
  }
}
const builders={
  tank(c){
    const k=new Kit(.42),P='paint:'+c.a,Q='paint:'+c.b;tracks(k,1.22,4.6,.5);
    k.add(P,slab([[-3,.95],[-2.5,1.28],[2.55,1.34],[2.75,.95],[2.5,.45],[-2.35,.42]],1.95,.07));
    k.both(Q,()=>rbox(.72,.09,5.1,.03),1.24,1.16,-.02).both(P,()=>rbox(.06,.46,4.7,.02),1.6,.93,0);
    for(let i=0;i<6;i++)k.add('dark',rbox(1.4,.05,.09,.01),0,1.37,1.45+i*.18);
    k.both('steel',()=>cyl(.1,.1,.5,10),.6,1.15,2.8,Math.PI/2).both('lamp:#fff1cf',()=>cyl(.08,.08,.04,10),.82,1.16,-2.83,Math.PI/2);
    k.both(Q,()=>rbox(.4,.3,.9,.04),1.25,1.36,1.5);
    const t=new Kit(.42);
    t.add(P,hull([[-1.35,.5,.2,.28],[-1,1.02,.34,.3],[.2,1.2,.38,.32],[1.1,1.02,.34,.33],[1.5,.8,.26,.34]],16,4));
    t.add(Q,rbox(.66,.5,.5,.08),0,.3,-1.35).add(P,cyl(.13,.16,1.5),0,.32,-2.1,Math.PI/2).add(Q,cyl(.17,.17,.55),0,.32,-2.95,Math.PI/2).add(P,cyl(.1,.12,1.7),0,.32,-3.8,Math.PI/2).add('dark',cyl(.15,.15,.3),0,.32,-4.7,Math.PI/2);
    t.add(Q,cyl(.36,.4,.18),-.42,.74,.15).add('dark',cyl(.3,.3,.05),-.42,.85,.15).add(Q,cyl(.28,.32,.12),.46,.72,.3);
    t.tube('dark',V(.46,.95,.3),V(.46,1,-.85),.045).add('dark',rbox(.16,.2,.42,.02),.46,.95,.2);
    t.add(P,rbox(1.9,.34,.55,.04),0,.34,1.75).tube('dark',V(-.85,.6,1.2),V(-.95,2.5,1.45),.015,4);
    for(const s of [-1,1])for(let i=0;i<3;i++)t.add('dark',cyl(.07,.07,.3,8),s*1.13,.5,-.5+i*.17,1,s*-.8);
    return {k,t,ty:1.36};
  },
  truck(c){
    const k=new Kit(.42),P='paint:'+c.a;
    k.both('dark',()=>rbox(.14,.2,5.6,.02),.42,.72,0);
    k.add(P,slab([[-2.85,.85],[-2.85,1.45],[-2.1,1.55],[-1.85,2.3],[-.95,2.35],[-.9,.85]],2,.06));
    k.add('glass',rbox(1.7,.62,.03,.01),0,1.93,-2.02,.32).both('glass',()=>rbox(.03,.48,.55,.01),1.01,1.94,-1.4);
    k.add('dark',rbox(1.3,.42,.05,.01),0,1.12,-2.89).add('dark',rbox(2.1,.22,.16,.04),0,.74,-2.95).both('lamp:#fff1cf',()=>cyl(.11,.11,.04,12),.82,1.16,-2.9,Math.PI/2);
    k.both('dark',()=>rbox(.1,.3,.2,.02),1.16,1.8,-2).add(P,rbox(2.15,.12,3.5,.03),0,1.02,1.05).both(P,()=>rbox(.07,.5,3.5,.02),1.06,1.3,1.05);
    const tarp=new THREE.Shape();tarp.absellipse(0,0,1.06,.62,0,Math.PI);const g=new THREE.ExtrudeGeometry(tarp,{depth:3.4,bevelEnabled:false,curveSegments:12});
    k.add('cloth:'+c.c,g,0,2.05,-.65).add('cloth:'+c.c,rbox(2.12,.7,3.4,.02),0,1.72,1.05);
    for(let i=0;i<5;i++)k.add('cloth:'+c.b,new THREE.TorusGeometry(1.07,.035,5,14,Math.PI),0,2.02,-.55+i*.8,0,0,0,[1,.6,1]);
    k.both('steel',()=>cyl(.3,.3,.9,14),.86,.72,-.35,Math.PI/2);
    for(const x of [-.95,.95])for(const z of [-2.05,.75,1.95])wheel(k,x,.5,z);
    return {k};
  },
  aa(c){
    const k=new Kit(.42),P='paint:'+c.a,Q='paint:'+c.b;
    for(let i=0;i<16;i++){const a=i/16*6.283;if(i===4)continue;for(let j=0;j<3;j++)k.add('cloth:#9a8a68',new THREE.CapsuleGeometry(.2,.52,3,7),Math.cos(a+j*.2)*2.25,.18+j*.3,Math.sin(a+j*.2)*2.25,0,-a-j*.2,0,[1,.75,1]);}
    k.add(Q,cyl(.95,1.15,.35,20),0,.25,0).add('steel',cyl(.5,.6,.4),0,.55,0);
    const t=new Kit(.42);t.add(P,rbox(1.3,.35,1.2),0,.1,.1).both(P,()=>rbox(.14,1,1.1,.04),.62,.55,.05).add(Q,rbox(1.9,.95,.08,.02),0,.75,-.62,-.25).add('dark',rbox(.5,.5,.5),0,.5,.65);
    for(const x of [-.34,.34]){t.add('dark',rbox(.3,.36,1.3,.04),x,.68,-.05,-.28);t.tube('steel',V(x,.8,-.5),V(x,1.75,-3),.07,10).tube('dark',V(x,1.68,-2.8),V(x,1.85,-3.25),.11,10);t.add(Q,cyl(.3,.3,.24),x*2.4,.75,.05,0,0,Math.PI/2);}
    return {k,t,ty:.7};
  },
  sam(c){
    const k=new Kit(.42),P='paint:'+c.a,Q='paint:'+c.b;tracks(k,1.15,4.4,.45,.42);
    k.add(P,slab([[-2.9,.8],[-2.3,1.5],[2.4,1.5],[2.6,.8],[2.4,.45],[-2.5,.45]],2.1,.07)).add('glass',rbox(1.2,.26,.04,.01),0,1.26,-2.62,.62).both(Q,()=>rbox(.7,.1,4.8,.03),1.2,1.06,0);
    const t=new Kit(.42);t.add(Q,cyl(.85,.95,.3,20),0,.15,0).add(P,rbox(.9,.8,1.1,.08),0,.6,.2);
    for(const x of [-.95,.95])for(const y of [.72,1.28]){t.add(P,rbox(.56,.5,2.9,.05),x,y,-.15,.34).add('dark',rbox(.42,.38,.03,.01),x,y+.5,-1.55,.34);t.add('paint:#d8d4c4',new THREE.ConeGeometry(.15,.4,12),x,y+.53,-1.7,.34-Math.PI/2);}
    const d=new THREE.LatheGeometry([0,1,2,3,4,5].map(i=>new THREE.Vector2(i*.16,i*i*.011)),22);t.add('steel:#a5a89c',d,0,1.55,.25,-1.35).tube('steel',V(0,.9,.3),V(0,1.55,.3),.07);
    return {k,t,ty:1.5};
  },
  launcher(c){
    const k=new Kit(.42),P='paint:'+c.a,Q='paint:'+c.b;
    k.add('dark',rbox(1.3,.35,9,.05),0,.95,0);for(const x of [-1.15,1.15])for(const z of [-3.6,-2.3,.6,1.9,3.2])wheel(k,x,.62,z,.6,.46);
    k.both(P,()=>slab([[-5,.9],[-5,1.7],[-4.5,2.45],[-3.3,2.5],[-3.3,.9]],.95,.06),.82).both('glass',()=>rbox(.72,.5,.03,.01),.82,2.1,-4.79,.56).add(P,rbox(2.6,.5,5.6,.06),0,1.35,1.6).both(Q,()=>rbox(.5,.55,1.1,.05),1.1,1.85,-2.5);
    k.add('paint:#c9c6b4',cyl(.62,.62,6.4,24),0,2.75,.9,Math.PI/2-.2).add('paint:#b54a35',cyl(.63,.63,.35,24),0,3.17,-1.15,Math.PI/2-.2).add('paint:#c9c6b4',new THREE.SphereGeometry(.62,24,12),0,3.39,-2.24,0,0,0,[1,1,1.9]);
    for(let i=0;i<4;i++)k.add(Q,rbox(.05,1.1,.8,.02),0,2.1,3.7,-.2,0,i*Math.PI/2+.785);
    k.both('steel',()=>cyl(.12,.12,2),.5,1.9,-.2,-.5);
    return {k};
  },
  radar(c){
    const k=new Kit(.3),P='paint:'+c.a;
    k.add('concrete',rbox(5.4,.5,5.4,.08),0,.2,0).add(P,rbox(3.1,1.9,2.3,.08),0,1.4,.6);for(const x of [-.9,0,.9])k.add('dark',rbox(.6,.5,.06,.01),x,1.6,1.78);
    k.add('paint:'+c.c,rbox(1,1,1.2),-1.9,.95,-1.5).add('dark',rbox(.7,.6,.05,.01),-1.9,1,-2.12);for(const [x,z] of [[-1,-.1],[1,-.1],[-1,1.3],[1,1.3]])k.tube('steel',V(x,2.3,z),V(x*.35,4,.6+(z-.6)*.35),.07);
    k.add('steel',cyl(.5,.55,.3),0,4.05,.6);
    const t=new Kit(.3),rows=[];for(let i=0;i<=6;i++){const a=(i/6-.5)*1.25,y=Math.sin(a)*1.9;rows.push([y,-Math.cos(a)*1.3+1.3]);}
    for(let i=0;i<6;i++){const [y,z]=rows[i],[y2,z2]=rows[i+1];t.add('steel:#a3a79d',rbox(4.6,.04,Math.hypot(y2-y,z2-z),.01),0,1.25+(y+y2)/2,-.45-(z+z2)/2,Math.atan2(y2-y,-(z2-z))*-1);}
    for(const x of [-2,-1,0,1,2])for(let i=0;i<6;i++)t.tube('dark',V(x,1.25+rows[i][0],-.38-rows[i][1]),V(x,1.25+rows[i+1][0],-.38-rows[i+1][1]),.045,5);
    t.tube('steel',V(0,0,0),V(0,1.2,.1),.13).tube('steel',V(0,.2,0),V(0,.9,-1.9),.05).add('dark',rbox(.7,.3,.3),0,1,-1.95).add(P,rbox(.9,.6,.8),0,1,.35);
    return {k,t,ty:4.2,tz:.6,lamp:[0,4.55,1.5,'#ff3020']};
  },
  tankFarm(c){
    const k=new Kit(.2);k.add('concrete',rbox(8,.3,8,.08),0,.1,0);for(const s of [-1,1])k.add('concrete',rbox(8,.7,.25,.04),0,.5,s*3.9).add('concrete',rbox(.25,.7,8,.04),s*3.9,.5,0);
    k.add('paint:#c9c7bb',cyl(2.7,2.7,3.4,40),0,1.95,0).add('paint:#bdbbae',new THREE.ConeGeometry(2.75,.5,40),0,3.9,0);for(const y of [1,2.2,3.5])k.add('steel',new THREE.TorusGeometry(2.72,.05,6,40),0,y,0,Math.PI/2);
    k.add('paint:#a5452f',new THREE.CylinderGeometry(2.715,2.715,.45,40,1,true),0,2.9,0);
    for(let i=0;i<20;i++){const a=i/20*4;k.add('steel',rbox(.55,.05,.22,.01),Math.cos(a)*3,.4+i*.17,Math.sin(a)*3,0,-a);}k.tube('steel',V(-2,.6,2.4),V(-4,.6,4.2),.14);return {k};
  },
  power(c){
    const k=new Kit(.2);k.add('concrete',rbox(9,.35,7.5,.08),0,.1,0).add('concrete:#d8d4c8',rbox(5,3.4,4.4,.08),-1.5,1.9,.6).add('ribbed:#8f9aa0',rbox(5.3,.3,4.7,.05),-1.5,3.7,.6);
    for(const x of [-3,-1.5,0])k.add('lamp:#ffb25a',rbox(.8,.5,.05,.01),x,2.6,-1.63).add('dark',rbox(.95,.65,.04,.01),x,2.6,-1.61);
    for(const z of [-1.6,1.2]){k.add('paint:#7f8a84',rbox(1.7,1.8,1.9,.08),2.7,1.2,z);for(let i=0;i<7;i++)k.add('steel',rbox(.12,1.4,1.7,.02),1.75+i*.07,1.2,z).add('steel',rbox(1.9,1.3,.05,.01),2.7,1.2,z-1.1+i*.05);for(const x of [-.5,0,.5]){for(let i=0;i<4;i++)k.add('paint:#6e3f2c',cyl(.17,.2,.1),2.7+x,2.2+i*.15,z);k.tube('dark',V(2.7+x,2.8,z),V(x-1,4.3,z+.2),.02,4);}}
    for(const x of [-2.8,-.6])k.add('steel:#9a9a94',cyl(.34,.42,2.9,18),x,5.1,1.4).add('paint:#b1402c',cyl(.37,.37,.3,18),x,6.2,1.4);return {k};
  },
  hangar(c){
    const k=new Kit(.16),s=new THREE.Shape();s.absellipse(0,0,6,4.6,0,Math.PI);const o=new THREE.Path();o.absellipse(0,0,5.75,4.35,0,Math.PI);
    const shell=new THREE.ExtrudeGeometry(s,{depth:13,bevelEnabled:false,curveSegments:26});k.add('ribbed:#9fa79f',shell,0,.3,-6.5);
    for(const z of [-6.55,6.55])k.add('concrete',new THREE.ExtrudeGeometry(s,{depth:.12,bevelEnabled:false,curveSegments:26}),0,.3,z-.06,0,0,0,[1.02,1.03,1]);
    k.add('ribbed:#6f7a80',rbox(7.8,3.3,.15,.02),0,1.9,-6.72).add('concrete',rbox(13,.4,14,.08),0,.12,0);for(const x of [-2.4,0,2.4])k.add('lamp:#ffd08a',rbox(.7,.12,.1,.02),x,3.8,-6.85);
    for(const z of [-4,0,4])k.add('steel',cyl(.45,.5,.5),0,5,z).add('dark',cyl(.55,.55,.08),0,5.3,z);return {k};
  },
  bunker(c){
    const k=new Kit(.16);k.add('concrete:#b9b5a8',slab([[-5.5,0],[-4.2,2.3],[4.2,2.3],[5.5,0]],12,.15)).add('concrete:#a5a195',slab([[-3,2.3],[-2.3,3.9],[2.3,3.9],[3,2.3]],6.5,.12));
    k.add('dark',rbox(5,.34,.1,.02),0,3.2,-2.72,.4).add('dark',rbox(2.2,1.7,.3,.03),0,.85,-5,.5).add('lamp:#ffb25a',rbox(.6,.12,.14,.02),0,2.05,-4.55);
    k.tube('steel',V(2,3.9,.6),V(2,8.2,.6),.06).tube('steel',V(1.2,7.3,.6),V(2.8,7.3,.6),.03).tube('steel',V(1.4,6.6,.6),V(2.6,6.6,.6),.03).add('glow:#ff3322',new THREE.SphereGeometry(.1,8,6),2,8.25,.6).both('steel',()=>cyl(.35,.35,1),4,2.8,1.6);
    for(const s of [-1,1])for(let i=0;i<9;i++)k.add('cloth:#9a8a68',new THREE.CapsuleGeometry(.24,.6,3,7),s*(2+i*.42),.2+(i%2)*.34,-6.6,0,0,Math.PI/2);return {k};
  },
  prison(c){
    const k=new Kit(.2);k.add('concrete:#c2b9a4',rbox(8,2.6,4.6,.1),0,1.4,0).add('concrete:#a69d8a',rbox(8.5,.3,5.1,.06),0,2.8,0);for(const x of [-2.9,-1,.9,2.8]){k.add('dark',rbox(.9,.7,.06,.01),x,1.7,2.32);for(let i=0;i<4;i++)k.tube('steel',V(x-.33+i*.22,1.35,2.38),V(x-.33+i*.22,2.05,2.38),.03,5);}
    for(const [ax,az,bx,bz] of [[-9,-7,9,-7],[9,-7,9,12],[9,12,2.5,12],[-2.5,12,-9,12],[-9,12,-9,-7]]){const n=Math.round(Math.hypot(bx-ax,bz-az)/2);for(let i=0;i<=n;i++){const x=ax+(bx-ax)*i/n,z=az+(bz-az)*i/n;k.tube('steel',V(x,0,z),V(x,2.1,z),.05,5);}for(const y of [.4,.8,1.2,1.6,2])k.tube('steel',V(ax,y,az),V(bx,y,bz),.018,4);}
    return {k};
  },
  barracks(c){
    const k=new Kit(.2);k.add('concrete:#a8a08c',rbox(5.4,2,4,.06),0,1.1,0).add('ribbed:#7d7f72',slab([[-2.4,2],[0,3.2],[2.4,2]],6,.05));for(const x of [-1.6,0,1.6])k.add('glass',rbox(.8,.6,.06,.01),x,1.4,2.02).add('lamp:#ffb25a',rbox(.7,.5,.05,.01),x,1.4,-2.02);k.add('dark',rbox(.05,1.5,.9,.01),2.72,.95,0);
    for(let i=0;i<5;i++)k.add('paint:'+c.b,rbox(.7,.45,1.1,.03),-3.6-(i%2)*.8,.3+(i>>2)*.5,-1.2+(i%4>>1)*1.3);return {k};
  },
  tower(c){
    const k=new Kit(.3),w='paint:#6d5a44';for(const x of [-1,1])for(const z of [-1,1])k.tube(w,V(x*1.35,0,z*1.35),V(x,5.2,z),.1);for(const y of [1.4,3.2])for(const s of [-1,1])k.tube(w,V(-1.2,y,s*1.15),V(1.1,y+1.5,s*1.1),.06).tube(w,V(s*1.15,y,-1.2),V(s*1.1,y+1.5,1.1),.06);
    k.add(w,rbox(2.9,.16,2.9,.03),0,5.2,0);for(const s of [-1,1])k.add(w,rbox(2.8,.8,.08,.02),0,5.7,s*1.35).add(w,rbox(.08,.8,2.8,.02),s*1.35,5.7,0);for(const x of [-1,1])for(const z of [-1,1])k.tube(w,V(x*1.25,5.2,z*1.25),V(x*1.25,7.2,z*1.25),.06);k.add('ribbed:#747668',new THREE.ConeGeometry(2.35,.9,4),0,7.6,0,0,Math.PI/4).add('lamp:#fff0c8',cyl(.25,.3,.2),0,6.3,-1.4,Math.PI/2);return {k};
  },
  hut(c,i){
    const k=new Kit(.2);k.add(i===1?'concrete:#dcb58a':'concrete:#d9cdb4',rbox(4.2,2.1,3.4,.06),0,1.1,0).add('ribbed:#9a4c34',slab([[-2.2,2.05],[0,3.6],[2.2,2.05]],4.7,.05)).add('paint:#5d4030',rbox(.8,1.5,.06,.02),-.8,.85,1.72).both('glass',()=>rbox(.06,.6,.7,.01),2.11,1.3,.2).add('glass',rbox(.7,.6,.06,.01),.9,1.3,1.71).add('concrete:#a8765a',rbox(.5,1,.5,.03),1.3,3.3,-.6);
    for(let j=0;j<5;j++)k.add('paint:#7a6248',rbox(.1,.7,.1,.01),-3.4+j*1.6,.3,3.6);k.tube('paint:#7a6248',V(-3.4,.5,3.6),V(3,.5,3.6),.04);return {k};
  },
  jet(c){
    const k=new Kit(.35),P='paint:#a3adb3',Q='paint:#7f898f';
    k.add(P,hull([[-5.2,.05,.05,1.5],[-4.2,.32,.32,1.52],[-2.8,.52,.55,1.62],[-.8,.95,.6,1.58],[2.4,1,.55,1.55],[4.4,.8,.42,1.55]],20,3)).add('glass',new THREE.SphereGeometry(.42,18,12),0,2.02,-2.5,0,0,0,[1,.85,2.6]);
    const wing=(pts,t)=>{const s=new THREE.Shape();pts.forEach((p,i)=>s[i?'lineTo':'moveTo'](p[0],-p[1]));const g=new THREE.ExtrudeGeometry(s,{depth:t,bevelThickness:.03,bevelSize:.03,bevelSegments:1});g.rotateX(-Math.PI/2);return g;};
    for(const s of [-1,1]){k.add(P,wing([[s*.8,-1.4],[s*4.2,1.9],[s*4.2,2.7],[s*.8,2.6]],.1),0,1.5,0).add(Q,wing([[s*.7,3],[s*2.3,4.4],[s*2.3,5],[s*.7,4.8]],.08),0,1.5,0);k.add(P,slab([[2.4,0],[4.2,1.9],[5,1.9],[4.5,0]],.1,.02),s*.85,1.9,0,0,0,s*-.2).add('dark',cyl(.42,.36,.7,18),s*.42,1.55,4.6,Math.PI/2).add('dark',rbox(.5,.6,.1,.02),s*1.02,1.5,-1).tube('steel',V(s*1,1.1,1),V(s*1.1,.4,1),.07);wheel(k,s*1.1,.32,1,.32,.2);k.add('paint:#d8d6cc',cyl(.11,.11,1.9,10),s*2.9,1.3,1.1,Math.PI/2);}
    k.tube('steel',V(0,1.1,-3),V(0,.4,-3),.06);wheel(k,0,.3,-3,.3,.18);return {k};
  },
  heli(c){
    // Angular two-seat attack helicopter with stub wings, olive and tan.
    const k=new Kit(.35),P='paint:#a39a6c',Q='paint:#77774f';
    k.add(P,hull([[-3,.18,.2,-.2],[-2.6,.42,.42,-.12],[-1.5,.55,.72,.06],[.1,.72,.85,.12],[1.3,.6,.7,.22],[2.2,.3,.4,.35],[5.2,.14,.2,.6]],18,3.4));
    k.add('glass',slab([[-2.3,.15],[-1.85,.66],[-1.2,.7],[-1.1,.15]],.84,.06)).add('glass',slab([[-1,.45],[-.75,1.08],[.1,1.12],[.3,.5]],.88,.06)).add(P,slab([[4.5,.5],[5.3,2],[5.9,2],[5.6,.4]],.14,.03)).add(Q,rbox(2,.08,.5,.02),0,.75,5.1);
    for(const s of [-1,1]){k.add(Q,cyl(.34,.36,1.9,16),s*.66,.78,.75,Math.PI/2).add('dark',cyl(.28,.24,.2,16),s*.66,.78,1.78,Math.PI/2).add('dark',cyl(.27,.27,.05,16),s*.66,.78,-.22,Math.PI/2).add(P,rbox(1.6,.12,.75,.03),s*1.25,0,.35,0,0,s*-.1);k.add(Q,cyl(.25,.25,1.2,14),s*1.35,-.3,.2,Math.PI/2).add('dark',cyl(.21,.21,.04,14),s*1.35,-.3,-.41,Math.PI/2).add('paint:#cfccbd',cyl(.09,.09,1.5,10),s*1.95,-.25,.25,Math.PI/2);k.tube('dark',V(s*.5,-.6,-1),V(s*.95,-1.1,-.9),.06).tube('dark',V(s*.5,-.6,1),V(s*.95,-1.1,1),.06);wheel(k,s*.98,-1.15,-.9,.24,.16);}
    k.add('dark',cyl(.16,.2,.3),0,-.72,-2.2).tube('dark',V(0,-.75,-2.2),V(0,-.8,-3.3),.05).add('steel',cyl(.12,.16,.6),0,1.3,.35);
    return {k,rotor:{y:1.62,z:.35,r:4.1,n:5},tail:{x:.2,y:1.85,z:5.55,r:.85}};
  },
  boss(c,i){
    // Heavy gunship: broad armoured body slung between two wingtip rotors.
    const col=[['#7c8792','#c8503c'],['#a87b62','#e0a850'],['#6b7890','#7ec8dc']][i],k=new Kit(.25),P='paint:'+col[0],Q='paint:'+col[1];
    k.add(P,hull([[-5.6,.4,.35,-.3],[-4.9,1,.8,-.15],[-3.2,1.5,1.25,.1],[0,1.85,1.45,.2],[3,1.6,1.3,.35],[5,.85,.8,.7],[7.6,.35,.4,1.1]],26,3.6)).add('glass',hull([[-5,.5,.3,.45],[-4.3,.95,.45,.75],[-3.2,1.05,.4,1.05],[-2.5,.7,.2,1.2]],18,3));
    k.add(P,slab([[6.2,1],[7.3,3.3],[8.3,3.3],[8,1]],.22,.05)).add(P,rbox(5,.16,1.3,.04),0,1.3,7.1);
    for(const s of [-1,1]){k.add(P,rbox(5.4,.32,1.9,.08),s*3.7,1.25,.4,0,s*-.06).add(Q,rbox(.34,.35,1.95,.06),s*4.6,1.26,.42);k.add(P,hull([[-1.9,.35,.35,1.3],[-1.2,.75,.75,1.35],[1.2,.75,.75,1.35],[2.6,.4,.4,1.3]],18,2.4),s*6.2).add('dark',cyl(.42,.36,.3,16),s*6.2,1.3,2.75,Math.PI/2).add('steel',cyl(.2,.26,.7),s*6.2,2.35,0);k.add('glow:#ff8a3a',cyl(.3,.3,.05,16),s*6.2,1.3,2.91,Math.PI/2);
      for(const x of [2.5,3.4]){k.add('dark',cyl(.36,.36,1.7,18),s*x,.55,.2,Math.PI/2);for(let j=0;j<6;j++)k.add('steel',cyl(.07,.07,.06,8),s*x+Math.cos(j*1.047)*.22,.55+Math.sin(j*1.047)*.22,-.67,Math.PI/2);}
      k.add('dark',rbox(.3,.5,1.6,.05),s*1.85,-.1,1.6).add(Q,rbox(.06,.3,3.4,.02),s*1.84,.45,-.6);k.tube('dark',V(s*.8,-1,-3.9),V(s*.8,-1.1,-5.9),.11,10);}
    k.add('dark',new THREE.SphereGeometry(.6,18,12),0,-.95,-3.9).add('steel',rbox(1.6,.3,2.6,.08),0,1.72,1.6);for(let j=0;j<6;j++)k.add('dark',rbox(1.3,.06,.16,.02),0,1.9,.7+j*.35);
    return {k,rotors:[-6.2,6.2].map(x=>({x,y:2.75,z:0,r:4.3,n:5}))};
  },
  pilot(){
    const k=new Kit(1),S='cloth:#c8642c';k.add(S,new THREE.CapsuleGeometry(.2,.5,4,10),0,.95,0).add('cloth:#d8c9a0',rbox(.44,.4,.3,.06),0,1.05,0).add('paint:#c79472',new THREE.SphereGeometry(.14,12,10),0,1.5,0).add('paint:#e8e6de',new THREE.SphereGeometry(.17,12,8,0,6.3,0,1.7),0,1.53,0).both(S,()=>new THREE.CapsuleGeometry(.09,.55,3,8),.11,.35,0);
    k.add(S,new THREE.CapsuleGeometry(.07,.42,3,8),-.27,1,0,0,0,-.2);const t=new Kit(1);t.add(S,new THREE.CapsuleGeometry(.07,.5,3,8),0,.3,0).add('glow:#ff5a2a',new THREE.SphereGeometry(.07,8,6),0,.66,0);return {k,t,tx:.25,ty:1.2,wave:true};
  },
  recorder(){const k=new Kit(.6);k.add('paint:#e0601c',rbox(1.3,.7,.8,.08),0,.5,0).add('paint:#e0601c',cyl(.34,.34,.7,18),.9,.5,0,0,0,Math.PI/2).add('paint:#e8e4d8',rbox(1.32,.12,.82,.02),0,.5,0).add('glow:#ffdd66',new THREE.SphereGeometry(.09,8,6),0,.92,0);for(let i=0;i<7;i++)k.add('steel',rbox(.9-i*.08,.05,.5,.01),Math.sin(i*2.4)*1.7,.12,Math.cos(i*2.4)*1.6,.2*i,i,.3);return {k};},
  crateFuel(){const k=new Kit(.5);for(const [x,z] of [[-.5,-.45],[.5,-.45],[-.5,.45],[.5,.45]]){k.add('paint:#a8382a',cyl(.42,.42,1.2,18),x,.75,z);for(const y of [.4,.75,1.1])k.add('steel',new THREE.TorusGeometry(.43,.03,5,18),x,y,z,Math.PI/2);}k.add('paint:#8a6a44',rbox(2.2,.16,2.1,.02),0,.08,0);return {k};},
  crateAmmo(){const k=new Kit(.5);k.add('paint:#556038',rbox(1.9,.8,1.1,.05),0,.5,0).add('paint:#61693f',rbox(1.4,.55,.9,.05),.1,1.18,0,0,.3);for(const x of [-.6,.6])k.add('dark',rbox(.1,.84,1.14,.01),x,.5,0);k.add('paint:#d9a832',rbox(1,.16,1.12,.01),0,.55,0);return {k};},
  crateHull(){const k=new Kit(.5);k.add('paint:#d8d8d0',rbox(1.8,1,1.3,.06),0,.55,0).add('paint:#2f7f8c',rbox(1.82,.24,1.32,.02),0,.6,0).add('steel',rbox(1.2,.3,.5,.05),0,1.2,0);return {k};}
};
function rotor(spec){
  const g=new THREE.Group(),k=new Kit(.5);for(let i=0;i<spec.n;i++)k.add('dark',rbox(.24,.03,spec.r-.35,.01),0,0,0,0,i/spec.n*6.283);
  const list=k.sets.get('dark');list.forEach((b,i)=>{const a=i/spec.n*6.283;b.translate(Math.sin(a)*spec.r/2,0,Math.cos(a)*spec.r/2);});
  k.add('steel',cyl(.26,.3,.18,14));g.add(k.build());g.position.set(spec.x||0,spec.y,spec.z);return g;
}
const stock=new Map();
export function createModel(kind,zone){
  const key=kind+zone;
  if(!stock.has(key)){const d=builders[kind](camo[zone],zone);stock.set(key,{...d,body:d.k.build(),top:d.t?.build()});}
  const d=stock.get(key),group=new THREE.Group(),out={group,spin:[]};
  group.add(d.body.clone());
  if(d.top){out.head=d.top.clone();out.head.position.set(d.tx||0,d.ty,d.tz||0);group.add(out.head);}
  for(const r of d.rotors||(d.rotor?[d.rotor]:[])){const m=rotor(r);group.add(m);out.spin.push([m,'y',27*(r.x<0?-1:1)]);}
  if(d.tail){const t=rotor({...d.tail,n:4}),h=new THREE.Group();h.position.copy(t.position);h.rotation.z=Math.PI/2;t.position.set(0,0,0);h.add(t);group.add(h);out.spin.push([t,'y',40]);}
  if(d.lamp){const m=new THREE.Mesh(new THREE.SphereGeometry(.14,8,6),material('glow:'+d.lamp[3]));m.position.set(...d.lamp);group.add(m);out.lamp=m;}
  out.wave=d.wave;return out;
}
const burnt=new THREE.MeshStandardMaterial({color:0x12100f,roughness:.95,metalness:.2});
export function char(group){group.traverse(m=>{if(m.isMesh)m.material=burnt;});}
export function createBase(zone){
  const k=new Kit(.16);k.add('concrete',cyl(8,8.3,.5,48),0,0,0);
  k.add('paint:#e6e2d2',new THREE.TorusGeometry(6.4,.14,4,64),0,.25,0,Math.PI/2,0,0,[1,1,.1]).add('paint:#e6e2d2',rbox(.7,.03,4.6,.01),-1.5,.265,0).add('paint:#e6e2d2',rbox(.7,.03,4.6,.01),1.5,.265,0).add('paint:#e6e2d2',rbox(2.6,.03,.7,.01),0,.265,0);
  for(let i=0;i<16;i++){const a=i/16*6.283;k.add('lamp:#63ffb0',new THREE.SphereGeometry(.1,8,6),Math.cos(a)*7.6,.34,Math.sin(a)*7.6);}
  k.add('cloth:#6c6f4d',slab([[-2.6,0],[-2.2,1.8],[0,2.9],[2.2,1.8],[2.6,0]],5,.08),-11,.1,-4,0,.4).add('cloth:#6c6f4d',slab([[-2.6,0],[-2.2,1.8],[0,2.9],[2.2,1.8],[2.6,0]],5,.08),-11.5,.1,4,0,.15);
  for(let i=0;i<8;i++)k.add('paint:#4f5a66',cyl(.42,.42,1.2,16),8.6+(i%4)*.95,.6,-5-(i>>2)*.95);k.tube('steel',V(7.6,0,7),V(7.6,5,7),.06).add('cloth:#e0702c',new THREE.ConeGeometry(.34,1.9,12,1,true),8.5,4.8,7,0,0,Math.PI/2+.15);
  return k.build();
}
export function createBridge(x0,x1,z,y,angle){
  const k=new Kit(.16),L=x1-x0;k.add('concrete',rbox(L,.5,7,.06),0,0,0).add('paint:#55534f',rbox(L,.04,5.4,.01),0,.27,0);for(const s of [-1,1]){k.add('concrete',rbox(L,.5,.3,.04),0,.5,s*3.3);for(let i=0;i<=L/3;i++)k.add('steel',rbox(.12,.7,.12,.02),-L/2+i*3,1,s*3.3);k.tube('steel',V(-L/2,1.3,s*3.3),V(L/2,1.3,s*3.3),.06);}
  for(const x of [-7,7])k.add('concrete',rbox(1.4,6,6,.15),x,-3,0);for(let i=0;i<L/3;i++)k.add('paint:#ddd6bd',rbox(1.3,.02,.14,.005),-L/2+1.5+i*3,.3,0);
  const g=k.build();g.position.set((x0+x1)/2,y,z);g.rotation.y=angle;return g;
}
export function createRunway(){
  const c=document.createElement('canvas');c.width=1024;c.height=2048;const g=c.getContext('2d'),r=seeded(5),k=1024/120;
  g.fillStyle='#8d8f8c';g.fillRect(0,0,1024,2048);for(let y=0;y<2048;y+=64)for(let x=0;x<1024;x+=64){const t=128+r()*9;g.fillStyle=`rgb(${t},${t},${t-5})`;g.fillRect(x+1,y+1,62,62);}
  g.fillStyle='#3a3c3e';g.fillRect(8*k,0,26*k,2048);g.fillStyle='#4b4d4e';g.fillRect(72*k,0,12*k,2048);for(let i=0;i<5;i++)g.fillRect(34*k,(20+i*46)*k,40*k,8*k);
  g.fillStyle='#e9e6da';for(let y=0;y<2048;y+=90)g.fillRect(20.7*k,y+20,5,46);g.fillRect(9.5*k,0,4,2048);g.fillRect(32.2*k,0,4,2048);for(let i=0;i<8;i++)for(const y of [10,2048-80])g.fillRect((10.6+i*2.8)*k,y,9,70);
  g.strokeStyle='#d0a83c';g.lineWidth=3;g.beginPath();g.moveTo(78*k,0);g.lineTo(78*k,2048);for(let i=0;i<5;i++){g.moveTo(34*k,(24+i*46)*k);g.lineTo(78*k,(24+i*46)*k);}g.stroke();
  for(let i=0;i<300;i++){const x=(12+r()*18)*k,y=r()<.5?r()*500:2048-r()*500;g.fillStyle=`rgba(12,12,12,${.05+r()*.12})`;g.fillRect(x,y,3+r()*5,40+r()*190);}for(let i=0;i<260;i++){const x=r()*1024,y=r()*2048,s=8+r()*40,f=g.createRadialGradient(x,y,0,x,y,s);f.addColorStop(0,`rgba(20,18,16,${r()*.25})`);f.addColorStop(1,'rgba(20,18,16,0)');g.fillStyle=f;g.fillRect(x-s,y-s,2*s,2*s);}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=12;
  const n=tex.concrete().normal,group=new THREE.Group(),m=new THREE.Mesh(new THREE.PlaneGeometry(120,232),new THREE.MeshStandardMaterial({map:t,roughness:.82,normalMap:n,normalScale:new THREE.Vector2(.3,.3)}));
  m.rotation.x=-Math.PI/2;m.position.set(14,.82,0);m.receiveShadow=true;group.add(m);
  const k2=new Kit();for(let i=0;i<30;i++)for(const x of [-39,-11])k2.add('lamp:#ffdf9a',new THREE.SphereGeometry(.12,6,5),x,.95,-112+i*7.7);for(let i=0;i<15;i++)k2.add('lamp:#4c8cff',new THREE.SphereGeometry(.11,6,5),39,.95,-108+i*15.4);group.add(k2.build());return group;
}
