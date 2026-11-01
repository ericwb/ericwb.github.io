// node scripts/render-seaquest-cover.mjs /path/to/@napi-rs/canvas/index.js
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {createGame} from '../dist/seaquest/model.mjs';
import {drawScene} from '../dist/seaquest/art.mjs';
const require=createRequire(import.meta.url);
const {createCanvas}=require(process.argv[2]||'@napi-rs/canvas');
const full=createCanvas(1200,720),card=createCanvas(1200,600);
const g=createGame(()=>.45);g.phase='playing';g.time=6;g.player.x=555;g.player.y=340;g.player.dir=1;g.cargo=3;g.score=1250;g.oxygen=.67;
g.divers=[{x:680,y:336,vx:-30,bob:1},{x:230,y:445,vx:30,bob:2}];
g.enemies=[{type:'shark',x:865,y:430,vx:-90,bob:1},{type:'sub',x:120,y:310,vx:70,bob:2}];
g.shots=[{x:795,y:338,vx:670,owner:'player',life:1}];
drawScene(full.getContext('2d'),g);
card.getContext('2d').drawImage(full,0,38,1200,600,0,0,1200,600);
await writeFile(new URL('../dist/seaquest/cover.png',import.meta.url),card.toBuffer('image/png'));
