// Palette-preserving Scale2x. Apply twice for 4x edge-directed upscaling.
// The authored colors, alpha mask, texture repeat period, and sprite bounds stay intact.
export function scale2x(input,w,h,wrap=false){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||input.length!==w*h)throw new Error('Invalid upscaler dimensions');
 const out=new input.constructor(w*h*4),width=w*2;
 const at=(x,y)=>input[(wrap?(y+h)%h:Math.max(0,Math.min(h-1,y)))*w+(wrap?(x+w)%w:Math.max(0,Math.min(w-1,x)))];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const b=at(x,y-1),d=at(x-1,y),e=at(x,y),f=at(x+1,y),hh=at(x,y+1),i=y*2*width+x*2;
  if(b!==hh&&d!==f){out[i]=d===b?d:e;out[i+1]=b===f?f:e;out[i+width]=d===hh?d:e;out[i+width+1]=hh===f?f:e}
  else out[i]=out[i+1]=out[i+width]=out[i+width+1]=e;
 }
 return out;
}
export function upscaleIndexed(indices,alphas,w,h,wrap=false,enabled=globalThis.DOOM_ENHANCED!==false){
 if(indices.length!==w*h||alphas.length!==w*h)throw new Error('Invalid indexed image');
 if(!enabled)return {indices,alphas,w,h};
 let packed=new Uint16Array(w*h);for(let i=0;i<packed.length;i++)packed[i]=alphas[i]?(indices[i]|(alphas[i]<<8)):0;
 packed=scale2x(scale2x(packed,w,h,wrap),w*2,h*2,wrap);
 const outIndices=new Uint8Array(packed.length),outAlphas=new Uint8Array(packed.length);
 for(let i=0;i<packed.length;i++){outIndices[i]=packed[i]&255;outAlphas[i]=packed[i]>>>8}
 return {indices:outIndices,alphas:outAlphas,w:w*4,h:h*4};
}
