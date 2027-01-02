// The 3D table: a carved walnut star seen at an angle, with glass marbles resting
// in real cups. World units are one hole spacing; x runs right, z toward the player.
import * as THREE from '../airwolf/vendor/three.module.js';
import {holes, corners, neighbors} from './model.mjs';
import {GLASS} from './art.mjs';

const ROW = Math.sqrt(3)/2;
const px = i => holes[i].q + holes[i].r/2, pz = i => holes[i].r*ROW;
const CUP = .215, BALL = .37;
const REST = Math.sqrt(BALL*BALL-CUP*CUP);         // centre height of a marble sitting in its cup
const SUN = new THREE.Vector3(-5.5,10,-3.5);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const color = hex => new THREE.Color(hex);

// ---------------------------------------------------------------- geometry
// Shapes are drawn in x and -z, then laid flat by turning them about x.
function rounded(path, points, cut) {
  const n = points.length;
  for (let k=0;k<n;k++) {
    const p = points[k], toward = q => {
      const t = Math.min(.45,cut(k)/p.distanceTo(q));
      return p.clone().lerp(q,t);
    };
    const a = toward(points[(k+n-1)%n]), b = toward(points[(k+1)%n]);
    if (k) path.lineTo(a.x,a.y); else path.moveTo(a.x,a.y);
    path.quadraticCurveTo(p.x,p.y,b.x,b.y);
  }
  path.closePath();
  return path;
}
// The star whose edges run `margin` outside the outermost rows of holes.
function star(margin, tip, notch, path = new THREE.Shape()) {
  const edge = 4*ROW+margin, points = [];
  for (let k=0;k<12;k++) {
    const far = k%2 ? 2*edge : 2*edge/Math.sqrt(3), a = k*Math.PI/6;
    points.push(new THREE.Vector2(Math.cos(a)*far,Math.sin(a)*far));
  }
  return rounded(path,points,k => k%2 ? tip : notch);
}
const cupPath = i => new THREE.Path().absarc(px(i),-pz(i),CUP,0,Math.PI*2,true);
// The triangle around a corner's ten holes.
function triangle(c, margin) {
  const ids = corners[c], middle = new THREE.Vector2();
  for (const i of ids) middle.add(new THREE.Vector2(px(i),-pz(i)));
  middle.divideScalar(ids.length);
  const ends = ids.map(i => new THREE.Vector2(px(i),-pz(i))).sort((a,b) => b.distanceTo(middle)-a.distanceTo(middle)).slice(0,3);
  ends.sort((a,b) => Math.atan2(a.y-middle.y,a.x-middle.x)-Math.atan2(b.y-middle.y,b.x-middle.x));
  return ends.map(p => p.clone().sub(middle).multiplyScalar(1+2*margin/Math.sqrt(3)).add(middle));
}
const inlayShape = c => {
  const shape = rounded(new THREE.Shape(),triangle(c,.4),() => .3);
  shape.holes = corners[c].map(cupPath);
  return shape;
};
const WIDE = .045;                                 // half-width of a corner's border
function borderShape(c) {
  const shape = rounded(new THREE.Shape(),triangle(c,.4+WIDE),() => .32);
  shape.holes = [rounded(new THREE.Path(),triangle(c,.4-WIDE),() => .28)];
  return shape;
}
function dashShapes(c) {
  const ends = triangle(c,.4), shapes = [];
  ends.forEach((a,k) => {
    const b = ends[(k+1)%3], run = b.clone().sub(a), length = run.length();
    run.normalize();
    const side = new THREE.Vector2(-run.y,run.x).multiplyScalar(WIDE*1.25), count = 9, pitch = (length-.5)/count;
    for (let j=0;j<count;j++) {
      const s = a.clone().addScaledVector(run,.25+pitch*(j+.2)), e = s.clone().addScaledVector(run,pitch*.6);
      shapes.push(new THREE.Shape([s.clone().sub(side),e.clone().sub(side),e.clone().add(side),s.clone().add(side)]));
    }
  });
  return shapes;
}

