import {createGame,start,step,OXYGEN_WARNING} from './model.mjs?v=reference-profile';
import {drawScene} from './art.mjs?v=reference-profile';
import {sound,setMuted} from './audio.mjs';
import {highScore} from '../high-scores.mjs';

const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const overlay=document.getElementById('overlay'),title=document.getElementById('overlay-title'),copy=document.getElementById('overlay-copy');
const startButton=document.getElementById('start'),pauseButton=document.getElementById('pause'),soundButton=document.getElementById('sound');
const controls={left:false,right:false,up:false,down:false,fire:false};
let game=createGame(),last=performance.now(),muted=false,alarmClock=0,finished=false;
const record=highScore('seaquest-best',n=>document.getElementById('best').textContent=n.toLocaleString());
function preview(){game.divers=[{x:360,y:315,vx:32,bob:0},{x:895,y:455,vx:-35,bob:1}];
  game.enemies=[{type:'shark',x:750,y:355,vx:-100,bob:0},{type:'sub',x:155,y:475,vx:75,bob:0}];
  game.player.y=380;game.cargo=2;drawScene(ctx,game);}
function show(kind){overlay.hidden=false;pauseButton.textContent=kind==='paused'?'Resume':'Pause';
  if(kind==='paused'){title.textContent='Holding position.';copy.textContent='The ocean waits. Take a breath, then dive back in.';startButton.textContent='Resume dive ↗';}
  else if(kind==='gameover'){title.textContent='Dive over.';copy.textContent=`You scored ${game.score.toLocaleString()} points and delivered ${game.completed*6} divers. The sea will be here when you return.`;startButton.textContent='New mission ↗';}
}
function begin(){if(game.phase==='paused'){game.phase='playing';overlay.hidden=true;pauseButton.textContent='Pause';canvas.focus();return;}
  game=createGame();start(game);finished=false;overlay.hidden=true;pauseButton.disabled=false;pauseButton.textContent='Pause';canvas.focus();}
startButton.addEventListener('click',begin);
function togglePause(){if(game.phase==='playing'){game.phase='paused';show('paused');}else if(game.phase==='paused')begin();}
pauseButton.addEventListener('click',togglePause);
soundButton.addEventListener('click',()=>{muted=!muted;setMuted(muted);soundButton.textContent=muted?'Sound off':'Sound on';soundButton.setAttribute('aria-pressed',String(!muted));});
const keys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',Space:'fire'};
window.addEventListener('keydown',e=>{if(keys[e.code]){e.preventDefault();controls[keys[e.code]]=true;}
  else if(e.code==='KeyP'||e.code==='Escape'){e.preventDefault();if(game.phase==='playing'||game.phase==='paused')togglePause();}
  else if(e.code==='Enter' && game.phase!=='playing'){e.preventDefault();begin();}});
window.addEventListener('keyup',e=>{if(keys[e.code]){e.preventDefault();controls[keys[e.code]]=false;}});
window.addEventListener('blur',()=>Object.keys(controls).forEach(k=>controls[k]=false));
for(const button of document.querySelectorAll('[data-control]')){
  const key=button.dataset.control;
  const down=e=>{e.preventDefault();controls[key]=true;button.setPointerCapture?.(e.pointerId);};
  const up=e=>{e.preventDefault();controls[key]=false;};
  button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);
}
function padInput(){const p=navigator.getGamepads?.()[0];if(!p)return {};
  const x=p.axes?.[0]||0,y=p.axes?.[1]||0;
  return {left:x<-.25||p.buttons?.[14]?.pressed,right:x>.25||p.buttons?.[15]?.pressed,
    up:y<-.25||p.buttons?.[12]?.pressed,down:y>.25||p.buttons?.[13]?.pressed,fire:p.buttons?.[0]?.pressed||p.buttons?.[1]?.pressed};}
function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;
  if(game.phase==='playing'){
    const pad=padInput(),input=Object.fromEntries(Object.keys(controls).map(k=>[k,controls[k]||pad[k]]));
    step(game,dt,input);
    for(const event of game.events)sound(event.type);
    alarmClock-=dt;if(game.oxygen<OXYGEN_WARNING&&game.refill===0&&alarmClock<=0){sound('alarm');alarmClock=.5;}
    if(game.score>record.value)record.submit(game.score);
    if(game.phase==='gameover'&&!finished){finished=true;pauseButton.disabled=true;show('gameover');}
  }
  if(game.phase!=='ready')drawScene(ctx,game);
  requestAnimationFrame(frame);
}
preview();requestAnimationFrame(frame);
