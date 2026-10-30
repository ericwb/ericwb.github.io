process.chdir(require('path').join(__dirname,'..'));
const fs=require('fs'),vm=require('vm'),assert=require('assert');let callback,now=0,depth=0;const events={},nodes={};const gradient={addColorStop(){}};const g=new Proxy({save(){depth++},restore(){depth--},createLinearGradient:()=>gradient},{get:(o,k)=>o[k]||(()=>{})});function node(id){return nodes[id]??={hidden:false,value:id==='difficulty'?'easy':0,textContent:'',dataset:{},getContext:()=>g,focus(){},setAttribute(){},addEventListener(){}}}const b={console,Math,Set,Map,document:{getElementById:node,querySelector:()=>node('game'),querySelectorAll:()=>[],addEventListener:(n,f)=>events[n]=f},window:{addEventListener:(n,f)=>events[n]=f},requestAnimationFrame:f=>callback=f};vm.createContext(b);vm.runInContext(fs.readFileSync('dist/sopwith/original-map.js','utf8'),b);vm.runInContext(fs.readFileSync('dist/sopwith/game.js','utf8'),b);const game=b.window.Sopwith;function step(seconds){for(let i=0;i<Math.ceil(seconds*60);i++){now+=1000/60;callback(now)}}function key(code,down=true){events[down?'keydown':'keyup']({code,target:{tagName:'CANVAS'},preventDefault(){},repeat:false})}
assert.equal(nodes.pause.disabled,true,"Pause must be disabled on the title screen");

{
game.start();assert.equal(nodes.pause.disabled,false,"Starting must enable Pause");let snap=game.snapshot;const home=snap.airfields.find(a=>a.friendly),enemy=snap.airfields.find(a=>!a.friendly),map=b.window.SOPWITH_ORIGINAL_MAP;assert.equal(snap.targets.length,17);assert.equal(snap.worldWidth/1200,3000/320,'Map is compressed horizontally');assert(game.groundHeight(0)<4&&game.groundHeight(snap.worldWidth)<4,'End mountains must reach top of view');assert.equal(snap.airfields.length,4);assert.deepEqual(Array.from(snap.airfields,f=>f.originalSpawnX).sort((a,b)=>a-b),[588,1270,1720,2456]);for(const f of snap.airfields){const source=map.objects.find(o=>o.type==='PLANE'&&o.faction===f.faction);assert.equal(f.spawnX,(source.x+8)*map.scaleX);assert.equal(f.takeoffDir,source.orient?-1:1);assert(f.left<f.spawnX&&f.right>f.spawnX);assert(Math.abs(game.originalGroundHeight(f.left)-game.originalGroundHeight(f.right))<=map.scaleY+0.001)}assert.equal(snap.targets.filter(t=>t.x<home.x).length,7);assert.equal(snap.targets.filter(t=>t.x>home.x).length,10);for(let i=0;i<map.ground.length;i++)assert(Math.abs(game.originalGroundHeight(i*map.scaleX)-(map.baseline-map.ground[i]*map.scaleY))<.0001,'Terrain profile differs at '+i);for(const pad of snap.foundations){assert.equal(pad.structure.y,pad.y);for(let dx=-pad.radius;dx<=pad.radius;dx+=4)assert(Math.abs(game.groundHeight(pad.x+dx)-pad.y)<.0001,'Structure lacks solid level ground')}assert.equal(snap.cows.length,2);for(const cow of snap.cows)assert.equal(cow.homeX,(cow.originalX+8)*map.scaleX);for(const t of [...snap.homeStructures,...snap.targets]){const source=map.objects.find(o=>o.type==='TARGET'&&o.x===t.originalX);assert.equal(t.kind,['hangar','factory','depot','tank'][source.orient]);assert.equal(t.x,(source.x+8)*map.scaleX)}assert.equal([...snap.homeStructures,...snap.targets].filter(t=>t.kind==='hangar').length,5);
step(7.08);let e=game.snapshot.enemies[0];assert(e&&e.ground&&e.airfield&&!e.airfield.friendly&&e.x>e.airfield.left&&e.x<e.airfield.right);step(3);assert(!e.ground&&!e.shotDown&&e.health>0,'Enemy failed to clear its runway and cow');
game.start();let p=game.snapshot.player;Object.assign(p,{health:25,fuel:20,ammo:0,bombs:0});step(3.3);assert(p.health>99&&p.fuel>60&&p.ammo===160&&p.bombs===5);
for(const side of [-1,1]){game.start();p=game.snapshot.player;Object.assign(p,{x:side<0?36:game.snapshot.worldWidth-36,y:-400,vx:side*330,vy:0,a:side<0?Math.PI:0,dir:side,throttle:1,ground:false,invulnerable:20});step(.05);assert(p.destroyed,'Offscreen flight bypassed mountain')}
assert.equal(depth,0);console.log('PASS: original 3,000-point terrain profile, 7 left/10 right targets, original cow locations, four source-defined airfields and target types, enemy takeoff, resupply and mountain boundaries');

}
{
game.start();let snap=game.snapshot,cow=snap.cows[0],p=snap.player;Object.assign(p,{x:cow.x-400,y:220,vx:0,vy:0,a:0,ground:false,throttle:0,invulnerable:20});snap.bullets.push({x:cow.x,y:cow.y-20,vx:0,vy:0,life:1,enemy:false});step(.02);assert(cow.dead);assert.equal(game.snapshot.score,-200);assert.equal(nodes.score.textContent,'-0200');assert.equal(game.snapshot.targets.filter(t=>t.dead).length,0);step(.8);assert.equal(game.snapshot.score,-200,'Cow penalty counted twice');assert(game.snapshot.cows.includes(cow)&&cow.deathAge>.65,'Shot cow must finish collapse and remain on ground');
game.start();cow=game.snapshot.cows[0];p=game.snapshot.player;Object.assign(p,{x:cow.x-60,y:cow.y-25,vx:300,vy:0,a:0,dir:1,ground:false,throttle:1,invulnerable:20});step(.2);assert(cow.dead&&p.destroyed);assert.equal(game.snapshot.lives,4);assert.equal(game.snapshot.score,-200);
game.start();cow=game.snapshot.cows[0];p=game.snapshot.player;Object.assign(p,{x:cow.x-60,y:cow.y-85,vx:300,vy:0,a:0,dir:1,ground:false,throttle:1,invulnerable:20});step(.3);assert(!cow.dead&&p.health===100,'Safe low pass hit cow');
game.start();cow=game.snapshot.cows[0];p=game.snapshot.player;Object.assign(p,{x:cow.x,y:cow.y-180,vx:0,vy:0,a:0,dir:1,ground:false,throttle:0,invulnerable:20});key('KeyB');step(.02);key('KeyB',false);step(1.5);assert(cow.dead);assert.equal(game.snapshot.score,-200);game.start();assert(game.snapshot.cows.every(c=>!c.dead));assert.equal(game.snapshot.score,0);assert.equal(depth,0);console.log('PASS: grazing cows, bullet and bomb penalties, fatal aircraft collision, safe overflight and mission reset');

}

