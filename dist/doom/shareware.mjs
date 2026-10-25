// Read the original, unchanged id Software distribution archive in the browser.
// Its two DEICE volumes concatenate into a self-extracting ZIP.
export function crc32(bytes){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return (crc^0xffffffff)>>>0}
async function inflate(bytes){const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(stream).arrayBuffer())}
export async function zipEntry(buffer,name,inflateRaw=inflate){
 const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let eocd=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===bytes.length){eocd=i;break}
 if(eocd<0)throw new Error('Invalid shareware ZIP directory');
 const count=v.getUint16(eocd+10,true),cdSize=v.getUint32(eocd+12,true),cdOffset=v.getUint32(eocd+16,true),prefix=eocd-cdSize-cdOffset;let p=cdOffset+prefix;
 if(p<0)throw new Error('Invalid ZIP offsets');
 for(let i=0;i<count;i++){
  if(p+46>bytes.length||v.getUint32(p,true)!==0x02014b50)throw new Error('Invalid ZIP entry');
  const nameLen=v.getUint16(p+28,true),extraLen=v.getUint16(p+30,true),commentLen=v.getUint16(p+32,true),filename=new TextDecoder().decode(bytes.subarray(p+46,p+46+nameLen));
  if(filename.toUpperCase()===name.toUpperCase()){
   const method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),compressed=v.getUint32(p+20,true),size=v.getUint32(p+24,true),local=v.getUint32(p+42,true)+prefix;
   if(v.getUint16(p+8,true)&1||size>64*1024*1024||local<0||local+30>bytes.length||v.getUint32(local,true)!==0x04034b50)throw new Error('Unsupported ZIP entry');
   const start=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true);if(start+compressed>bytes.length)throw new Error('Truncated ZIP data');
   const packed=bytes.subarray(start,start+compressed);const out=method===0?packed.slice():method===8?await inflateRaw(packed):null;
   if(!out||out.length!==size||crc32(out)!==crc)throw new Error('Shareware archive integrity check failed');return out;
  }
  p+=46+nameLen+extraLen+commentLen;
 }
 throw new Error('Missing shareware file: '+name);
}
export async function extractShareware(archive,inflateRaw){const a=await zipEntry(archive,'DOOMS_19.1',inflateRaw),b=await zipEntry(archive,'DOOMS_19.2',inflateRaw),installer=new Uint8Array(a.length+b.length);installer.set(a);installer.set(b,a.length);return zipEntry(installer,'DOOM1.WAD',inflateRaw)}
export function validateIwad(bytes){
 if(bytes.length<12||bytes.length>64*1024*1024||new TextDecoder().decode(bytes.subarray(0,4))!=='IWAD')throw new Error('Choose a Doom IWAD such as DOOM.WAD or DOOM2.WAD.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),count=v.getUint32(4,true),offset=v.getUint32(8,true);if(count<1||count>100000||offset+count*16>bytes.length)throw new Error('The WAD directory is invalid.');
 const names=new Set();for(let i=0;i<count;i++){const p=offset+i*16,start=v.getUint32(p,true),size=v.getUint32(p+4,true);if(start+size>bytes.length)throw new Error('The WAD contains a truncated lump.');names.add(new TextDecoder().decode(bytes.subarray(p+8,p+16)).replace(/\0.*$/,''))}
 if(!names.has('E1M1')&&!names.has('MAP01'))throw new Error('This WAD does not contain Doom levels.');for(const n of ['PLAYPAL','COLORMAP','TEXTURE1','PNAMES'])if(!names.has(n))throw new Error('Incomplete IWAD: missing '+n);return names;
}
