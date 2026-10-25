"""Package pinned, attributed DHTP / Voxel Doom resources downloaded to a staging folder."""
import gzip,json,pathlib,sys,subprocess
stage=pathlib.Path(sys.argv[1]);out=pathlib.Path(__file__).resolve().parents[1]/'dist/doom/assets/modern';out.mkdir(exist_ok=True)
m=json.loads((stage/'manifest.json').read_text());blob=bytearray()
for name,info in m['models'].items():
 data=(stage/(name+'.kvx')).read_bytes();info['offset']=len(blob);info['length']=len(data);blob.extend(data)
(out/'models.bin.gz').write_bytes(gzip.compress(blob,compresslevel=9,mtime=0))
for name,info in m['textures'].items():
 png=stage/(info['file'].replace('.webp','.png'));subprocess.run(['cwebp','-quiet','-q','92','-m','6',str(png),'-o',str(out/info['file'])],check=True)
(out/'manifest.json').write_text(json.dumps(m,indent=2)+'\n')
print(len(m['textures']),'HD textures,',len(m['models']),'model frames;',round(sum(p.stat().st_size for p in out.iterdir())/1024/1024,1),'MB')