// ---------------------------------------------------------------- textures
function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  return canvas.getContext('2d');
}
function randomizer(seed) {
  return () => ((seed = (Math.imul(seed,1103515245)+12345) >>> 0) / 4294967296);
}
function texture(ink) {
  const map = new THREE.CanvasTexture(ink.canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
const SPAN = 17;
function woodGrain() {
  const size = 2048, ink = sheet(size,size), random = randomizer(7);
  ink.fillStyle = '#c08a55'; ink.fillRect(0,0,size,size);
  for (let i=0;i<680;i++) {
    const y = random()*size, sway = 8+random()*30, phase = random()*6;
    ink.strokeStyle = random() < .62 ? 'rgba(92,48,18,'+(.04+random()*.15)+')' : 'rgba(255,214,160,'+(.04+random()*.12)+')';
    ink.lineWidth = .8+random()*5;
    ink.beginPath();
    for (let x=-20;x<=size+20;x+=64) ink.lineTo(x,y+Math.sin(x/520+phase)*sway);
    ink.stroke();
  }
  return texture(ink);
}
// Ribbons of lighter and darker glass twisting from pole to pole.
function swirl([base, light, dark], seed) {
  const ink = sheet(512,256), random = randomizer(seed);
  ink.fillStyle = base; ink.fillRect(0,0,512,256);
  ink.filter = 'blur(3px)';
  for (let k=0;k<9;k++) {
    const x = k*57+random()*30, twist = 150+random()*60, wide = 7+random()*20;
    ink.strokeStyle = k%3 === 0 ? light : k%3 === 1 ? dark : base;
    ink.globalAlpha = k%3 === 0 ? .6 : .42; ink.lineWidth = wide;
    for (const shift of [-512,0,512]) {
      ink.beginPath();
      for (let y=-10;y<=266;y+=12) ink.lineTo(x+shift+twist*(y/256)+18*Math.sin(y/40+k),y);
      ink.stroke();
    }
  }
  return texture(ink);
}

// ---------------------------------------------------------------- scene
export function createScene(canvas, {manual=false, margin=.98}={}) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true, preserveDrawingBuffer:manual});
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27,1,4,90);

  // A small studio of glowing panels for the glass and varnish to reflect.
  const studio = new THREE.Scene();
  studio.background = color('#3a2530');
  for (const [x,y,z,w,h,glow] of [[-5,7,-3,4.5,3.5,9],[6,5,2,3,5,3],[0,8,6,8,1.6,2.5]]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({color:color('#fff0dc').multiplyScalar(glow),side:THREE.DoubleSide}));
    panel.position.set(x,y,z); panel.lookAt(0,0,0); studio.add(panel);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio,.02).texture;
  scene.environmentIntensity = .6;
  pmrem.dispose();

  const sun = new THREE.DirectionalLight('#fff1d9',2.7);
  sun.position.copy(SUN);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-9.5,right:9.5,top:9.5,bottom:-9.5,near:1,far:28});
  sun.shadow.radius = 3; sun.shadow.normalBias = .03; sun.shadow.bias = -.001;
  const fill = new THREE.DirectionalLight('#ffdcc2',.9);
  fill.position.set(4,5,9);
  scene.add(sun, fill, new THREE.HemisphereLight('#fff0e4','#4a2c38',.75));

  const lay = (geometry, material, y) => {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.rotation.x = -Math.PI/2; mesh.position.y = y;
    scene.add(mesh);
    return mesh;
  };
  // A raised walnut rim around the playing surface, which is pierced by 121 cups.
  const frame = star(.92,1.15,.5);
  frame.holes = [star(.6,.75,.3,new THREE.Path())];
  const rim = lay(new THREE.ExtrudeGeometry(frame,{depth:.72,bevelEnabled:true,bevelThickness:.08,bevelSize:.07,bevelSegments:5,curveSegments:10}),
    new THREE.MeshPhysicalMaterial({color:'#5c2f19',roughness:.42,clearcoat:.55,clearcoatRoughness:.3}), -.72);
  const face = star(.64,.78,.3);
  face.holes = holes.map((_,i) => cupPath(i));
  const geometry = new THREE.ShapeGeometry(face,12), uv = geometry.attributes.uv, flat = geometry.attributes.position;
  for (let i=0;i<uv.count;i++) uv.setXY(i,flat.getX(i)/SPAN+.5,flat.getY(i)/SPAN+.5);
  const surface = lay(geometry,new THREE.MeshPhysicalMaterial({map:woodGrain(),roughness:.5,clearcoat:.35,clearcoatRoughness:.35}),0);
  const bowls = new THREE.InstancedMesh(new THREE.SphereGeometry(CUP,24,10,0,Math.PI*2,Math.PI/2,Math.PI/2),
    new THREE.MeshStandardMaterial({color:'#6b3c1e',roughness:.75,side:THREE.BackSide}),holes.length);
  const place = new THREE.Matrix4();
  holes.forEach((_,i) => bowls.setMatrixAt(i,place.makeScale(1.01,.8,1.01).setPosition(px(i),0,pz(i))));
  // A light lip where each cup was cut.
  const lips = new THREE.InstancedMesh(new THREE.RingGeometry(CUP,CUP+.03,28).rotateX(-Math.PI/2),
    new THREE.MeshStandardMaterial({color:'#e3b27c',roughness:.5}),holes.length);
  holes.forEach((_,i) => lips.setMatrixAt(i,place.makeTranslation(px(i),.012,pz(i))));
  bowls.frustumCulled = lips.frustumCulled = false;
  scene.add(bowls,lips);
  const table = lay(new THREE.PlaneGeometry(50,50),new THREE.ShadowMaterial({opacity:.45}),-.8);
  for (const mesh of [rim,surface,bowls,lips,table]) mesh.receiveShadow = true;
  rim.castShadow = true;

  // Colored corner inlays, and a border that turns to dashes on the mover's goal.
  const inlays = corners.map((_,c) => {
    const stain = new THREE.MeshPhysicalMaterial({transparent:true,roughness:.45,clearcoat:.4,clearcoatRoughness:.3,depthWrite:false});
    const line = () => new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false});
    const set = {
      fill:lay(new THREE.ShapeGeometry(inlayShape(c),12),stain,.005),
      border:lay(new THREE.ShapeGeometry(borderShape(c),8),line(),.008),
      dashes:lay(new THREE.ShapeGeometry(dashShapes(c)),line(),.01),
    };
    set.fill.receiveShadow = true;
    set.border.renderOrder = set.dashes.renderOrder = 1;
    return set;
  });

  // Glass: light entering from the sun side glows out of the far side.
  const sunDirection = {value:new THREE.Vector3()};
  const ball = new THREE.SphereGeometry(BALL,40,28);
  const glass = GLASS.map((paint,seat) => {
    const material = new THREE.MeshPhysicalMaterial({map:swirl(paint,seat+3),roughness:.08,clearcoat:1,clearcoatRoughness:.03,ior:1.5,envMap:scene.environment,envMapIntensity:1.35});
    material.onBeforeCompile = shader => {
      shader.uniforms.sunDirection = sunDirection;
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {','uniform vec3 sunDirection;\nvoid main() {')
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb*(.02+.42*pow(max(dot(normal,-sunDirection),0.),1.8));`);
    };
    return material;
  });

  const ring = (inner, outer, hex, opacity=1, y=.02) => {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(inner,outer,48).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity,depthWrite:false,toneMapped:false}));
    mesh.position.y = y; mesh.visible = false; mesh.renderOrder = 3;
    scene.add(mesh);
    return mesh;
  };
  const chosen = ring(.36,.45,'#ffe08a'), hover = ring(.36,.42,'#fff4d6',.75);
  const hints = [ring(.37,.47,'#ffe08a',1,.024),ring(.37,.47,'#ffe08a',1,.024)];
  const marks = holes.map((_,i) => {
    const set = [ring(.25,.34,'#fff4d6'),ring(0,.19,'#ffffff',.95)];
    for (const mesh of set) { mesh.position.x = px(i); mesh.position.z = pz(i); }
    return set;
  });
  const at = (mesh, i) => { mesh.visible = i !== null && i !== undefined && i >= 0; if (mesh.visible) { mesh.position.x = px(i); mesh.position.z = pz(i); } };
  const DOTS = 400, trail = new THREE.InstancedMesh(new THREE.CircleGeometry(.05,14).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({transparent:true,opacity:.85,depthWrite:false,toneMapped:false}),DOTS);
  trail.frustumCulled = false; trail.count = 0; trail.renderOrder = 2;
  scene.add(trail);

  // -------------------------------------------------------------- motion
  const deep = color('#2a0d10');
  const marbles = new Map();                       // hole -> mesh
  let tweens = [], last = 0, frameId = 0, now = 0, lifted = null;
  const ease = k => k*k*(3-2*k);
  function request() { if (!manual && !frameId) frameId = requestAnimationFrame(tick); }
  function tick(time) {
    frameId = 0;
    now += last ? Math.min(50,time-last) : 16;
    last = time;
    draw();
    if (tweens.length) request(); else last = 0;
  }
  function draw() {
    const running = tweens;
    tweens = [];
    for (const tween of running) {
      const k = Math.min(1,(now-tween.start)/tween.length);
      tween.apply(k);
      if (k < 1) tweens.push(tween); else tween.done?.();
    }
    sunDirection.value.copy(SUN).normalize().transformDirection(camera.matrixWorldInverse);
    renderer.render(scene,camera);
  }
  function animate(length, apply, done) { tweens.push({start:now,length:still.matches && !manual ? 1 : length,apply,done}); request(); }

  function create(seat, i) {
    const mesh = new THREE.Mesh(ball,glass[seat]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.seat = seat;
    mesh.rotation.set(i*1.7,i*2.3,i*.9);           // no two swirls line up
    scene.add(mesh);
    return mesh;
  }
  // Match the marbles on the table to the board, reusing any that are in the wrong place.
  function arrange(s) {
    const spare = [];
    for (const [i,mesh] of marbles) if (s.board[i] < 0 || s.seats[s.board[i]] !== mesh.userData.seat) { spare.push(mesh); marbles.delete(i); }
    s.board.forEach((p,i) => {
      if (p < 0 || marbles.has(i)) return;
      const k = spare.findIndex(mesh => mesh.userData.seat === s.seats[p]);
      marbles.set(i,k < 0 ? create(s.seats[p],i) : spare.splice(k,1)[0]);
    });
    for (const mesh of spare) scene.remove(mesh);
    for (const [i,mesh] of marbles) mesh.position.set(px(i),mesh === lifted ? mesh.position.y : REST,pz(i));
  }

  function show(s, {selected=-1, targets=[], hint=null, focus=-1}={}) {
    for (const tween of tweens) tween.done?.();    // a marble still in flight gives way to the real board
    tweens = [];
    arrange(s);
    const pick = marbles.get(selected) ?? null;
    if (pick !== lifted) {
      for (const [mesh,to] of [[lifted,REST],[pick,REST+.17]]) if (mesh) {
        const from = mesh.position.y;
        animate(130,k => { mesh.position.y = from+(to-from)*ease(k); });
      }
      lifted = pick;
    } else if (pick) pick.position.y = REST+.17;

    const home = focus >= 0 ? s.seats[focus] : -1, goal = focus >= 0 ? (home+3)%6 : -1;
    inlays.forEach(({fill,border,dashes},c) => {
      const seated = s.seats.includes(c), tint = seated ? GLASS[c][0] : c === goal ? GLASS[home][0] : '#8a5630';
      fill.material.color.set(tint).lerp(deep,seated || c === goal ? .55 : 0);
      fill.material.opacity = c === home ? .72 : c === goal ? .5 : seated ? .5 : .28;
      border.visible = c !== goal; dashes.visible = c === goal;
      border.material.color.set(seated ? GLASS[c][1] : '#d9a56c');
      border.material.opacity = c === home ? 1 : .5;
      if (c === goal) dashes.material.color.set(GLASS[home][1]);
    });

    at(chosen,hint ? -1 : selected);
    hints.forEach((mesh,k) => at(mesh,hint ? [hint.from,hint.to][k] : -1));
    const glow = GLASS[s.seats[s.turn]][0];
    marks.forEach((set,i) => { for (const mesh of set) mesh.visible = targets.includes(i); set[1].material.color.set(glow); });

    let dots = 0;
    if (s.last) {
      const {path, player} = s.last;
      trail.material.color.set(GLASS[s.seats[player]][1]);
      for (let leg=0;leg<path.length-1;leg++) {
        const a = path[leg], b = path[leg+1], count = neighbors[a].includes(b) ? 4 : 8;
        // Leave out dots that would float over a cup.
        for (let k=1;k<count && dots<DOTS;k++) {
          const t = k/count, x = px(a)+(px(b)-px(a))*t, z = pz(a)+(pz(b)-pz(a))*t;
          if (!holes.some((_,i) => Math.hypot(px(i)-x,pz(i)-z) < CUP+.03)) trail.setMatrixAt(dots++,place.makeTranslation(x,.018,z));
        }
      }
    }
    trail.count = dots; trail.instanceMatrix.needsUpdate = true;
    request();
  }

  // Send one marble along its path: rolling for a step, leaping for each hop.
  // Calls land(leg) as it arrives in each cup; resolves when it stops.
  const axis = new THREE.Vector3(), spin = new THREE.Quaternion();
  function fly(path, jumping, land) {
    const mesh = marbles.get(path[0]), legs = path.length-1;
    if (!mesh) return Promise.resolve();
    const high = mesh.position.y;
    lifted = null;
    marbles.delete(path[0]); marbles.set(path[legs],mesh);
    let arrived = 0, turned = 0;
    return new Promise(done => animate(legs*(jumping ? 310 : 260),k => {
      const leg = Math.min(legs-1,Math.floor(k*legs)), t = k*legs-leg, e = jumping ? t : ease(t);
      const a = path[leg], b = path[leg+1], dx = px(b)-px(a), dz = pz(b)-pz(a);
      const from = leg ? REST : high, arc = jumping ? 3.4*t*(1-t) : .5*t*(1-t);
      mesh.position.set(px(a)+dx*e,from+(REST-from)*t+arc,pz(a)+dz*e);
      const roll = (leg+e)*(jumping ? 3.4 : 1/BALL);
      mesh.quaternion.premultiply(spin.setFromAxisAngle(axis.set(dz,0,-dx).normalize(),roll-turned));
      turned = roll;
      for (const reached = k === 1 ? legs : leg; arrived < reached; arrived++) land?.(arrived);
    },done));
  }

  // -------------------------------------------------------------- view
  // Pull the camera back until the whole star, with marbles on it, fits.
  const ANGLE = 52*Math.PI/180, extent = [], probe = new THREE.Vector3();
  for (const p of star(.99,1.15,.5).getPoints(8)) {
    for (const y of [-.8,.08]) extent.push(new THREE.Vector3(p.x,y,-p.y));
    extent.push(new THREE.Vector3(p.x+.55,-.8,-p.y+.35));   // its shadow on the table
  }
  for (const ids of corners) for (const i of ids) extent.push(new THREE.Vector3(px(i),REST+BALL+.1,pz(i)));
  function resize(width, height, ratio=Math.min(2,devicePixelRatio||1)) {
    if (!width || !height) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    let near = 10, far = 85, top = 0, bottom = 0;
    for (let i=0;i<26;i++) {
      const d = (near+far)/2;
      camera.clearViewOffset();
      camera.position.set(0,Math.sin(ANGLE)*d,Math.cos(ANGLE)*d);
      camera.lookAt(0,0,0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      let wide = 0; top = -9; bottom = 9;
      for (const c of extent) { probe.copy(c).project(camera); wide = Math.max(wide,Math.abs(probe.x)); top = Math.max(top,probe.y); bottom = Math.min(bottom,probe.y); }
      if (wide <= margin && (top-bottom)/2 <= margin) far = d; else near = d;
    }
    camera.setViewOffset(width,height,0,-(top+bottom)/2*height/2,width,height);
    camera.updateMatrixWorld();
    draw();
  }
  // Where a hole lands in the picture, as fractions of its width and height.
  function locate(i) {
    probe.set(px(i),.1,pz(i)).project(camera);
    const x = (probe.x+1)/2, y = (1-probe.y)/2;
    probe.set(px(i)+.46,.1,pz(i)).project(camera);
    return {x, y, radius:(probe.x+1)/2-x};
  }
  // What lies under the pointer, best match first: marbles actually touched, nearest
  // the eye first, then the closest holes.
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0,1,0),0);
  function pick(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((clientX-box.left)/box.width*2-1,1-(clientY-box.top)/box.height*2),camera);
    const touched = [...marbles].filter(([,mesh]) => ray.ray.distanceToPoint(mesh.position) < BALL*1.08)
      .sort((a,b) => a[1].position.distanceTo(camera.position)-b[1].position.distanceTo(camera.position)).map(([i]) => i);
    const spot = ray.ray.intersectPlane(ground,new THREE.Vector3()), gap = i => Math.hypot(px(i)-spot.x,pz(i)-spot.z);
    const close = spot ? holes.map((_,i) => i).filter(i => gap(i) < .55).sort((a,b) => gap(a)-gap(b)) : [];
    return [...new Set([...touched,...close])];
  }
  let pointed = null;
  function point(i) {
    if (i === pointed) return;
    pointed = i;
    at(hover,i);
    request();
  }
  canvas.addEventListener('webglcontextrestored',request);
  return {show, fly, resize, locate, pick, point, step(ms) { now += ms; draw(); }};
}
