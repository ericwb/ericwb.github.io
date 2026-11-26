import assert from 'node:assert/strict';
// A minimal Web Audio stand-in that records when sounds start and how they are panned.
let now=0;const starts=[];const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(v){this.value=v}});
function node(kind,extra={}){return {kind,connect(n){this.to=n;n.from=this;return n},...extra}}
class Ctx{constructor(){this.state='running';this.sampleRate=8000;this.destination=node('out')}get currentTime(){return now}resume(){return Promise.resolve()}suspend(){return Promise.resolve()}
 createBuffer(c,n){const d=new Float32Array(n);return {getChannelData:()=>d}}createGain(){return node('gain',{gain:param()})}createBiquadFilter(){return node('filter',{frequency:param(),Q:param()})}
 createStereoPanner(){return node('pan',{pan:param()})}createOscillator(){return node("osc",{frequency:param(),start(){},stop(){}})}
 createBufferSource(){const s=node('src',{start:(at=now)=>{starts.push({at,src:s})}});return s}}
globalThis.window={AudioContext:Ctx};globalThis.Audio=class{};
const {PondAudio}=await import('../dist/fishing-derby/audio.mjs');
const pans=s=>{let n=s;while(n&&n.kind!=='pan')n=n.to;return n?.pan.value};
const audio=new PondAudio();audio.start();
const player=(id,o={})=>({id,fish:null,boot:false,reeling:false,tension:0,y:500,...o}),game=players=>({state:'playing',players});
// Cranking: about 16 ratchet clicks a second, panned to the angler's own pier, with a whirr underneath.
let g=game([player(0,{fish:1,reeling:true}),player(1)]);starts.length=0;for(let i=0;i<120;i++){now=i/60;g.players[0].y-=2;audio.update(g)}
const clicks=starts.filter(s=>!s.src.loop&&s.at<=2);assert(clicks.length>=28&&clicks.length<=38,`ratchet rate ${clicks.length}/2s`);assert(clicks.every(s=>pans(s.src)<0),'left reel pans left');assert.equal(audio.reels[0].whirr.gain.value,.016,'whirr while cranking');
// A running fish pulls line out: the drag buzzes faster than the ratchet, on the right for player 2.
g=game([player(0),player(1,{fish:2})]);starts.length=0;const t0=now;for(let i=1;i<=60;i++){now=t0+i/60;g.players[1].y+=3;audio.update(g)}
const drag=starts.filter(s=>s.at>t0+.05);assert(drag.length>=30,`drag rate ${drag.length}/s`);assert(drag.every(s=>pans(s.src)>0),'right reel pans right');assert.equal(audio.reels[0].whirr.gain.value,0,'whirr stops when the crank stops');
// Silence when idle, paused or muted.
g=game([player(0,{fish:1}),player(1)]);starts.length=0;for(let i=0;i<30;i++){now+=1/60;audio.update(g)}assert.equal(starts.length,0,'no reel sound without cranking or line going out');
g=game([player(0,{fish:1,reeling:true}),player(1)]);g.state='paused';for(let i=0;i<30;i++){now+=1/60;audio.update(g)}assert.equal(starts.length,0,'paused game is silent');
g.state='playing';audio.mute();for(let i=0;i<30;i++){now+=1/60;audio.update(g)}assert.equal(starts.length,0,'muted game is silent');
console.log('PASS: reel ratchet at crank speed, whirr, drag buzz on runs, stereo pan per pier, silence when idle/paused/muted');
