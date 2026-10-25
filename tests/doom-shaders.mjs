// Compile the actual Three.js chunks plus our injected material code.
// This validates GLSL types; it does not replace a browser/GPU render test.
import assert from 'node:assert/strict';import {createRequire,register}from'node:module';
register('./doom-loader.mjs',import.meta.url);const require=createRequire(import.meta.url),logs=[];const glslang=require('@webgpu/glslang')({print:t=>logs.push(t),printErr:t=>logs.push(t)});const T=await import('../dist/doom/vendor/three.module.js');const {makeModernMaterial}=await import('../dist/doom/modern.mjs');
const indexed=new T.DataTexture(new Uint8Array([4,255]),1,1,T.RGFormat),palette=new Uint8Array(1024).fill(128),material=makeModernMaterial(indexed,{},palette);
function sourceFor(flags,bad=false){let shader={uniforms:{},vertexShader:'void main() {\n#include <uv_vertex>\n#include <color_vertex>\ngl_Position = vec4(uv,0.0,1.0);\n}'};material.onBeforeCompile(shader);let src=shader.vertexShader.replace('uniform float doomUScale;','').replace(/#include <(\w+)>/g,(_,name)=>T.ShaderChunk[name]);if(bad)src=src.replace('vColor.rgb = vec3','vColor = vec3');return `#version 450
${flags.map(f=>'#define '+f).join('\n')}
#define MAP_UV uv
#define BUMPMAP_UV uv
#define EMISSIVEMAP_UV uv
layout(location=0) in vec3 color;
layout(location=1) in vec2 uv;
layout(location=0) out vec4 vColor;
layout(location=1) out vec2 vMapUv;
layout(location=2) out vec2 vBumpMapUv;
layout(location=3) out vec2 vEmissiveMapUv;
layout(set=0,binding=0) uniform Transform { mat3 mapTransform; mat3 bumpMapTransform; mat3 emissiveMapTransform; float doomUScale; };
${src}`}
for(const flags of [['USE_COLOR','USE_MAP'],['USE_COLOR','USE_MAP','USE_BUMPMAP'],['USE_COLOR','USE_MAP','USE_BUMPMAP','USE_EMISSIVEMAP']])assert(glslang.compileGLSL(sourceFor(flags),'vertex').length>0);
// Prove this test catches the previously shipped missing-wall regression.
assert.throws(()=>glslang.compileGLSL(sourceFor(['USE_COLOR','USE_MAP'],true),'vertex'));assert(logs.join('\n').match(/cannot convert|assign|conversion|vec3|3-component/i),'Compiler did not diagnose the old vector-width error');console.log('PASS: actual material injections compile for wall/floor, bump and emissive variants; the previous missing-wall shader is rejected');
