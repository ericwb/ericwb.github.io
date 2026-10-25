import {extractShareware,validateIwad} from './shareware.mjs';
const $=id=>document.getElementById(id);let selected=null,starting=false;
$('wad').addEventListener('change',async()=>{const file=$('wad').files[0];if(!file)return;try{if(file.size>64*1024*1024)throw new Error('WAD files must be under 64 MB.');const bytes=new Uint8Array(await file.arrayBuffer());validateIwad(bytes);selected={name:file.name,buffer:bytes.buffer};$('status').textContent=`Ready: ${file.name}. Loaded locally; nothing uploaded.`;$('play').textContent='PLAY YOUR DOOM →'}catch(e){selected=null;$('wad').value='';$('play').textContent='PLAY DOOM →';$('status').textContent=e.message}});
$('play').addEventListener('click',async()=>{if(starting)return;starting=true;$('play').disabled=true;$('wad').disabled=true;$('graphics').disabled=true;$('skill').disabled=true;let audio;
try{
 const probe=document.createElement('canvas');if(!probe.getContext('webgl2'))throw new Error('WebGL 2 is required. Enable browser hardware acceleration.');probe.getContext('webgl2').getExtension('WEBGL_lose_context')?.loseContext();
 // Resume sound from the click gesture; i_sound uses this same context.
 audio=new (window.AudioContext||window.webkitAudioContext)();await audio.resume();globalThis.DOOM_AUDIO_CONTEXT=audio;
 globalThis.DOOM_MODERN=$('graphics').value==='modern';
 globalThis.DOOM_ENHANCED=$('graphics').value==='enhanced';
 let wad=selected;if(!wad){$('status').textContent='Loading the original Doom shareware episode…';const r=await fetch('assets/doom19s.zip');if(!r.ok)throw new Error(`Shareware download failed (${r.status}).`);const bytes=await extractShareware(new Uint8Array(await r.arrayBuffer()));validateIwad(bytes);wad={name:'doom1.wad',buffer:bytes.buffer}}
 globalThis.DOOM_IWAD=wad;
 if(globalThis.DOOM_MODERN){const {preloadModern}=await import('./modern.mjs');await preloadModern(text=>$('status').textContent=text);}$('status').textContent='Starting Doom — building textures and loading the original sound…';
 const {set_myargv}=await import('./src/m_argv.js');const args=['','-config',globalThis.DOOM_MODERN?'little-arcade-modern.cfg':'little-arcade.cfg'];if(globalThis.DOOM_MODERN){const names=validateIwad(new Uint8Array(wad.buffer));args.push('-skill',$('skill').value,'-warp',...(names.has('MAP01')?['1']:['1','1']))}set_myargv(args);
 const {D_DoomMain}=await import('./src/d_main.js');await D_DoomMain();$('launcher').hidden=true;$('play').blur();
}catch(e){console.error('Doom startup failed',e);$('status').textContent=`Could not start: ${e.message} Reload this page to retry.`;$('play').textContent='RELOAD TO RETRY';$('play').disabled=false;$('play').onclick=()=>location.reload();starting=true;audio?.close().catch(()=>{});}
});
