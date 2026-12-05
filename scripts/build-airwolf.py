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

paint = finish("Phantom graphite", (.028,.032,.038), .32,.25)
pearl = finish("Pearl underside", (.74,.76,.72), .18,.36)
glass = finish("Smoked cockpit glazing", (.026,.047,.070), .30,.14)
shadow = finish("Intake interior and seals", (.009,.013,.015), .08,.63)
bronze = finish("Burnished exhaust collar", (.30,.15,.067), .56,.32)
metal = finish("Titanium", (.32,.34,.35), .55,.33)
blade = finish("Rotor composite", (.31,.32,.34), .38,.38)
stripe = finish("Blade tip marking", (.43,.025,.033), .12,.47)

def node(name, parent=None, **params):
    i=len(doc["nodes"])
    doc["nodes"].append(dict(name=name, **params))
    if parent is not None:
        doc["nodes"][parent].setdefault("children",[]).append(i)
    return i

body=node("Airwolf")
rotor=node("MainRotor",body,translation=[0,1.40,.06])
tail=node("TailRotor",body,translation=[.11,1.12,4.14])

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
        breaks=[zs[0],max(zs[0]+.04,-2.86+.84*y),-1.35+.35*y,-1.28+.32*y,
                -.51+.09*y,-.39+.1*y,.45-.2*y,1.5,3.2,zs[-1]]
        return [a+(b-a)*i/6 for a,b in zip(breaks,breaks[1:]) for i in range(6)]+[zs[-1]]
    rings=[stations(2*pi*n/count) for n in range(count)]
    for j in range(len(rings[0])):
        for n in range(count):
            z=rings[n][j]
            w,h,y=section(rows,z)
            angle=2*pi*n/count
            # The cabin has a flatter floor and flatter door panels than the boom.
            lateral,vertical=cos(angle),sin(angle)
            if cabin_skin and -2.8<z<2.0:
                blend=min(1.,(z+2.8)/.8,(2.0-z)/.8)
                exponent=1-.27*blend
                lateral=math.copysign(abs(lateral)**exponent,lateral)
                vertical=math.copysign(abs(vertical)**exponent,vertical)
            vertices.append((x+w*lateral,y+h*vertical,z))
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
    if z>-2.55 and y<-.37: return pearl
    # Windshield rake and separate pilot/cabin side windows, divided by pillars.
    windshield=(-2.86+.84*y < z < -1.35+.35*y and .04<y<.985 and side>.14)
    pilot=(-1.28+.32*y < z < -.51+.09*y and -.05<y<.85)
    return glass if windshield or pilot else paint

surface("Cabin and integrated tail boom",[
    (-3.38,.018,.036,-.18),(-3.18,.39,.21,-.16),(-2.76,.60,.30,-.14),
    (-2.21,.73,.43,-.078),(-1.63,.81,.64,-.015),(-1.08,.85,.73,.035),
    (-.29,.85,.73,.035),(.65,.83,.71,.07),(1.48,.72,.59,.12),
    (2.25,.34,.25,.29),(3.20,.17,.14,.37),(4.92,.10,.105,.43),(5.13,.01,.02,.45)],cabin)
surface("Dorsal transmission fairing",[(-1.35,.02,.02,.54),(-.96,.31,.15,.61),
    (-.38,.51,.29,.72),(.41,.56,.31,.72),(1.22,.45,.26,.63),(2.06,.03,.025,.44)],paint)
for s in [-1,1]:
    surface("Turbine shoulder", [(-.60,.22,.22,.79),(-.46,.28,.27,.79),
        (.11,.28,.27,.79),(1.18,.25,.23,.67),(1.69,.18,.16,.58)],
        lambda z,a: bronze if z>1.41 else paint,s*.36)
    surface("Swept intake sponson",[(-.63,.22,.16,-.24),(-.52,.30,.24,-.23),
        (-.20,.34,.24,-.22),(.42,.32,.22,-.20),(.94,.23,.17,-.07),
        (1.61,.10,.09,-.04),(1.82,.012,.014,-.01)],
        lambda z,a: pearl if sin(a)<-.42 else paint,s*.80)
    # Recessed dark faces with a shaped lip at each intake mouth.
    for x,y,z,w,h in [(s*.8,-.24,-.63,.22,.16),(s*.36,.79,-.60,.22,.22),
                        (s*.36,.58,1.69,.18,.16)]:
        surface("Recessed opening",[(z-.003,w,h,y),(z,.001,.001,y)],shadow,x)
