// Records the Airwolf arcade cover and carousel clip from the real game in headless Chrome.
//   node scripts/render-airwolf-preview.mjs /path/to/node_modules/playwright-core /tmp/frames
//   ffmpeg -framerate 20 -i /tmp/frames/%04d.jpg -vf scale=1200:600:flags=lanczos -c:v libx264 \
//     -preset slow -crf 25 -pix_fmt yuv420p -movflags +faststart dist/previews/airwolf.mp4
// Needs the arcade served at http://localhost:8000. Three scripted strikes, one on each map,
// seen from a battlefield camera with the player's helicopter out of frame.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)(process.argv[2] || 'playwright-core');
const out = process.argv[3] || 'preview-frames';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 600 }, deviceScaleFactor: 1.6 });
page.on('pageerror', e => { throw e; });
// Swap the live loop for one this script steps; the game itself is not changed.
await page.route('**/airwolf/game.mjs*', async route => {
  const r = await route.fetch(), start = 'brief(1);resize();requestAnimationFrame(frame);';
  const code = await r.text();
  if (!code.includes(start)) throw new Error('game.mjs start line has changed');
  await route.fulfill({ response: r, body: code.replace(start, `brief(1);resize();
    window.rec={load,sim,get s(){return state;},resize,
      tick(dt,cam){
        time+=dt;for(let i=0;i<3;i++)sim.step(state,{},dt/3);events();syncUnits(dt);stepWrecks(dt);syncShots(dt);syncShip(dt);
        ship.visible=rope.visible=hook.visible=false;lamp.intensity=0;
        focus.set(cam.x,cam.y??3,cam.z);zoom=cam.zoom;mapOpen=false;shake*=Math.exp(-dt*5);
        const p=state.player,keep=[p.x,p.z,p.vx,p.vz];aimCamera(1e-9);[p.x,p.z,p.vx,p.vz]=keep;
        fx.step(dt,camera.position);post.look.hurt.value=0;post.render(scene,camera,time);
      }};`) });
});
await page.goto('http://localhost:8000/airwolf/');
await page.waitForFunction(() => window.rec);
await page.addStyleTag({ content: '#game{position:fixed!important;inset:0!important;width:1200px!important;height:600px!important;z-index:99999}' });
const scenes = [
  { level: 1, from: { x: -4, z: -22, zoom: 62 }, to: { x: 8, z: -19, zoom: 56 }, gun: { x: -14, z: 32 }, hits: [.05, .5, .95, 1.4], kind: 'truck',
    setup: () => rec.s.units.filter(u => u.route !== undefined).forEach((u, i) => { u.along = (u.kind === 'tank' ? 247 : 238 - i * 9); }) },
  { level: 2, from: { x: -70, z: 62, zoom: 64 }, to: { x: -76, z: 60, zoom: 54 }, gun: { x: -50, z: 100 }, hits: [.05, .3, .8, 1.05, 1.5], kind: 'radar|aa|sam' },
  { level: 3, from: { x: 44, z: 8, zoom: 74 }, to: { x: 44, z: -6, zoom: 62 }, gun: { x: 8, z: 36 }, hits: [.05, .5, .95, 1.4], kind: 'jet' },
];
const FPS = 20, SECONDS = 2.6, COVER = [0, 1.55];
let n = 0;
for (const [index, scene] of scenes.entries()) {
  await page.evaluate(({ level, from, gun, setup }) => {
    rec.load(level); rec.resize();
    const s = rec.s, p = s.player;
    if (setup) (0, eval)('(' + setup + ')')();
    Object.assign(p, { x: gun.x, z: gun.z, y: 12, safe: 1e9 });
    for (const u of s.units) if (/^(aa|sam|tank|tower)$/.test(u.kind)) u.fire = 99;
    for (let i = 0; i < 16; i++) { Object.assign(p, { x: gun.x, z: gun.z, vx: 0, vz: 0 }); rec.tick(.05, from); }
  }, { ...scene, setup: scene.setup?.toString() });
  for (let f = 0; f < SECONDS * FPS; f++) {
    const jpg = await page.evaluate(({ scene, t, last, span }) => {
      const s = rec.s, p = s.player, k = t / span, mix = (a, b) => a + (b - a) * k;
      Object.assign(p, { x: scene.gun.x, z: scene.gun.z, vx: 0, vz: 0, fuel: 100 });
      for (const at of scene.hits) if (at > last && at <= t) {
        const targets = s.units.filter(u => u.hp > 0 && new RegExp('^(' + scene.kind + ')$').test(u.kind)).sort((a, b) => rec.sim.gap(scene.to, a) - rec.sim.gap(scene.to, b));
        const u = targets[0]; if (!u) continue;
        const y = 26, d = Math.hypot(u.x - p.x, u.z - p.z), q = rec.sim.lead(p, u, 46), v = 46 / Math.hypot(q.x - p.x, q.y - y, q.z - p.z);
        for (const side of [-1, 1]) {
          const r = { id: s.next++, age: 0, life: 3, kind: 'rocket', mine: true, x: p.x + side, y, z: p.z, vx: (q.x - p.x) * v, vy: (q.y - y) * v, vz: (q.z - p.z) * v, power: 12 };
          s.shots.push(r); s.events.push({ type: 'launch', shot: r });
        }
      }
      rec.tick(.05, { x: mix(scene.from.x, scene.to.x), z: mix(scene.from.z, scene.to.z), zoom: mix(scene.from.zoom, scene.to.zoom) });
      return document.getElementById('game').toDataURL('image/jpeg', .95).split(',')[1];
    }, { scene: { ...scene, setup: undefined }, t: (f + 1) / FPS, last: f / FPS, span: SECONDS });
    await writeFile(`${out}/${String(n++).padStart(4, '0')}.jpg`, Buffer.from(jpg, 'base64'));
    if (index === COVER[0] && f === Math.round(COVER[1] * FPS)) await writeFile(`${out}/cover.jpg`, Buffer.from(jpg, 'base64'));
  }
}
await browser.close();
console.log(n + ' frames in ' + out);
