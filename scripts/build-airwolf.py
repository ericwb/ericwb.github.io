"""Build the editable, untextured Airwolf flight model in meters-like game units."""
import json
import math
import struct
from collections import defaultdict
from pathlib import Path

from math import sin, cos, pi

root = Path(__file__).resolve().parents[1]
data = bytearray()
doc = dict(asset=dict(version="2.0", generator="Little Arcade aircraft workshop"),
           scene=0, scenes=[dict(nodes=[0])], nodes=[], meshes=[], materials=[],
           buffers=[], bufferViews=[], accessors=[])
parts = defaultdict(list)

def finish(name, rgb, metallic, roughness):
    doc["materials"].append(dict(name=name, doubleSided=True, pbrMetallicRoughness=dict(
        baseColorFactor=[*rgb, 1], metallicFactor=metallic, roughnessFactor=roughness)))
    return len(doc["materials"])-1

paint = finish("Phantom graphite", (.067,.077,.084), .27,.32)
pearl = finish("Pearl underside", (.74,.76,.72), .18,.36)
glass = finish("Smoked cockpit glazing", (.064,.17,.215), .28,.15)
shadow = finish("Intake interior and seals", (.009,.013,.015), .08,.63)
metal = finish("Titanium", (.32,.34,.35), .55,.33)
blade = finish("Rotor composite", (.031,.039,.043), .16,.46)
stripe = finish("Blade tip marking", (.65,.56,.30), .12,.47)

def node(name, parent=None, **params):
    i=len(doc["nodes"])
    doc["nodes"].append(dict(name=name, **params))
    if parent is not None:
        doc["nodes"][parent].setdefault("children",[]).append(i)
    return i

body=node("Airwolf")
rotor=node("MainRotor",body,translation=[0,1.12,.06])
tail=node("TailRotor",body,translation=[.11,1.12,4.86])

def section(rows,z):
    # Cubic Hermite interpolation through the hand-set fuselage stations.
    j=next((i for i in range(len(rows)-1) if rows[i+1][0]>=z),len(rows)-2)
    p,a,b,q=rows[max(0,j-1)],rows[j],rows[j+1],rows[min(len(rows)-1,j+2)]
    d=b[0]-a[0]; t=(z-a[0])/d
    return [a[k]*(1-3*t*t+2*t**3)+b[k]*(3*t*t-2*t**3)
            +(b[k]-p[k])/(b[0]-p[0])*d*t*(1-t)**2
            +(q[k]-a[k])/(q[0]-a[0])*d*t*t*(t-1) for k in range(1,4)]

def surface(name,rows,material,x=0,parent=body):
    vertices=[]; groups=defaultdict(list); count=48
    zs=[a[0]+(b[0]-a[0])*n/5 for a,b in zip(rows,rows[1:]) for n in range(5)]+[rows[-1][0]]
    cabin_skin = name.startswith("Cabin")
    def stations(angle):
        if not cabin_skin:
            return zs
        y=sin(angle)
        # Connect rings along the raked window frames instead of assigning
        # glass to a rectangular tessellation after the skin is built.
        breaks=[zs[0],-2.86+.84*y,-1.35+.35*y,-1.28+.32*y,
                -.51+.09*y,-.39+.1*y,.45-.2*y,1.5,3.2,zs[-1]]
        return [a+(b-a)*i/6 for a,b in zip(breaks,breaks[1:]) for i in range(6)]+[zs[-1]]
    rings=[stations(2*pi*n/count) for n in range(count)]
    for j in range(len(rings[0])):
        for n in range(count):
            z=rings[n][j]
            w,h,y=section(rows,z)
            angle=2*pi*n/count
            vertices.append((x+w*cos(angle),y+h*sin(angle),z))
    for j in range(len(rings[0])-1):
        for n in range(count):
            a=j*count+n;b=j*count+(n+1)%count
            angle=2*pi*(n+.5)/count
            z=(rings[n][j]+rings[n][j+1]+rings[(n+1)%count][j]+rings[(n+1)%count][j+1])/4
            m=material(z,angle) if callable(material) else material
            groups[m].extend([a,b,a+count,b,b+count,a+count])
    parts[parent].append((name,vertices,groups))

def cabin(z,a):
    y=sin(a); side=abs(cos(a))
    if y<-.29+.11*cos((z+1)*.9): return pearl
    # Windshield rake and separate pilot/cabin side windows, divided by pillars.
    windshield=(-2.86+.84*y < z < -1.35+.35*y and y>.04 and side>.055)
    pilot=(-1.28+.32*y < z < -.51+.09*y and -.05<y<.85)
    rear=(-.39+.1*y < z < .45-.2*y and .03<y<.83)
    return glass if windshield or pilot or rear else paint

surface("Cabin and integrated tail boom",[
    (-3.55,.018,.02,-.18),(-3.27,.38,.18,-.16),(-2.76,.61,.31,-.13),
    (-2.21,.73,.43,-.078),(-1.63,.8,.58,.005),(-1.08,.83,.69,.055),
    (-.29,.83,.71,.07),(.65,.77,.62,.11),(1.48,.56,.45,.17),
    (2.25,.37,.30,.24),(3.20,.23,.19,.31),(4.92,.10,.105,.43),(5.13,.01,.02,.45)],cabin)