surface("Nose sensor blister",[(-3.32,.012,.01,-.11),(-3.15,.135,.09,-.02),
    (-2.69,.14,.11,.12),(-2.45,.01,.02,.15)],paint)

def solid(name,outline,offset,material,parent):
    verts=outline+[tuple(a+b for a,b in zip(point,offset)) for point in outline]
    n=len(outline); idx=[]
    for i in range(1,n-1):idx.extend([0,i+1,i,n,n+i,n+i+1])
    for i in range(n):
        j=(i+1)%n;idx.extend([i,j,n+i,j,n+j,n+i])
    parts[parent].append((name,verts,{material:idx}))

# Four-sided cheek scoops have a visible recess even in the flight view.
for side in [-1,1]:
    mouth=[(side*.73,.35,-.46),(side*.90,.31,-.44),
           (side*.92,-.06,-.45),(side*.82,-.09,-.47)]
    back=[(side*.68,.32,1.19),(side*.76,.28,1.13),
          (side*.79,-.03,1.19),(side*.72,-.08,1.26)]
    inset=[(side*.83+(x-side*.83)*.78,y*.76+.025,z+.065) for x,y,z in mouth]
    edges=[]; rim=[]
    for i in range(4):
        j=(i+1)%4
        edges.extend([i,j,j+4,i,j+4,i+4])
        rim.extend([i,j,j+8,i,j+8,i+8])
    parts[body].append(("Cabin side air scoop",mouth+back+inset,
                        {paint:edges,metal:rim,shadow:[8,9,10,8,10,11]}))
    solid("Stabilizer endplate",[(side*1.07,.26,3.99),(side*1.07,.76,4.15),
          (side*1.07,.79,4.34),(side*1.07,.24,4.22)],(side*.035,0,0),paint,body)

solid("Swept vertical stabilizer",[(-.04,.38,4.27),(-.04,1.85,4.89),
    (-.04,1.91,5.10),(-.04,.39,5.02),(-.04,.11,5.20)],(.08,0,0),paint,body)
for s in [-1,1]:
    solid("Horizontal stabilizer",[(0,.42,3.70),(s*1.08,.45,4.05),
          (s*1.09,.45,4.19),(0,.42,4.12)],(0,.045,0),paint,body)
    solid("Main blade",[(s*.11,0,-.047),(s*.82,0,-.13),(s*4.39,-.062,-.093),
          (s*4.48,-.07,.085),(s*1.03,0,.13),(s*.11,0,.05)],(0,.032,0),blade,rotor)
    solid("Rotor tip",[(s*4.29,-.022,-.092),(s*4.36,-.022,-.09),
          (s*4.37,-.022,.083),(s*4.30,-.022,.084)],(0,.003,0),stripe,rotor)
    solid("Tail blade",[(0,s*.05,-.035),(0,s*.61,-.068),(0,s*.67,.05),
          (0,s*.08,.05)],(.035,0,0),pearl,tail)
    solid("Tail rotor band",[(.036,s*.53,-.064),(.036,s*.57,-.066),(.036,s*.57,.05),(.036,s*.53,.05)],(.004,0,0),stripe,tail)
solid("Rotor mast",[(-.055,.85,-.01),(.055,.85,-.01),(.055,1.44,-.01),
      (-.055,1.44,-.01)],(0,0,.12),metal,body)

# Exposed scissors and hub rotate with the main blades.
for side in [-1,1]:
    solid("Rotor linkage",[(side*.045,-.22,0),(side*.33,-.14,0),
          (side*.22,.005,0),(side*.19,.005,0),(side*.29,-.13,0),
          (side*.045,-.18,0)],(0,0,.035),metal,rotor)
solid("Main rotor hub",[(-.29,-.038,-.09),(.29,-.038,-.09),
      (.29,.065,-.09),(-.29,.065,-.09)],(0,0,.18),metal,rotor)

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
        if parent==body:
            # Keep the cockpit bay full length. Bring the radome and rear
            # gearbox inboard separately; the rotor blades keep their span.
            def longitudinal(z):
                if z < -1.30:
                    return -1.30+(z+1.30)*.83
                if z > 1.26:
                    return 1.26+(z-1.26)*.80
                return z
            verts=[(x,y,longitudinal(z)) for x,y,z in verts]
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
