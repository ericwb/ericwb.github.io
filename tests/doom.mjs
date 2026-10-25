import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {register} from 'node:module';
import {extractShareware,zipEntry,validateIwad,crc32} from '../dist/doom/shareware.mjs';
import {scale2x,upscaleIndexed} from '../dist/doom/upscale.mjs';
register('./doom-loader.mjs',import.meta.url);
const archive=new Uint8Array(await fs.readFile(new URL('../dist/doom/assets/doom19s.zip',import.meta.url)));
// Native browser-format decompression is used here too, including nested SFX ZIP offsets.
const wad=await extractShareware(archive);assert.equal(wad.length,4196020);assert.equal(createHash('md5').update(wad).digest('hex'),'f0cefca49926d00903cf57551d901abe');
const lumps=validateIwad(wad);for(let n=1;n<=9;n++)assert(lumps.has('E1M'+n));for(const name of ['TITLEPIC','STBAR','STFST00','PISGA0','TROOA1','D_E1M1','DSPISTOL'])assert(lumps.has(name),`Missing original asset ${name}`);assert(!lumps.has('E2M1'));assert(!lumps.has('MAP01'));assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);await assert.rejects(zipEntry(archive,'missing.wad'));await assert.rejects(zipEntry(archive.subarray(0,20),'DOOMS_19.1'));assert.throws(()=>validateIwad(new Uint8Array(12)));const corrupt=wad.slice();new DataView(corrupt.buffer).setUint32(8,wad.length,true);assert.throws(()=>validateIwad(corrupt));
const indices=new Uint8Array([0,1,1,1,1,0,1,0,0]),alphas=new Uint8Array(9).fill(255);const scaled=upscaleIndexed(indices,alphas,3,3,false,true);assert.equal(scaled.w,12);assert.equal(scaled.h,12);assert([...scaled.indices].every(i=>i===0||i===1));assert([...scaled.alphas].every(a=>a===255));assert.equal(scaled.indices[0],0);assert.equal(scaled.indices[143],0);assert.equal(scale2x(new Uint8Array([5]),1,1)[3],5);const transparent=upscaleIndexed(new Uint8Array([17]),new Uint8Array([0]),1,1,false,true);assert([...transparent.alphas].every(a=>a===0));const original=upscaleIndexed(indices,alphas,3,3,false,false);assert.equal(original.w,3);assert.equal(original.indices,indices);
const {W_ParseWadDirectory}=await import('../dist/doom/src/w_wad_logic.js');assert(W_ParseWadDirectory(wad.buffer).valid);const {D_GuessGameModeFromWad}=await import('../dist/doom/src/d_iwad.js');const {GameMode_t}=await import('../dist/doom/src/doomdef.js');assert.equal(D_GuessGameModeFromWad(wad.buffer),GameMode_t.shareware);
const {R_MakeIndexedTexture}=await import('../dist/doom/src/r_shader.js');globalThis.DOOM_ENHANCED=true;let tex=R_MakeIndexedTexture(indices,alphas,3,3);assert.equal(tex.image.width,12);assert.equal(tex.userData.originalWidth,3);assert.equal(tex.clone().userData.originalWidth,3);tex.dispose();globalThis.DOOM_ENHANCED=false;tex=R_MakeIndexedTexture(indices,alphas,3,3);assert.equal(tex.image.width,3);tex.dispose();
const {R_DrawPspritePatch}=await import('../dist/doom/src/r_psprite_projection.js');let draw;R_DrawPspritePatch({drawImage:(...a)=>draw=a},{width:228,height:248},{left:127,top:138,width:57,height:62},0,0,2,2,false);assert.deepEqual(draw.slice(1),[0,0,228,248,254,276,114,124]);console.log('PASS: original shareware integrity, nine original maps/assets, archive and WAD validation, 4x palette/alpha preservation, actual engine texture uploads, original dimensions and weapon projection');

// Retain and run upstream's behavioral regression tests under a small Node adapter.
const cases=[];globalThis.Deno={test:(name,fn)=>cases.push({name,fn}),readFile:async path=>String(path).endsWith('/doom1.wad')?wad:fs.readFile(path),readTextFile:path=>fs.readFile(path,'utf8')};
for(const name of (await fs.readdir(new URL('./doom-upstream/',import.meta.url))).filter(n=>n.endsWith('_test.js')))await import(new URL('./doom-upstream/'+name,import.meta.url));
for(const t of cases){try{await t.fn()}catch(e){throw new Error(t.name+': '+e.message,{cause:e})}}console.log(`PASS: ${cases.length} upstream Doom regression cases (movement, AI, pickups, weapons, menus, saves, lighting, sprites, finale and startup)`);
// Link the complete engine graph, including cyclic/dynamic menu imports.
globalThis.Image=class{set src(_){}};const engine=await import('../dist/doom/src/d_main.js');await import('../dist/doom/src/m_menu.js');assert.equal(typeof engine.D_DoomMain,'function');console.log('PASS: complete Doom engine and menu module graph links successfully');