// Bombs must hit the drawn roof/chimneys before reaching the terrain.
for (const offset of [-15,17,32]) {
 node('difficulty').value='practice';game.start();
 const factory=game.snapshot.targets.find(t=>t.kind==='factory');
 const bomb={x:factory.x+offset,y:factory.y-120,vx:0,vy:900,age:1,spin:0};
 game.snapshot.bombs.push(bomb);step(.13);
 assert(bomb.dead&&factory.dead,'Bomb tunneled through factory '+(offset<0?'roof':'chimney'));
 assert(bomb.y<factory.y-35,'Factory impact should occur above the ground');
}
{
 game.start();const factory=game.snapshot.targets.find(t=>t.kind==='factory');
 const bomb={x:factory.x-15,y:factory.y-90,vx:0,vy:0,age:1,spin:0};game.snapshot.bombs.push(bomb);step(.02);
 assert(!bomb.dead&&!factory.dead,'Open sky over the roof should remain clear');
}
{
 game.start();const x=5000,y=game.groundHeight(x)-200;
 const bird=(dx,group=null)=>({x:x+dx,y,vx:0,vy:0,phase:0,life:20,group,dx:0,dy:0});
 const hit=bird(0),near=bird(45),far=bird(350),group={x:x+140,y,vx:0},flockBird=bird(140,group);
 game.snapshot.flocks.push(group);game.snapshot.birds.push(hit,near,far,flockBird);
 const bomb={x,y:y-40,vx:0,vy:700,age:1,spin:0};game.snapshot.bombs.push(bomb);step(.12);
 assert(bomb.dead,'Falling bomb should detonate on a bird');
 assert(!game.snapshot.birds.includes(hit)&&!game.snapshot.birds.includes(near),'Bomb blast should affect nearby birds');
 assert(flockBird.scattered&&!flockBird.group,'Nearby flock should scatter outside the lethal blast');
 assert(game.snapshot.birds.includes(far)&&!far.scattered,'Distant birds should be unaffected');
}
console.log('PASS: swept bomb collisions with factory roofs/chimneys, clear sky, bird hits, blast radius and scattering');
