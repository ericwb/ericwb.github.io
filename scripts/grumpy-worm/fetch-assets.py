"""Download the CC0 photoscans used by the Grumpy Worm art: fetch-assets.py DIR (then set GW_ASSETS=DIR)."""
import subprocess,os,json,sys,zipfile
from concurrent.futures import ThreadPoolExecutor as T
UA="asset-fetch/1.0";R=os.path.abspath(sys.argv[1])
def get(u,p):
    if os.path.exists(p) and os.path.getsize(p)>0: return
    os.makedirs(os.path.dirname(p),exist_ok=True)
    r=subprocess.run(['curl','-sfL','--retry','3','-A',UA,u,'-o',p])
    if r.returncode: print('FAIL',u)
def files(i):
    return json.loads(subprocess.run(['curl','-sf','-A',UA,'https://api.polyhaven.com/files/'+i],capture_output=True).stdout)
jobs=[]
models="fern_02 grass_medium_01 grass_medium_02 moss_01 rock_moss_set_01 rock_moss_set_02 dead_tree_trunk dead_tree_trunk_02 shrub_sorrel_01 dandelion_01 celandine_01 bark_debris_01 dry_branches_medium_01".split()
def safe(base,k):
    p=os.path.normpath(os.path.join(base,k)); assert p.startswith(base+os.sep),k; return p
for m in models:
    f=files(m); g=f['gltf']['2k']['gltf']; b=f'{R}/m/{m}'
    jobs.append((g['url'],f'{b}/{m}.gltf'))
    for k,v in g['include'].items(): jobs.append((v['url'],safe(b,k)))
for h in ['forest_slope','autumn_forest_04','misty_pines']:
    f=files(h); jobs.append((f['hdri']['2k']['hdr']['url'],f'{R}/h/{h}.hdr')); jobs.append((f['tonemapped']['url'],f'{R}/h/{h}_tm.jpg'))
for t in ['forrest_ground_01','brown_mud_leaves_01','excavated_soil_wall','mud_forest','leaves_forest_ground']:
    f=files(t)
    for k,n in (('Diffuse','diff'),('nor_gl','nor'),('Rough','rough'),('Displacement','disp')):
        if k in f: jobs.append((f[k]['2k']['jpg']['url'],f'{R}/t/{t}_{n}.jpg'))
for l in ['011','012','021','027','028','030']:
    jobs.append((f'https://ambientcg.com/get?file=LeafSet{l}_1K-JPG.zip',f'{R}/l/{l}.zip'))
# the glTF exports lose the leaf masks, so fetch them separately
for m in 'fern_02 grass_medium_01 grass_medium_02 moss_01 shrub_sorrel_01 dandelion_01 celandine_01'.split():
    u=files(m)['Alpha']['2k']; jobs.append(((u.get('png') or u['jpg'])['url'],f'{R}/m/{m}/alpha'+('.png' if 'png' in u else '.jpg')))
list(T(10).map(lambda j:get(*j),jobs))
for l in os.listdir(R+'/l'):
    if l.endswith('.zip'):
        try:
            z=zipfile.ZipFile(f'{R}/l/{l}'); d=f'{R}/l/{l[:-4]}'
            for n in z.namelist():
                if n.endswith('.jpg'): os.makedirs(d,exist_ok=True); open(d+'/'+os.path.basename(n),'wb').write(z.read(n))
        except Exception as e: print(l,e)
