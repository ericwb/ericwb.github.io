// The 3D table: a carved wooden cross seen at an angle, with painted figurines.
// World units are one board step; x runs across the columns, z down the rows.
import * as THREE from '../airwolf/vendor/three.module.js';
import {points, neighbors, row} from './model.mjs';

const px = i => i%7 - 3, pz = i => row(i) - 3;
const TOP = .012;                                  // height of the playing surface
const still = matchMedia('(prefers-reduced-motion: reduce)');
const color = hex => new THREE.Color(hex);

// ---------------------------------------------------------------- geometry
// Merge parts into one vertex-coloured geometry, so each figurine is one draw call.
function sculpt(parts) {
  const position = [], normal = [], tint = [], index = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const [geometry, paint] of parts) {
    const base = position.length/3, p = geometry.attributes.position, q = geometry.attributes.normal;
    for (let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i); n.fromBufferAttribute(q,i);
      position.push(v.x,v.y,v.z); normal.push(n.x,n.y,n.z);
      const c = typeof paint === 'function' ? paint(v,n) : paint;
      tint.push(c.r,c.g,c.b);
    }
    if (geometry.index) for (const i of geometry.index.array) index.push(base+i);
    else for (let i=0;i<p.count;i++) index.push(base+i);
    geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(position,3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normal,3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(tint,3));
  merged.setIndex(index);
  return merged;
}
// A smooth skin over a spine in the y-z plane. Each knot is [y, z, half-width, half-depth].
function skin(knots, {rings=44, sides=22, x=0}={}) {
  const spine = new THREE.CatmullRomCurve3(knots.map(([y,z]) => new THREE.Vector3(0,y,z)), false, 'centripetal');
  const radii = new THREE.CatmullRomCurve3(knots.map(([,,w,d]) => new THREE.Vector3(w,d,0)), false, 'centripetal');
  const position = [], index = [], at = new THREE.Vector3(), t = new THREE.Vector3(), r = new THREE.Vector3();
  for (let i=0;i<=rings;i++) {
    const k = i/rings;
    spine.getPoint(k,at); spine.getTangent(k,t); radii.getPoint(k,r);
    for (let j=0;j<sides;j++) {
      const a = j/sides*Math.PI*2, w = Math.cos(a)*Math.max(.002,r.x), d = Math.sin(a)*Math.max(.002,r.y);
      position.push(x+w, at.y+d*t.z, at.z-d*t.y);
    }
  }
  for (let i=0;i<rings;i++) for (let j=0;j<sides;j++) {
    const a = i*sides+j, b = i*sides+(j+1)%sides;
    index.push(a,b,a+sides, b,b+sides,a+sides);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
const ball = (r, x, y, z, sx=1, sy=1, sz=1, rx=0, rz=0) =>
  new THREE.SphereGeometry(r,20,14).scale(sx,sy,sz).rotateX(rx).rotateZ(rz).translate(x,y,z);
const plinth = (radius, height) => new THREE.LatheGeometry(
  [[0,0],[radius*.96,0],[radius,.015],[radius,height*.55],[radius*.9,height*.8],[radius*.86,height],[0,height]]
    .map(([x,y]) => new THREE.Vector2(x,y)), 40);

function gooseGeometry() {
  const white = color('#fbf7ec'), shade = color('#cfcabb'), orange = color('#e07a24'), ink = color('#1d1a18');
  const parts = [[plinth(.31,.08), color('#b98a4e')]];
  // One continuous skin: tail, belly, breast, neck, head.
  parts.push([skin([[.45,-.43,.012,.01],[.41,-.34,.085,.045],[.355,-.2,.175,.135],[.33,-.02,.215,.185],[.365,.12,.185,.15],
    [.47,.2,.115,.1],[.6,.225,.07,.072],[.72,.2,.058,.06],[.82,.215,.068,.068],[.865,.275,.074,.07],[.85,.335,.055,.05],[.84,.365,.03,.028]],
    {rings:60}), (v,n) => n.y < -.45 && v.y < .5 ? shade : white]);
  for (const side of [-1,1]) {
    parts.push([ball(.1, side*.185,.385,-.07, .5,1.05,2.35, .16,side*-.12), (v) => v.z < -.2 ? shade : white]);
    parts.push([new THREE.CylinderGeometry(.018,.018,.13,8).translate(side*.085,.135,.01), orange]);
    parts.push([ball(.05, side*.085,.085,.05, .9,.3,1.5), orange]);
    parts.push([ball(.0165, side*.064,.882,.295), ink]);
  }
  parts.push([new THREE.ConeGeometry(.043,.15,16).scale(1,1,.75).rotateX(Math.PI/2+.12).translate(0,.832,.41), orange]);
  return sculpt(parts).scale(.94,.88,.94);
}
function foxGeometry() {
  const red = color('#c9531f'), cream = color('#fbe9cd'), dark = color('#2b1c17'), rust = color('#a63f17');
  const parts = [[plinth(.34,.09), color('#4d2b1e')]];
  // Sitting upright: haunches, back and neck, with a cream bib down the front.
  parts.push([skin([[.1,-.16,.06,.05],[.17,-.13,.215,.19],[.33,-.07,.205,.185],[.52,0,.155,.145],[.68,.035,.115,.115],[.8,.04,.09,.09]]),
    (v,n) => n.z > .55 && Math.abs(v.x) < .1 && v.y > .2 ? cream : red]);
  for (const side of [-1,1]) {
    parts.push([ball(.13, side*.15,.2,-.03, .72,1,1.25), red]);
    parts.push([ball(.05, side*.17,.115,.13, .95,.6,1.7), dark]);
    parts.push([new THREE.CylinderGeometry(.052,.036,.36,12).rotateX(-.1).translate(side*.068,.27,.145), v => v.y < .26 ? dark : red]);
    parts.push([ball(.046, side*.068,.11,.185, .9,.55,1.4), dark]);
    // Ears: a dark-tipped cone with a cream hollow.
    const ear = (r,h,z) => new THREE.ConeGeometry(r,h,14).scale(1,1,.5).rotateZ(side*-.24).translate(side*.105,1.075,z);
    parts.push([ear(.072,.22,.03), v => v.y > 1.1 ? dark : rust]);
    parts.push([ear(.043,.15,.058), cream]);
    parts.push([ball(.02, side*.073,.935,.205), dark]);
    parts.push([ball(.0065, side*.07+.005,.944,.222), cream]);
    parts.push([ball(.075, side*.085,.865,.13, 1,.75,.95), cream]);
  }
  // Head and snout.
  parts.push([skin([[.91,-.1,.03,.03],[.92,-.05,.12,.105],[.925,.05,.162,.135],[.91,.15,.125,.105],[.88,.24,.062,.058],[.87,.33,.043,.04],[.868,.37,.02,.02]]),
    (v,n) => n.y < -.15 && v.z > .04 ? cream : red]);
  parts.push([ball(.029, 0,.882,.37), dark]);
  // The brush curls up beside the fox.
  const tail = skin([[.13,-.2,.05,.05],[.14,-.34,.085,.08],[.27,-.46,.115,.105],[.45,-.47,.12,.11],[.6,-.41,.085,.08],[.7,-.36,.01,.01]], {x:0});
  parts.push([tail.rotateY(.55), v => v.y > .53 ? cream : red]);
  return sculpt(parts).scale(1.13,1.13,1.13);
}

// The cross outline with rounded corners, grown outward by `grow`.
function cross(grow, corner) {
  const a = 1+grow, b = 3+grow, shape = new THREE.Shape();
  const outline = [[-a,-b],[a,-b],[a,-a],[b,-a],[b,a],[a,a],[a,b],[-a,b],[-a,a],[-b,a],[-b,-a],[-a,-a]];
  outline.forEach(([x,y],i) => {
    const [ax,ay] = outline[(i+11)%12], [bx,by] = outline[(i+1)%12];
    const r = corner, enter = [x+Math.sign(ax-x)*r, y+Math.sign(ay-y)*r], leave = [x+Math.sign(bx-x)*r, y+Math.sign(by-y)*r];
    if (i) shape.lineTo(...enter); else shape.moveTo(...enter);
    shape.quadraticCurveTo(x,y,...leave);
  });
  shape.closePath();
  return shape;
}

// ---------------------------------------------------------------- textures
const SIZE = 2048, SPAN = 8;
function paintBoard() {
  let seed = 7;
  const random = () => ((seed = (Math.imul(seed,1103515245)+12345) >>> 0) / 4294967296);
  const sheet = () => { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c.getContext('2d'); };
  const ink = sheet(), depth = sheet(), at = n => (n+SPAN/2)/SPAN*SIZE;
  ink.fillStyle = '#d9b17a'; ink.fillRect(0,0,SIZE,SIZE);
  depth.fillStyle = '#fff'; depth.fillRect(0,0,SIZE,SIZE);
  // Long, slightly wandering grain.
  for (let i=0;i<760;i++) {
    const x = random()*SIZE, sway = 8+random()*26, phase = random()*6;
    ink.strokeStyle = random() < .6 ? 'rgba(122,74,32,'+(.04+random()*.13)+')' : 'rgba(255,232,190,'+(.04+random()*.12)+')';
    ink.lineWidth = .8+random()*5;
    ink.beginPath();
    for (let y=-20;y<=SIZE+20;y+=64) ink.lineTo(x+Math.sin(y/540+phase)*sway, y);
    ink.stroke();
  }
  // Grooves: burnt into the colour, cut into the relief.
  const grooves = (g, style, width, shift=0) => {
    g.strokeStyle = style; g.lineWidth = width; g.lineCap = 'round'; g.beginPath();
    for (const i of points) for (const j of neighbors.get(i)) if (j > i) {
      g.moveTo(at(px(i)),at(pz(i))+shift); g.lineTo(at(px(j)),at(pz(j))+shift);
    }
    g.stroke();
  };
  grooves(ink,'rgba(255,236,200,.55)',9,5);
  grooves(ink,'#5b3517',9);
  grooves(depth,'#555',13);
  for (const i of points) {
    const cx = at(px(i)), cy = at(pz(i));
    const cup = ink.createRadialGradient(cx,cy-10,4,cx,cy,34);
    cup.addColorStop(0,'#3a200e'); cup.addColorStop(.72,'#6a4220'); cup.addColorStop(1,'#99683a');
    ink.fillStyle = 'rgba(255,236,200,.6)'; ink.beginPath(); ink.arc(cx,cy+5,34,0,7); ink.fill();
    ink.fillStyle = cup; ink.beginPath(); ink.arc(cx,cy,33,0,7); ink.fill();
    const bowl = depth.createRadialGradient(cx,cy,2,cx,cy,34);
    bowl.addColorStop(0,'#111'); bowl.addColorStop(1,'#fff');
    depth.fillStyle = bowl; depth.beginPath(); depth.arc(cx,cy,34,0,7); depth.fill();
  }
  const map = new THREE.CanvasTexture(ink.canvas), bump = new THREE.CanvasTexture(depth.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = bump.anisotropy = 8;
  return {map, bump};
}

// ---------------------------------------------------------------- scene
export function createScene(canvas, {manual=false, margin=.97}={}) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true, preserveDrawingBuffer:manual});
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27,1,1,60);

  // A small studio of glowing panels gives the varnish something to reflect.
  const studio = new THREE.Scene();
  studio.background = color('#2c3a33');
  for (const [x,y,z,w,h,glow] of [[-5,7,-3,6,4,7],[6,5,2,4,5,3],[0,8,5,8,2,2.5]]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({color:color('#fff0d8').multiplyScalar(glow), side:THREE.DoubleSide}));
    panel.position.set(x,y,z); panel.lookAt(0,0,0); studio.add(panel);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio,.04).texture;
  scene.environmentIntensity = .55;
  pmrem.dispose();

  const sun = new THREE.DirectionalLight('#fff1d6',2.7);
  sun.position.set(-4.6,8.5,-2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-5.4,right:5.4,top:5.4,bottom:-5.4,near:1,far:22});
  sun.shadow.radius = 4; sun.shadow.normalBias = .035; sun.shadow.bias = -.0012;
  const fill = new THREE.DirectionalLight('#ffe3bd',1.0);
  fill.position.set(3,4,8);
  scene.add(sun, fill, new THREE.HemisphereLight('#f4f1e2','#3a4a3c',.7));

  // Walnut body, maple playing surface, and a shadow on the table below.
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(cross(.68,.2),{depth:.34,bevelEnabled:true,bevelThickness:.08,bevelSize:.08,bevelSegments:5,curveSegments:8}),
    new THREE.MeshPhysicalMaterial({color:'#5a3019',roughness:.45,clearcoat:.5,clearcoatRoughness:.35}));
  body.rotation.x = -Math.PI/2; body.position.y = -.42;
  const {map, bump} = paintBoard();
  const face = new THREE.ShapeGeometry(cross(.54,.14),8), uv = face.attributes.uv, flat = face.attributes.position;
  for (let i=0;i<uv.count;i++) uv.setXY(i, flat.getX(i)/SPAN+.5, flat.getY(i)/SPAN+.5);
  const surface = new THREE.Mesh(face, new THREE.MeshPhysicalMaterial({map,bumpMap:bump,bumpScale:3,roughness:.5,clearcoat:.35,clearcoatRoughness:.4}));
  surface.rotation.x = -Math.PI/2; surface.position.y = TOP;
  const table = new THREE.Mesh(new THREE.PlaneGeometry(30,30), new THREE.ShadowMaterial({opacity:.42}));
  table.rotation.x = -Math.PI/2; table.position.y = -.5;
  for (const mesh of [body,surface,table]) mesh.receiveShadow = true;
  body.castShadow = true;
  scene.add(table, body, surface);

  const paint = new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.48,clearcoat:.4,clearcoatRoughness:.3});
  const shapes = {fox:foxGeometry(), goose:gooseGeometry()};
  const figure = kind => {
    const mesh = new THREE.Mesh(shapes[kind], paint);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const glow = (inner, outer, hex, opacity=1) => {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(inner,outer,48), new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity,depthWrite:false,toneMapped:false}));
    mesh.rotation.x = -Math.PI/2; mesh.position.y = TOP+.008; mesh.visible = false;
    scene.add(mesh);
    return mesh;
  };
  const chosen = glow(.345,.43,'#ffd05c'), hover = glow(.345,.4,'#fff4cf',.75);
  const marks = new Map(points.map(i => {
    const group = [glow(.2,.3,'#1f8f63'), glow(0,.13,'#1f8f63',.95)];
    for (const mesh of group) { mesh.position.x = px(i); mesh.position.z = pz(i); }
    return [i,group];
  }));

  // -------------------------------------------------------------- motion
  let fox = null, flock = new Map(), tweens = [], last = 0, frame = 0, now = 0, lifted = null;
  const ease = k => k*k*(3-2*k);
  function request() { if (!manual && !frame) frame = requestAnimationFrame(tick); }
  function tick(time) {
    frame = 0;
    now += last ? Math.min(50,time-last) : 16;
    last = time;
    draw();
    if (tweens.length) request(); else last = 0;
  }
  function draw() {
    const running = tweens;
    tweens = [];
    for (const tween of running) {
      const k = Math.max(0,Math.min(1,(now-tween.start)/tween.length));
      tween.apply(k);
      if (k < 1) tweens.push(tween); else tween.done?.();
    }
    renderer.render(scene,camera);
  }
  function animate(length, apply, done, delay=0) { tweens.push({start:now+delay,length:still.matches && !manual ? 1 : length,apply,done}); request(); }
  function settle() {
    for (const tween of tweens) { tween.apply(1); tween.done?.(); }
    tweens = [];
  }
  const facing = (from, to) => Math.atan2(px(to)-px(from), pz(to)-pz(from));
  function turn(mesh, yaw, length=260) {
    const from = mesh.rotation.y, by = Math.atan2(Math.sin(yaw-from),Math.cos(yaw-from));
    if (Math.abs(by) > .01) animate(length, k => { mesh.rotation.y = from+by*ease(k); });
  }
  function hop(mesh, to, height, length) {
    const x = mesh.position.x, y = mesh.position.y, z = mesh.position.z;
    animate(length, k => {
      const e = ease(k), lean = Math.sin(Math.PI*k);
      mesh.position.set(x+(px(to)-x)*e, TOP+(y-TOP)*(1-e)+height*4*k*(1-k), z+(pz(to)-z)*e);
      mesh.scale.y = 1+.09*lean-(k > .86 ? .1*Math.sin((k-.86)/.14*Math.PI) : 0);
    }, () => { mesh.scale.y = 1; });
  }
  function knockOff(mesh, away, delay) {
    const {x,z} = mesh.position, side = px(away)+x*.5 >= 0 ? 1 : -1;
    animate(620, k => {
      mesh.position.set(x+side*3.4*k, TOP+3.6*k*(1-k)*1.5-.6*k*k, z+.9*k);
      mesh.rotation.z = -side*5.5*k;
      mesh.scale.setScalar(1-.75*Math.max(0,(k-.55)/.45));
    }, () => scene.remove(mesh), delay);
  }

  // Foxes watch the nearest goose; geese watch the fox.
  function watch(state) {
    for (const [i,mesh] of flock) turn(mesh,facing(i,state.fox));
    const near = [...flock.keys()].sort((a,b) => Math.hypot(px(a)-px(state.fox),pz(a)-pz(state.fox))-Math.hypot(px(b)-px(state.fox),pz(b)-pz(state.fox)))[0];
    if (near === undefined) return;
    // Keep its face toward the player's side of the table, even when it looks back.
    turn(fox, Math.max(-1.25,Math.min(1.25,facing(state.fox,near))));
  }
  function show(state, {move=null, selected=null, targets=[]}={}) {
    den = state.fox;
    if (move) {
      settle();
      const mesh = move.from === state.fox || !flock.has(move.from) ? fox : flock.get(move.from);
      if (mesh === fox) {
        const leap = move.capture !== undefined;
        hop(fox,move.to,leap ? .85 : .3,leap ? 460 : 330);
        if (leap) { knockOff(flock.get(move.capture),move.to,170); flock.delete(move.capture); }
      } else {
        flock.delete(move.from); flock.set(move.to,mesh);
        hop(mesh,move.to,.28,330);
      }
      watch(state);
    } else if (!fox || state.fresh) {
      settle();
      if (fox) for (const mesh of [fox,...flock.values()]) scene.remove(mesh);
      fox = figure('fox');
      fox.position.set(px(state.fox),TOP,pz(state.fox));
      flock = new Map(state.geese.map(i => {
        const mesh = figure('goose');
        mesh.position.set(px(i),TOP,pz(i)); mesh.rotation.y = facing(i,state.fox);
        return [i,mesh];
      }));
      lifted = null;
    }
    const pick = selected === null ? null : selected === state.fox ? fox : flock.get(selected);
    if (pick !== lifted) {
      if (lifted?.parent && !move) { const mesh = lifted, y = mesh.position.y; animate(120, k => { mesh.position.y = y+(TOP-y)*k; }); }
      if (pick && !move) animate(140, k => { pick.position.y = TOP+.13*ease(k); });
      lifted = pick;
    }
    chosen.visible = selected !== null;
    if (chosen.visible) { chosen.position.x = px(selected); chosen.position.z = pz(selected); }
    for (const [i,group] of marks) for (const mesh of group) mesh.visible = targets.includes(i);
    request();
  }

  // -------------------------------------------------------------- view
  // Pull the camera back until the whole board, with pieces standing on it, fits.
  const ANGLE = 50*Math.PI/180, corners = [];
  for (const [x,z] of [[1.76,3.76],[3.76,1.76]]) for (const a of [-1,1]) for (const b of [-1,1])
    for (const y of [-.5,.05]) corners.push(new THREE.Vector3(a*x,y,b*z));
  for (const x of [-1,1]) corners.push(new THREE.Vector3(x,1.42,-3));
  const probe = new THREE.Vector3();
  function resize(width, height, ratio=Math.min(2,devicePixelRatio||1)) {
    if (!width || !height) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    let near = 4, far = 50, top = 0, bottom = 0;
    for (let i=0;i<26;i++) {
      const d = (near+far)/2;
      camera.clearViewOffset();
      camera.position.set(0,Math.sin(ANGLE)*d,Math.cos(ANGLE)*d);
      camera.lookAt(0,0,0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      let wide = 0; top = -9; bottom = 9;
      for (const c of corners) { probe.copy(c).project(camera); wide = Math.max(wide,Math.abs(probe.x)); top = Math.max(top,probe.y); bottom = Math.min(bottom,probe.y); }
      if (wide <= margin && (top-bottom)/2 <= margin) far = d; else near = d;
    }
    camera.setViewOffset(width,height,0,-(top+bottom)/2*height/2,width,height);
    camera.updateMatrixWorld();
    draw();
  }
  // Where a point lands in the picture, as fractions of its width and height.
  function locate(i) {
    probe.set(px(i),TOP,pz(i)).project(camera);
    const x = (probe.x+1)/2, y = (1-probe.y)/2;
    probe.set(px(i)+.5,TOP,pz(i)).project(camera);
    return {x, y, radius:(probe.x+1)/2-x};
  }
  // Points under the pointer, best match first: a figurine actually touched, then the hole
  // itself, then near misses. Heads rise in front of the holes behind them.
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0,1,0),-TOP);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(.27,.36,.95,16).translate(0,.47,0), new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  let den = null;                                  // the fox's point
  function pick(clientX, clientY) {
    const box = canvas.getBoundingClientRect(), touched = [], near = [];
    ray.setFromCamera(new THREE.Vector2((clientX-box.left)/box.width*2-1,1-(clientY-box.top)/box.height*2),camera);
    for (const [i,mesh] of [...flock,...(fox ? [[den,fox]] : [])]) {
      tube.position.set(px(i),TOP,pz(i)); tube.updateMatrixWorld();
      const close = ray.intersectObject(tube)[0], hit = ray.intersectObject(mesh)[0];
      if (hit) touched.push([hit.distance,i]); else if (close) near.push([close.distance,i]);
    }
    const order = list => list.sort((a,b) => a[0]-b[0]).map(f => f[1]);
    const spot = ray.ray.intersectPlane(ground,new THREE.Vector3());
    const hole = spot ? points.filter(p => Math.hypot(px(p)-spot.x,pz(p)-spot.z) < .5) : [];
    return [...new Set([...order(touched),...hole,...order(near)])];
  }
  function point(i) {
    const visible = i !== null;
    if (visible === hover.visible && (!visible || (hover.position.x === px(i) && hover.position.z === pz(i)))) return;
    hover.visible = visible;
    if (visible) { hover.position.x = px(i); hover.position.z = pz(i); }
    request();
  }
  canvas.addEventListener('webglcontextrestored', request);
  return {show, resize, locate, pick, point, step(ms) { now += ms; draw(); }};
}
