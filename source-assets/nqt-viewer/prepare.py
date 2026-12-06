import gzip, json, re, struct
from collections import defaultdict
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from scipy import ndimage
import numpy as np
from scipy.spatial import cKDTree
from math import radians
import sys
from argparse import ArgumentParser
from functools import lru_cache
from scipy.spatial.transform import Rotation
import collections, zlib

def read_model(path):
 buf=path.read_bytes()
 if not buf.startswith(b'Kaydara FBX Binary') or struct.unpack_from('<I',buf,23)[0]!=7400:
  raise ValueError('Expected the supplied binary FBX 7400 Revit export')
 def nodes(pos,end):
  while pos+13<=end:
   e,n,l,k=struct.unpack_from('<IIIB',buf,pos)
   if not e: break
   pos+=13
   name=buf[pos:pos+k].decode(); pos+=k
   yield name,pos,n,pos+l,e
   pos=e
 def props(p,n):
  out=[]
  for _ in range(n):
   t=chr(buf[p]); p+=1
   if t in 'SR':
    l=struct.unpack_from('<I',buf,p)[0]; p+=4; v=buf[p:p+l].decode(errors='replace') if t=='S' else None; p+=l
   elif t in 'fdilbc':
    length,enc,l=struct.unpack_from('<III',buf,p);p+=12
    data=buf[p:p+l];p+=l
    v=np.frombuffer(zlib.decompress(data) if enc else data,dtype={'f':'<f4','d':'<f8','i':'<i4','l':'<i8','b':'u1','c':'u1'}[t])
   else:
    fmt={'C':'?','D':'d','F':'f','I':'i','L':'q','Y':'h'}[t]
    v=struct.unpack_from('<'+fmt,buf,p)[0];p+=struct.calcsize('<'+fmt)
   out.append(v)
  return out
 def children(node):return nodes(node[3],node[4])
 def values(node):return props(node[1],node[2])
 def settings(node):
  for sub in children(node):
   if sub[0]=='Properties70':return {v[0]:v[4:] for v in map(values,children(sub))}
  return {}
 root={a[0]:a for a in nodes(27,len(buf))}
 objects=collections.defaultdict(dict)
 for a in children(root['Objects']):
  v=values(a)
  if v:objects[a[0]][v[0]]=a
 links=[values(a) for a in children(root['Connections'])]
 models=objects['Model']; geo=objects['Geometry']
 parent={c:p for t,c,p,*_ in links if t=='OO' and c in models and p in models}
 @lru_cache(None)
 def matrix(i):
  s=settings(models[i]); m=np.eye(4)
  m[:3,3]=s.get('Lcl Translation',[0,0,0])
  m[:3,:3]=Rotation.from_euler('xyz',s.get('Lcl Rotation',[0,0,0]),degrees=True).as_matrix() @ np.diag(s.get('Lcl Scaling',[1,1,1]))
  return matrix(parent[i])@m if i in parent else m
 @lru_cache(None)
 def mesh(i):
  ch={a[0]:a for a in children(geo[i])}
  pts=values(ch['Vertices'])[0].reshape(-1,3);ids=values(ch['PolygonVertexIndex'])[0]
  if len(ids)%3==0 and np.all(ids[2::3]<0):
   tri=ids.reshape(-1,3).copy();tri[:,2]=~tri[:,2]
  else:
   ends=np.flatnonzero(ids<0);start=0; li=[]
   for end in ends:
    for j in range(start+1,end):li.append((ids[start],ids[j],ids[j+1] if j+1<end else ~ids[end]))
    start=end+1
   tri=np.array(li,dtype=np.int32).reshape(-1,3)
  return pts,tri
 instances=[(c,p) for t,c,p,*_ in links if t=='OO' and c in geo and p in models]
 return instances, models, values, mesh, matrix

args=ArgumentParser(description='Prepare the NQT building, structure and registration plots')
args.add_argument('architecture',type=Path)
args.add_argument('structure',type=Path)
args.add_argument('output',type=Path)
args.add_argument('checks',type=Path)
args=args.parse_args()
out,qa=args.output,args.checks
for directory in (out,qa):directory.mkdir(parents=True,exist_ok=True)
palette={'limestone':[.82,.75,.63],'glass':[.34,.47,.53],'frames':[.24,.27,.28],'roof':[.73,.75,.76],'site':[.78,.80,.81],'interior':[.80,.78,.74],'concrete':[.76,.77,.77]}
def material(name):
 n=name.lower()
 if 'skirting' in n or 'porcelain' in n or n.startswith(('wc-','sink','urinal','m_urinal','panic','compound ceiling','m_trim-window-interior')):return None
 if 'system panel' in n or 'painel' in n or 'window' in n or 'sliding door' in n:return 'glass'
 if any(k in n for k in ['mullion','montante','louver','lover','metal','model text','railing','rail type','pergola','muntin']):return 'frames'
 if n.startswith(('floor','site','parking','standard space','bollard','m_parking','m_direction','ramp')):return 'site'
 if 'roof' in n:return 'roof'
 if 'cmu' in n or 'door' in n:return 'interior'
 return 'limestone'
