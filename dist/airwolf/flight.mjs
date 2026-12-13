import * as THREE from './vendor/three.module.js';
import { toWorld, groundHeight } from './scene.mjs?v=valley-rush';

const clamp = THREE.MathUtils.clamp;
const damp = THREE.MathUtils.damp;
const axis = (keys, plus, minus) => Number(plus.some(k => keys.has(k))) - Number(minus.some(k => keys.has(k)));

export function fly(p, keys, dt, clock) {
  const thrust = axis(keys, ['KeyW','ArrowUp'], ['KeyS','ArrowDown']);
  const turn = axis(keys, ['KeyD','ArrowRight'], ['KeyA','ArrowLeft']);
  const slide = axis(keys, ['KeyE'], ['KeyQ']);
  const lift = axis(keys, ['KeyR','PageUp'], ['KeyF','PageDown']);
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
  // Short taps make small course corrections. Release arrests yaw immediately.
  p.turnTime = turn && turn === p.lastTurn ? p.turnTime + dt : 0;
  p.lastTurn = turn;
  p.yaw += turn * dt * (1.12 + Math.min(1, p.turnTime * 3) * 1.64);
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
  // A short coast into hover keeps the winch controllable even after a sprint.
  const ahead = thrust * (thrust < 0 ? 11 : boost ? 30 : 18);
  const lateral = slide * (boost ? 18 : 12);
  const limit = Math.max(Math.abs(ahead),Math.abs(lateral),1);
  const scale = limit/Math.max(limit,Math.hypot(ahead,lateral));
  const response = thrust || slide ? 8 : 12;
  p.vLane = damp(p.vLane, (ahead*sin + lateral*cos)*scale, response, dt);
  p.vProgress = damp(p.vProgress, (ahead*cos - lateral*sin)*scale, response, dt);
  p.lane = clamp(p.lane + p.vLane*dt, -17, 17);
  p.progress = clamp(p.progress + p.vProgress*dt, -7, 162);
  if(Math.abs(p.lane)===17)p.vLane=0;
  if(p.progress===-7 || p.progress===162)p.vProgress=0;
  p.altitude = clamp(p.altitude + lift*dt*6.5, 1.6, 8);
  p.lift=lift;
  const along=p.vLane*sin+p.vProgress*cos;
  const speed=Math.hypot(p.vLane,p.vProgress);
  p.bank = damp(p.bank, -turn*(.09+.28*Math.min(1,speed/18))-.21*slide, 8, dt);
  const pitch=clamp(-along*.006+(along-ahead)*.006,-.21,.15);
  p.pitch=damp(p.pitch??0,pitch,9,dt);
  const {group,rotor,tailRotor} = p.visual;
  group.rotation.set(p.pitch, Math.PI/4 - p.yaw, p.bank, 'YXZ');
  const ground = groundHeight(p.lane,p.progress);
  group.position.copy(toWorld(p.lane,p.progress,ground+p.altitude+.052*Math.sin(clock*4)));
  rotor.rotation.y += dt*(29+speed*.09+lift*.75);
  tailRotor.rotation.x += dt*40;
}

// Distances are in the game's world units. Both the sight and the projectiles
// use the same heading and gravity, independently of any objects in the scene.
export function forward(p) {
  return toWorld(Math.sin(p.yaw),Math.cos(p.yaw));
}
const speed = 50;
const gravity = 4;
export function sightPoint(p, range) {
  const point = p.visual.group.position.clone().addScaledVector(forward(p), range);
  point.y -= .25 + gravity * .5 * ((range-1.8)/speed)**2;
  return point;
}

const tracerGeometry = new THREE.CylinderGeometry(.031,.061,1.65,6);
const tracerMaterial = new THREE.MeshBasicMaterial({color:0xffdd81,toneMapped:false});
const flashGeometry = new THREE.OctahedronGeometry(.25);
const flashMaterial = new THREE.MeshBasicMaterial({color:0xfff2b2,toneMapped:false});
const up = new THREE.Vector3(0,1,0);

export function launchRound(scene, player, side) {
  const heading = forward(player);
  const pos = sightPoint(player,1.8);
  const right = toWorld(Math.cos(player.yaw),-Math.sin(player.yaw));
  pos.addScaledVector(right,1.19*side);
  const flash = new THREE.Mesh(flashGeometry,flashMaterial);
  flash.position.copy(pos);
  flash.scale.set(.88,2.75,.88);
  flash.quaternion.setFromUnitVectors(up,heading);
  const mesh = new THREE.Mesh(tracerGeometry,tracerMaterial);
  mesh.position.copy(pos);
  mesh.quaternion.copy(flash.quaternion);
  scene.add(mesh,flash);
  return {mesh,flash,age:0,velocity:heading.multiplyScalar(speed)};
}

export function stepRound(round, dt, targets, onHit, onDust) {
  const pos = round.mesh.position;
  const previous = pos.clone();
  round.age += dt;
  round.flash.visible = round.age < .061;
  round.velocity.y -= gravity*dt;
  pos.addScaledVector(round.velocity,dt);
  // Test the segment swept this frame so shots cannot tunnel through a target.
  const segment = new THREE.Line3(previous,pos);
  const hit = new THREE.Vector3();
  let closest = 2, victim;
  for (const target of targets) {
    if (target.hp<=0) continue;
    const center = target.group.position;
    const t = segment.closestPointToPointParameter(center,true);
    if (t>=closest) continue;
    segment.at(t,hit);
    if (Math.hypot(hit.x-center.x,hit.z-center.z)>target.radius) continue;
    const height = hit.y-center.y;
    if (height<target.bottom || height>target.top) continue;
    closest=t;
    victim=target;
  }
  if (victim) {
    onHit(victim,segment.at(closest,hit));
    return false;
  }
  const lane=(pos.x-pos.z)*Math.SQRT1_2;
  const progress=-(pos.x+pos.z)*Math.SQRT1_2;
  if (pos.y<=groundHeight(lane,progress)+.1) {
    onDust(pos);
    return false;
  }
  return round.age<.52;
}

let noise;
export function cannonSound(context) {
  if(!context) return;
  const now=context.currentTime;
  if(!noise) {
    noise=context.createBuffer(1,Math.ceil(context.sampleRate*.18),context.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
  }
  const burst=context.createBufferSource();
  burst.buffer=noise;
  burst.playbackRate.value=.93+Math.random()*.12;
  const filter=context.createBiquadFilter();
  filter.type='lowpass';
  filter.frequency.setValueAtTime(6800,now);
  filter.frequency.exponentialRampToValueAtTime(380,now+.105);
  const gain=context.createGain();
  gain.gain.setValueAtTime(.29,now);
  gain.gain.exponentialRampToValueAtTime(.001,now+.15);
  burst.connect(filter).connect(gain).connect(context.destination);
  burst.start(now);
  const thump=context.createOscillator();
  const body=context.createGain();
  thump.frequency.setValueAtTime(164,now);
  thump.frequency.exponentialRampToValueAtTime(52,now+.08);
  body.gain.setValueAtTime(.14,now);
  body.gain.exponentialRampToValueAtTime(.001,now+.11);
  thump.connect(body).connect(context.destination);
  thump.start(now);
  thump.stop(now+.12);
}
