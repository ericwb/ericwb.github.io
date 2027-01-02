import * as THREE from './vendor/three.module.js';
import { ops, roads, riverX, SIZE, CELLS, WATER, HALF, seeded, smooth, clamp, fbm, roadGap, mix } from './world.mjs?v=theater';
import * as tex from './textures.mjs?v=theater';

const looks=[
  {ground:tex.grass,rock:()=>tex.rock(false),gtint:[.84,1.02,.86],rtint:[1,.98,.93],road:[.15,.147,.142],scale:9},
  {ground:tex.sand,rock:()=>tex.rock(true),gtint:[.98,1,1.02],rtint:[1,1,1],road:[.6,.45,.34],scale:12},
  {ground:tex.grass,rock:()=>tex.rock(false),gtint:[.86,.9,.95],rtint:[.9,.95,1],road:[.17,.175,.18],scale:9}
];
// One painted plan of the map: red = road, green = graded earth, blue = burnt.
function plan(i,grid){
  const n=2048,c=document.createElement('canvas');c.width=c.height=n;
  const g=c.getContext('2d'),k=n/SIZE,X=v=>(v+SIZE/2)*k;
  g.fillStyle='#000';g.fillRect(0,0,n,n);
  g.globalCompositeOperation='lighter';
  const soft=(x,z,r,color)=>{const f=g.createRadialGradient(X(x),X(z),r*k*.45,X(x),X(z),r*k);f.addColorStop(0,color);f.addColorStop(1,'#000');g.fillStyle=f;g.fillRect(X(x-r),X(z-r),2*r*k,2*r*k);};
  for(const u of ops[i].units)if(!/^(crate|pilot|recorder|heli|hut|truck)/.test(u.kind)&&u.route===undefined)soft(u.x,u.z,{hangar:12,prison:14,bunker:16,tankFarm:10,power:12}[u.kind]||7,'#00c800');
  soft(ops[i].home.x,ops[i].home.z,17,'#00d000');
  g.lineJoin=g.lineCap='round';
  for(const [w,color] of [[6.6,'#004000'],[5.9,'#006000'],[4.6,'#ff0000']])for(const line of roads[i]){
    g.strokeStyle=color;g.lineWidth=w*k;g.beginPath();line.forEach((p,n)=>g[n?'lineTo':'moveTo'](X(p[0]),X(p[1])));g.stroke();
  }
  const t=new THREE.CanvasTexture(c);t.flipY=false;t.anisotropy=8;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;
  // Burn marks are painted in during play.
  t.scorch=(x,z,r)=>{
    const f=g.createRadialGradient(X(x),X(z),0,X(x),X(z),r*k);f.addColorStop(0,'rgb(0,0,230)');f.addColorStop(.5,'rgb(0,0,140)');f.addColorStop(1,'#000');
    g.fillStyle=f;g.fillRect(X(x-r),X(z-r),2*r*k,2*r*k);t.needsUpdate=true;
  };
  return t;
}
function groundMaterial(i,control){
  const L=looks[i],a=L.ground(),b=L.rock(),c=tex.gravel();
  const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,metalness:0});
  const u={tA:{value:a.map},tAn:{value:a.normal},tB:{value:b.map},tBn:{value:b.normal},tC:{value:c.map},tCn:{value:c.normal},tPlan:{value:control},
    gTint:{value:new THREE.Vector3(...L.gtint)},rTint:{value:new THREE.Vector3(...L.rtint)},roadTint:{value:new THREE.Vector3(...L.road)}};
  m.defines={ZONE:i,GSCALE:(1/L.scale).toFixed(5)};
  m.customProgramCacheKey=()=>'ground'+i;
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,u);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;varying vec3 vN;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;vN=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vW;varying vec3 vN;
      uniform sampler2D tA,tAn,tB,tBn,tC,tCn,tPlan;uniform vec3 gTint,rTint,roadTint;
      vec3 gN;float gRough;
      vec3 unp(vec4 t){return t.xyz*2.-1.;}`)
    .replace('#include <map_fragment>',`
      vec2 p=vW.xz;vec3 wn=normalize(vN);
      vec4 pl=texture2D(tPlan,p/${SIZE.toFixed(1)}+.5);
      float big=texture2D(tAn,p*.011).a,mid=texture2D(tAn,p*.037+.3).a;
      vec2 q=p*GSCALE,q2=mat2(.8,-.6,.6,.8)*p*GSCALE*.37;
      float blendA=smoothstep(.35,.65,mid);
      vec4 A=mix(texture2D(tA,q),texture2D(tA,q2),.25+.4*blendA);vec3 An=unp(texture2D(tAn,q))+unp(texture2D(tAn,q2))*.6;
      // Rock is projected from three sides so cliffs are not smeared.
      vec3 w=pow(abs(wn),vec3(5.));w/=w.x+w.y+w.z;float rs=.085;
      vec4 B=texture2D(tB,p*rs)*w.y+texture2D(tB,vW.zy*rs)*w.x+texture2D(tB,vW.xy*rs)*w.z;
      vec3 bx=unp(texture2D(tBn,vW.zy*rs)),by=unp(texture2D(tBn,p*rs)),bz=unp(texture2D(tBn,vW.xy*rs));
      vec3 Bn=vec3(0.,bx.y,bx.x)*w.x+vec3(by.x,0.,by.y)*w.y+vec3(bz.x,bz.y,0.)*w.z;
      vec4 C=texture2D(tC,p*.14);vec3 Cn=unp(texture2D(tCn,p*.14));
      float slope=1.-wn.y;
      vec3 ground=A.rgb*gTint;
      #if ZONE==1
        ground*=mix(vec3(.82,.74,.7),vec3(1.1,1.06,1.),big);
        float rocky=smoothstep(.1,.24,slope+(B.g-.35)*.2);
        float band=texture2D(tBn,vec2(.37,vW.y*.085+big*.05)).a;
        B.rgb*=mix(vec3(.72,.6,.55),vec3(1.24,1.16,1.06),smoothstep(.35,.65,band));
      #else
        ground*=mix(vec3(.72,.86,.7),vec3(1.14,1.06,.9),smoothstep(.3,.7,big))*mix(.82,1.16,mid);
        float rocky=smoothstep(.2,.38,slope+(B.g-.35)*.25);
        float bare=smoothstep(.6,.74,mid+(A.g-.3)*.3);ground=mix(ground,C.rgb*vec3(.86,.78,.62),bare*.65);
      #endif
      vec3 col=mix(ground,B.rgb*rTint,rocky);vec3 dn=mix(vec3(An.x,0.,An.y),Bn*1.5,rocky);gRough=.96;
      float dirt=smoothstep(.1,.62,pl.g+(C.g-.35)*.5)*(1.-rocky*.6);
      vec3 earth=C.rgb*(ZONE==1?vec3(1.15,.86,.64):vec3(.95,.88,.76));
      col=mix(col,earth,dirt*.85);dn=mix(dn,vec3(Cn.x,0.,Cn.y),dirt);
      // Shoreline: damp sand, then silt under the water.
      #if ZONE!=1
        float wet=smoothstep(${(WATER+1.5).toFixed(2)},${(WATER+.15).toFixed(2)},vW.y+(mid-.5)*1.1);
        vec3 beach=C.rgb*vec3(1.15,1.02,.8);
        col=mix(col,beach,smoothstep(.0,.5,wet));col*=mix(1.,.5,smoothstep(.55,1.,wet));gRough=mix(gRough,.45,smoothstep(.6,1.,wet));
      #endif
      float rd=smoothstep(.42,.58,pl.r+(C.g-.35)*.16);
      vec3 tar=roadTint*(.42+.5*C.g+.3*mid);
      col=mix(col,tar,rd);dn=mix(dn,vec3(Cn.x,0.,Cn.y)*.35,rd);gRough=mix(gRough,.84,rd);
      float burn=clamp(pl.b*(1.1+A.g)-.05,0.,1.);col=mix(col,vec3(.018,.016,.015),burn*.92);
      gN=normalize(wn+dn*.62);
      diffuseColor.rgb*=col;`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=gRough;')
    .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
  };
  return m;
}
const waterShader=i=>{
  const r=tex.ripples();
  const m=new THREE.MeshStandardMaterial({color:i===2?0x0b2230:0x24443f,roughness:.1,metalness:.02,transparent:true});
  m.customProgramCacheKey=()=>'water'+i;
  const u=m.userData.u={t:{value:0},tR:{value:r.normal},wash:{value:new THREE.Vector4(0,0,0,0)}};
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,u);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float depth;varying vec2 vP;varying float vD;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position.xz;vD=depth;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vP;varying float vD;uniform float t;uniform sampler2D tR;uniform vec4 wash;')
      .replace('#include <map_fragment>',`
        vec2 flow=${i===2?'vec2(-.5,.12)':'vec2(.1,.75)'}*t;
        vec4 r1=texture2D(tR,(vP-flow)*.09),r2=texture2D(tR,(vP.yx+flow*.6)*.21+.4);
        vec2 rn=(r1.xy+r2.xy-1.);
        vec2 off=vP-wash.xy;float wd=length(off),ring=wash.z*exp(-pow((wd-5.)*.24,2.));
        rn+=normalize(off+.001)*sin(wd*3.4-t*17.)*ring*.55;
        float d=smoothstep(.0,1.9,vD+(r1.a-.5)*.2);
        float foam=smoothstep(.34,.05,vD+(r2.a-.6)*.5)*.55+ring*.3*smoothstep(.5,.95,r2.a);
        diffuseColor.rgb=mix(${i===2?'vec3(.05,.12,.14),vec3(.008,.03,.05)':'vec3(.2,.27,.17),vec3(.03,.09,.085)'},d);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.76,.73),foam);
        diffuseColor.a=max(mix(.16,.93,d),foam);`)
      .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(normalize(vec3(rn.x*.42,1.,rn.y*.42)),0.)).xyz);');
  };
  return m;
};
// Foliage cards get normals pointing out of the crown, so trees shade as volumes.
function cards(list){
  const pos=[],nor=[],uv=[],idx=[],col=[];
  for(const {at,right,up,out,shade=1} of list){
    const b=pos.length/3;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const p=at.clone().addScaledVector(right,u-.5).addScaledVector(up,v);
      const n=out.clone().multiplyScalar(1.1).add(new THREE.Vector3(p.x-at.x,.55,p.z-at.z).multiplyScalar(.5)).normalize();
      pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);uv.push(u,v);col.push(shade,shade,shade);
    }
    idx.push(b,b+1,b+2,b,b+2,b+3);
  }
  const g=new THREE.BufferGeometry();
  for(const [k,a,n] of [['position',pos,3],['normal',nor,3],['uv',uv,2],['color',col,3]])g.setAttribute(k,new THREE.Float32BufferAttribute(a,n));
  g.setIndex(idx);return g;
}
function pine(seed){
  const r=seeded(seed),list=[];
  for(let tier=0;tier<9;tier++){
    const y=.9+tier*.52,len=1.75*(1-tier/10.5),n=8-(tier>>1);
    for(let k=0;k<n;k++){
      const a=(k+r()*.5+tier*.4)*6.283/n,d=new THREE.Vector3(Math.cos(a),0,Math.sin(a)),l=len*(.8+r()*.35);
      const side=new THREE.Vector3(-d.z,(r()-.5)*.5,d.x).multiplyScalar(l*.85);
      list.push({at:new THREE.Vector3(0,y,0),right:side,up:d.clone().multiplyScalar(l).setY(-.16-.2*l+tier*.05),out:d.clone().setY(.5),shade:.62+tier*.05});
    }
  }
  for(let k=0;k<3;k++){const a=k*1.05;list.push({at:new THREE.Vector3(0,4.9,0),right:new THREE.Vector3(Math.cos(a)*.7,0,Math.sin(a)*.7),up:new THREE.Vector3(0,1.25,0),out:new THREE.Vector3(0,1,0)});}
  return cards(list);
}
function bush(seed,round){
  const r=seeded(seed),list=[];
  for(let k=0;k<(round?30:12);k++){
    const a=r()*6.283,e=r()*1.5-.15,d=new THREE.Vector3(Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e)),s=(round?1.25:.9)*(.8+r()*.5),b=r()*6.28;
    const right=new THREE.Vector3(Math.cos(b),(r()-.5)*.8,Math.sin(b)).normalize().multiplyScalar(s),up=new THREE.Vector3().crossVectors(d,right).normalize().multiplyScalar(s);
    list.push({at:d.clone().multiplyScalar(round?1:.45).add(new THREE.Vector3(0,round?2.9:.5,0)).addScaledVector(up,-.5),right,up,out:d,shade:.66+.34*clamp(d.y+.4,0,1)});
  }
  return cards(list);
}
function boulder(seed){
  const g=new THREE.IcosahedronGeometry(1,4),p=g.attributes.position,uv=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=.68+.62*fbm(x*1.3+seed*7+5,z*1.3+y*1.9+5,4);
    const facet=Math.round(n*9)/9*.55+n*.45;
    p.setXYZ(i,x*facet*1.1,y*facet*.76,z*facet);uv.push(x*.9+y*.4,z*.9+y*.6);
  }
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
}

export function createTerrain(i,grid){
  const group=new THREE.Group(),control=plan(i,grid),n=CELLS+1,step=grid.step;
  const pos=new Float32Array(n*n*3),nor=new Float32Array(n*n*3),idx=new Uint32Array(CELLS*CELLS*6);
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){
    const k=(r*n+c)*3,h=(a,b)=>grid.data[clamp(b,0,CELLS)*n+clamp(a,0,CELLS)];
    pos[k]=c*step-SIZE/2;pos[k+1]=h(c,r);pos[k+2]=r*step-SIZE/2;
    const nx=h(c-1,r)-h(c+1,r),nz=h(c,r-1)-h(c,r+1),l=Math.hypot(nx,2*step,nz);
    nor[k]=nx/l;nor[k+1]=2*step/l;nor[k+2]=nz/l;
  }
  // Split into tiles so the camera and shadow passes only draw what they see.
  const shared={position:new THREE.BufferAttribute(pos,3),normal:new THREE.BufferAttribute(nor,3)},mat=groundMaterial(i,control),T=50;
  for(let R=0;R<CELLS;R+=T)for(let C=0;C<CELLS;C+=T){
    const ids=[];for(let r=R;r<R+T;r++)for(let c=C;c<C+T;c++){const a=r*n+c,b=a+n;ids.push(a,b,a+1,a+1,b,b+1);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',shared.position);g.setAttribute('normal',shared.normal);g.setIndex(ids);
    const x=(C+T/2)*step-SIZE/2,z=(R+T/2)*step-SIZE/2;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(x,8,z),T*step*.75+14);
    const m=new THREE.Mesh(g,mat);m.receiveShadow=m.castShadow=true;group.add(m);
  }
  let water=null;
  if(i!==1){
    const g=new THREE.PlaneGeometry(SIZE,SIZE,240,240);g.rotateX(-Math.PI/2);
    const p=g.attributes.position,d=new Float32Array(p.count);for(let k=0;k<p.count;k++)d[k]=WATER-grid.sample(p.getX(k),p.getZ(k));
    g.setAttribute('depth',new THREE.BufferAttribute(d,1));
    water=new THREE.Mesh(g,waterShader(i));water.position.y=WATER;water.receiveShadow=true;group.add(water);
  }
  const random=seeded(300+i),dummy=new THREE.Object3D(),lists={};
  const put=(key,x,z,s,sink=0,tilt=.08)=>{dummy.position.set(x,grid.sample(x,z)-sink,z);dummy.scale.set(s*(.9+random()*.2),s,s*(.9+random()*.2));dummy.rotation.set((random()-.5)*tilt,random()*6.28,(random()-.5)*tilt);dummy.updateMatrix();(lists[key]??=[]).push([dummy.matrix.clone(),.75+random()*.4]);};
  const clear=(x,z,r)=>{
    if(roadGap(i,x,z)<4+r||Math.hypot(x-ops[i].home.x,z-ops[i].home.z)<17)return false;
    return ops[i].units.every(u=>u.route!==undefined||u.kind==='heli'||Math.hypot(u.x-x,u.z-z)>r+({hangar:12,prison:12,bunker:13,tankFarm:8,power:9}[u.kind]||4.5));
  };
  const steep=(x,z)=>Math.hypot(grid.sample(x+1.5,z)-grid.sample(x-1.5,z),grid.sample(x,z+1.5)-grid.sample(x,z-1.5))/3;
  const runway=(x,z)=>i===2&&x>-64&&x<94&&Math.abs(z)<124;
  const span=HALF+34;
  for(let k=0;k<(i===1?5200:9800);k++){
    const x=(random()*2-1)*span,z=(random()*2-1)*span,y=grid.sample(x,z);
    if(y<WATER+.9||runway(x,z))continue;
    const s=steep(x,z),grove=fbm(x*.03+50,z*.03+i*9,3),roll=random();
    if(i===1){
      if(s>.45&&s<1.2&&roll<.55&&clear(x,z,1.5))put('rock'+(k%2),x,z,.35+random()**3*2.2,.15,1.2);
      else if(s<.4&&roll<.05&&clear(x,z,1.5))put('rock'+(k%2),x,z,.25+random()*.6,.1,1.2);
      else if(s<.4&&roll<.3+.3*(grove>.5)&&clear(x,z,1))put('bush',x,z,.5+random()*.7);
      continue;
    }
    if(s>.75){if(roll<.3&&clear(x,z,1.5))put('rock'+(k%2),x,z,.4+random()*1.1,.2,1.2);continue;}
    const wood=smooth(.47,.6,grove)+smooth(HALF-30,HALF+10,Math.max(Math.abs(x),Math.abs(z)))*.5;
    if(roll<wood*(i===2?.45:.62)+.02&&clear(x,z,2))put(grove>.57||random()<.6?'pine'+(k%2):'oak',x,z,.78+random()*.5);
    else if(roll<.4&&clear(x,z,1))put('bush',x,z,.5+random()*.6);
    else if(roll>.975&&clear(x,z,1.5))put('rock'+(k%2),x,z,.3+random()*.7,.1,1.2);
  }
  for(let k=0;k<(i===1?6000:15000);k++){
    const x=(random()*2-1)*(HALF+20),z=(random()*2-1)*(HALF+20);
    if(grid.sample(x,z)<WATER+.8||runway(x,z)||steep(x,z)>.5||fbm(x*.07,z*.07+3,2)<.45||roadGap(i,x,z)<3.4)continue;
    put('tuft',x,z,.5+random()*.55,0,.3);
  }
  const bark=new THREE.MeshStandardMaterial({color:0x4b3c30,roughness:1});
  // Crown normals already point outward, so a card's back must not flip them.
  const leafy=(map,tint)=>{
    const m=new THREE.MeshStandardMaterial({map,color:tint,alphaTest:.42,side:THREE.DoubleSide,roughness:.95,vertexColors:true});
    m.customProgramCacheKey=()=>'leafy';
    m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);');};
    return m;
  };
  const stone=looks[i].rock(),stoneMat=new THREE.MeshStandardMaterial({map:stone.map,normalMap:stone.normal,normalScale:new THREE.Vector2(.9,.9),roughness:.93,color:i===1?0xe8c8b0:0xffffff});
  const trunk=(h,r)=>{const g=new THREE.CylinderGeometry(r*.3,r,h,6);g.translate(0,h/2-.2,0);return g;};
  const pines=leafy(tex.needles(),0xffffff),broad=leafy(tex.leaves(),0xffffff);
  const cross=()=>{const l=[];for(let k=0;k<3;k++){const a=k*1.05;l.push({at:new THREE.Vector3(),right:new THREE.Vector3(Math.cos(a)*1.3,0,Math.sin(a)*1.3),up:new THREE.Vector3(0,1,0),out:new THREE.Vector3(0,1.4,0)});}return cards(l);};
  const kinds={pine0:[[pine(1),pines],[trunk(4.6,.17),bark]],pine1:[[pine(2),pines],[trunk(4.6,.15),bark]],oak:[[bush(3,true),broad],[trunk(2.9,.2),bark]],
    bush:[[bush(5,false),leafy(tex.leaves(),i===1?0xffffff:0xffffff)]],rock0:[[boulder(1),stoneMat]],rock1:[[boulder(2),stoneMat]],
    tuft:[[cross(),leafy(tex.tuft(i===1),0xffffff),false]]};
  const tint=new THREE.Color();
  for(const [key,list] of Object.entries(lists)){
    // Bucket by area for culling.
    const buckets={};
    for(const item of list){const e=item[0].elements;(buckets[Math.floor(e[12]/90)+','+Math.floor(e[14]/90)]??=[]).push(item);}
    for(const items of Object.values(buckets))for(const [geo,material,shadow=true] of kinds[key]){
      const mesh=new THREE.InstancedMesh(geo,material,items.length);
      items.forEach(([m,t],k)=>{mesh.setMatrixAt(k,m);mesh.setColorAt(k,tint.setRGB(t,t*(key==='tuft'?1:.99),t*.96));});
      mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);
    }
  }
  return {group,control,water,step(t,p,low){if(water){water.material.userData.u.t.value=t;water.material.userData.u.wash.value.set(p.x,p.z,low,0);}}};
}