def glb(groups,path):
 doc={'asset':{'version':'2.0','generator':'NQT orthographic hero'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],'bufferViews':[],'accessors':[]}
 buf=bytearray()
 def accessor(a,kind,ctype,target):
  while len(buf)%4:buf.append(0)
  start=len(buf);buf.extend(a.tobytes());v=len(doc['bufferViews']);doc['bufferViews'].append({'buffer':0,'byteOffset':start,'byteLength':a.nbytes,'target':target})
  item={'bufferView':v,'componentType':ctype,'count':len(a),'type':kind}
  if kind=='VEC3':item.update(min=a.min(0).tolist(),max=a.max(0).tolist())
  doc['accessors'].append(item);return len(doc['accessors'])-1
 total=0
 for key,chunks in groups.items():
  xyz=np.vstack(chunks).reshape(-1,3);u,ind=np.unique(np.rint(xyz*1000).astype('i4'),axis=0,return_inverse=True)
  coords=(u[:,[0,2,1]].astype('<f4')*.001);coords[:,2]*=-1
  ix=ind.reshape(-1,3);ix=ix[(ix[:,0]!=ix[:,1])&(ix[:,1]!=ix[:,2])&(ix[:,2]!=ix[:,0])]
  idx=ix.astype('<u2' if len(u)<65536 else '<u4').ravel();total+=len(idx)//3
  ap=accessor(coords,'VEC3',5126,34962);ai=accessor(idx,'SCALAR',5123 if idx.itemsize==2 else 5125,34963);j=len(doc['meshes'])
  col=[round((c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4),5) for c in palette[key]]
  doc['materials'].append({'name':key,'doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':col+[1],'metallicFactor':0,'roughnessFactor':.52 if key=='glass' else .9}})
  doc['meshes'].append({'name':key,'primitives':[{'attributes':{'POSITION':ap},'indices':ai,'material':j}]});doc['nodes'].append({'mesh':j,'name':key});doc['scenes'][0]['nodes'].append(j)
 while len(buf)%4:buf.append(0)
 doc['buffers']=[{'byteLength':len(buf)}];js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
 data=struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf
 path.write_bytes(gzip.compress(data,6,mtime=0));print(path.name,total,path.stat().st_size,flush=True)
checks={};camdir=None;levelsets=[5,9.3,13.5];all_bounds=[]
for kind,source in [('building',args.architecture),('structure',args.structure)]:
 instances,models,values,mesh,matrix=read_model(source)
 groups=defaultdict(list);floors=[[] for _ in levelsets];columns=[[] for _ in levelsets];walls=[[] for _ in levelsets]
 if kind=='building':
  camid=next(i for i,a in models.items() if values(a)[2]=='Camera');v=-matrix(camid)[:3,0];camdir=[v[0],v[2],-v[1]]
 for g,i in instances:
  name=values(models[i])[1].split(chr(0))[0];key=material(name) if kind=='building' else 'concrete'
  if not key:continue
  vv,tri=mesh(g);m=matrix(i);v=(vv@m[:3,:3].T+m[:3,3])*.3048
  if not len(tri):continue
  if np.linalg.det(m[:3,:3])<0:tri=tri[:,[0,2,1]]
  geom=v[tri].astype('f4');zlo,zhi=v[:,2].min(),v[:,2].max()
  for n,lev in enumerate(levelsets):
   if name.startswith('Floor ') and lev-.27<=zhi<=lev+.65:
    hor=geom[np.ptp(geom[:,:,2],axis=1)<.002];floors[n].extend(hor[:,:,:2])
   if zlo<lev+2<zhi:
    if 'Column' in name:columns[n].append(v[:,:2].mean(0))
    if name.startswith('Basic Wall'):walls[n].append(v[:,:2])
  if kind=='building' and np.all(v[:,2]<-.6):continue
  if kind=='building' and len(tri)>400:
   cell=.07 if 'rail' in name.lower() or 'door' in name.lower() else .035
   cells,inv=np.unique(np.rint(v/cell).astype('i4'),axis=0,return_inverse=True)
   ix=inv[tri];ix=ix[(ix[:,0]!=ix[:,1])&(ix[:,0]!=ix[:,2])&(ix[:,1]!=ix[:,2])]
   if not len(ix):continue
   counts=np.bincount(inv)
   means=np.stack([np.bincount(inv,weights=v[:,j])/counts for j in range(3)],axis=1)
   unique=np.unique(np.sort(ix,axis=1),axis=0,return_index=True)[1]
   geom=means[ix[unique]].astype('f4')
  groups[key].append(geom)
  if kind=='building':all_bounds.append([v.min(0),v.max(0)])
 glb(groups,out/(kind+'.glb.gz'));checks[kind]=(floors,columns,walls)