surface("Dorsal transmission fairing",[(-1.35,.02,.02,.54),(-.96,.31,.15,.61),
    (-.38,.51,.24,.65),(.41,.56,.25,.67),(1.22,.45,.20,.57),(2.06,.03,.025,.44)],paint)
for s in [-1,1]:
    surface("Turbine shoulder", [(-.60,.17,.16,.69),(-.46,.23,.21,.69),
        (.11,.25,.23,.68),(1.18,.22,.19,.56),(1.69,.17,.14,.49)],
        lambda z,a: metal if z>1.41 else paint,s*.36)
    surface("Swept intake sponson",[(-1.32,.18,.12,-.105),(-1.24,.29,.205,-.10),
        (-.83,.32,.23,-.09),(.12,.30,.22,-.07),(.94,.23,.17,-.07),
        (1.61,.10,.09,-.04),(1.82,.012,.014,-.01)],
        lambda z,a: pearl if sin(a)<-.42 else paint,s*.80)
    # Recessed dark faces with a shaped lip at each intake mouth.
    for x,y,z,w,h in [(s*.8,-.105,-1.32,.18,.12),(s*.36,.69,-.60,.17,.16),
                        (s*.36,.49,1.69,.17,.14)]:
        surface("Recessed opening",[(z-.003,w,h,y),(z,.001,.001,y)],shadow,x)
surface("Nose sensor blister",[(-3.46,.012,.01,-.11),(-3.15,.135,.09,-.02),
    (-2.69,.14,.11,.12),(-2.45,.01,.02,.15)],paint)

def solid(name,outline,offset,material,parent):
    verts=outline+[tuple(a+b for a,b in zip(point,offset)) for point in outline]
    n=len(outline); idx=[]
    for i in range(1,n-1):idx.extend([0,i+1,i,n,n+i,n+i+1])
    for i in range(n):
        j=(i+1)%n;idx.extend([i,j,n+i,j,n+j,n+i])
    parts[parent].append((name,verts,{material:idx}))

solid("Swept vertical stabilizer",[(-.04,.38,4.27),(-.04,1.68,4.89),
    (-.04,1.73,5.10),(-.04,.39,5.02),(-.04,.11,5.20)],(.08,0,0),paint,body)
for s in [-1,1]:
    solid("Horizontal stabilizer",[(0,.42,3.70),(s*1.08,.45,4.05),
          (s*1.09,.45,4.19),(0,.42,4.12)],(0,.045,0),paint,body)
    solid("Main blade",[(s*.11,0,-.047),(s*.82,0,-.13),(s*4.39,-.062,-.093),
          (s*4.48,-.07,.085),(s*1.03,0,.13),(s*.11,0,.05)],(0,.032,0),blade,rotor)
    solid("Rotor tip",[(s*4.29,-.022,-.092),(s*4.36,-.022,-.09),
          (s*4.37,-.022,.083),(s*4.30,-.022,.084)],(0,.003,0),stripe,rotor)
    solid("Tail blade",[(0,s*.05,-.035),(0,s*.61,-.068),(0,s*.67,.05),
          (0,s*.08,.05)],(.035,0,0),blade,tail)
solid("Rotor mast",[(-.055,.85,-.01),(.055,.85,-.01),(.055,1.15,-.01),
      (-.055,1.15,-.01)],(0,0,.12),metal,body)

def accessor(values,typ,fmt,components,target):
    while len(data)%4:data.append(0)
    start=len(data)
    for value in values:data.extend(struct.pack("<"+fmt*components,*value))
    doc["bufferViews"].append(dict(buffer=0,byteOffset=start,byteLength=len(data)-start,target=target))
    accessor=dict(bufferView=len(doc["bufferViews"])-1,componentType=5126 if fmt=="f" else 5123,
                  count=len(values),type=typ)
    if typ=="VEC3":
        accessor.update(min=list(map(min,zip(*values))),max=list(map(max,zip(*values))))
    doc["accessors"].append(accessor)
    return len(doc["accessors"])-1

for parent,pieces in parts.items():
    for name,verts,groups in pieces:
        normals=[[0.,0.,0.] for _ in verts]
        for idx in groups.values():
            for i in range(0,len(idx),3):
                a,b,c=[verts[k] for k in idx[i:i+3]]
                u=[q-p for p,q in zip(a,b)];v=[q-p for p,q in zip(a,c)]
                face=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
                for k in idx[i:i+3]:
                    for j in range(3):normals[k][j]+=face[j]
        normals=[[x/(math.hypot(*n) or 1) for x in n] for n in normals]
        attr=dict(POSITION=accessor(verts,"VEC3","f",3,34962),NORMAL=accessor(normals,"VEC3","f",3,34962))
        prim=[dict(attributes=attr,material=m,indices=accessor([(v,) for v in idx],"SCALAR","H",1,34963))
              for m,idx in groups.items()]
        node(name,parent,mesh=len(doc["meshes"]))
        doc["meshes"].append(dict(name=name,primitives=prim))
while len(data)%4:data.append(0)
doc["buffers"]=[dict(byteLength=len(data))]
meta=json.dumps(doc,separators=(",",":")).encode()
meta+=b" "*(-len(meta)%4)
out=root/"dist/airwolf/airwolf.glb"
out.write_bytes(struct.pack("<4sII",b"glTF",2,28+len(meta)+len(data))+
                struct.pack("<I4s",len(meta),b"JSON")+meta+struct.pack("<I4s",len(data),b"BIN\0")+data)
