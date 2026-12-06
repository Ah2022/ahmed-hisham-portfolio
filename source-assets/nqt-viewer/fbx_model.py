import collections, gzip, json, struct, zlib
from functools import lru_cache
import numpy as np
from scipy.spatial.transform import Rotation

def read_model(path, include_metadata=False):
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
 if include_metadata:
  metadata = objects['ObjectMetaData']
  references = {}
  for reference in children(root['References']):
   for entry in children(reference):
    if reference[0] == 'Reference' and entry[0] == 'Object':
     references[values(reference)[0]] = values(entry)[0]
  @lru_cache(None)
  def inherited(o):
   record = values(metadata[o])
   base = references.get(record[4]) if len(record)>4 and record[3]=='ReferenceTo' else None
   return {**(inherited(base) if base in metadata else {}), **settings(metadata[o])}
  info = {m: inherited(o) for relation,o,m,*_ in links if relation=='OO' and o in metadata and m in models}
  return instances, models, values, mesh, matrix, info
 return instances, models, values, mesh, matrix


def write_glb(groups, path, palette):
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