b=np.array(all_bounds);center=(b[:,0].min(0)+b[:,1].max(0))/2
# Fit orthographic elevation to actual visible vertices in the saved direction.
direction=np.array(camdir);direction/=np.linalg.norm(direction)
right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
# Re-read lightweight positions directly from the GLB for exact bounds at every orbit.
def positions(file):
 raw=gzip.decompress(file.read_bytes());size=struct.unpack_from('<I',raw,12)[0];j=json.loads(raw[20:20+size]);offset=28+size
 for a in j['accessors']:
  if a['type']=='VEC3':
   v=j['bufferViews'][a['bufferView']];yield np.frombuffer(raw,'<f4',count=a['count']*3,offset=offset+v['byteOffset']).reshape(-1,3)
p=np.vstack(list(positions(out/'building.glb.gz')));basis=np.stack([right,up,direction]);q=p@basis.T;target=((q.max(0)+q.min(0))/2)@basis
manifest={'direction':direction.tolist(),'target':target.tolist(),'width':float(np.ptp(q[:,0])),'height':float(np.ptp(q[:,1]))}
(out/'view.json').write_text(json.dumps(manifest),encoding='utf-8')
# Compare floor silhouettes and enclosed voids, in export world coordinates.
S=8;W=860;H=590
def xy(poly):return [((float(x)+42)*S,(27-float(y))*S) for x,y in poly]
panels=[];records=[]
for n,lev in enumerate(levelsets):
 masks=[]
 for kind in ['building','structure']:
  mask=Image.new('1',(W,H));dr=ImageDraw.Draw(mask)
  for tri in checks[kind][0][n]:dr.polygon(xy(tri),fill=1)
  masks.append(np.array(mask,dtype=bool))
 a,s=masks;ratio=(a&s).sum()/max(1,(a|s).sum());ha=ndimage.binary_fill_holes(a)&~a;hs=ndimage.binary_fill_holes(s)&~s
 holes,nh=ndimage.label(hs);matched=[]
 for idx in range(1,nh+1):
  reg=holes==idx
  if reg.sum()>=32 and (reg&ha).sum()/reg.sum()>.45:
   y,x=np.array(np.nonzero(reg)).mean(1);matched.append([round(x/S-42,2),round(27-y/S,2)])
 edge=ndimage.binary_dilation(a)^ndimage.binary_erosion(a); yy,xx=np.nonzero(edge)
 cols=checks['structure'][1][n];dist=[]
 if len(xx) and cols:
  for col in cols:
   dist.append(float(np.sqrt(np.min((xx/S-42-col[0])**2+(27-yy/S-col[1])**2))))
 records.append({'floor_m':lev,'floor_overlap_iou':round(ratio,3),'matching_void_centroids_xy_m':matched,'column_centres_near_arch_floor_edge_1m':sum(x<1 for x in dist),'sampled_columns':len(cols)})
 rgb=np.full((H,W,3),248,'u1');rgb[a]=[234,173,86];rgb[s]=[94,170,192];rgb[a&s]=[209,219,221];img=Image.fromarray(rgb);dr=ImageDraw.Draw(img)
 for c in cols:
  x,y=xy([c])[0];dr.rectangle([x-2,y-2,x+2,y+2],fill='#244275')
 for x,y in matched:
  px,py=xy([(x,y)])[0];dr.ellipse([px-8,py-8,px+8,py+8],outline='#bd277d',width=2)
 bbox=Image.fromarray((a|s).astype('u1')*255).getbbox()
 if bbox:img=img.crop(bbox)
 img.thumbnail((460,325));panels.append(img)
proof=Image.new('RGB',(1440,410),'white');dr=ImageDraw.Draw(proof)
for n,im in enumerate(panels):proof.paste(im,(12+n*480,48));dr.text((12+n*480,20),'Structural floor top ~ %.1f m'%levelsets[n],fill='black')
dr.text((12,375),'Shared floor area: grey   Architecture only: ochre   Structure only: blue   Columns: navy   Matched voids: magenta',fill='black')
proof.save(qa/'registration.png');(qa/'registration.json').write_text(json.dumps(records,indent=2));print(records,flush=True)
