// Extract a single architectural storey from the detailed FBX-derived packets.
// Pass a local copy of the immutable detailed packet directory as the argument.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const base = path.resolve(__dirname, '../../../client/public/interactive/smc/assets');
const catalog = JSON.parse(fs.readFileSync(path.join(base, 'catalog.json')));
const input = process.argv[2];
if (!input) throw Error('Provide the directory containing the detailed 3DView packets.');
const tour = catalog.models.tour;
const floorY = -22.75, bottom = floorY - .60, top = floorY + 3.65;
const groups = [], stats = {}, bounds = [[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];
for (const [groupIndex, entry] of tour.groups.entries()) {
  if (!['Floors','Walls','Core','Structure','Other'].includes(entry.category)) continue;
  const packet = zlib.gunzipSync(Buffer.concat(entry.files.map(f=>fs.readFileSync(path.join(input,f.file)))));
  const size = packet.readUInt32LE(0), header = JSON.parse(packet.subarray(4,4+size));
  if (header.bounds[0][1]>top || header.bounds[1][1]<bottom) continue;
  const offset = packet.byteOffset+4+Math.ceil(size/4)*4;
  const src = new Float32Array(packet.buffer,offset,header.positionLength);
  const faces = new Uint32Array(packet.buffer,offset+header.indexOffset,header.indexLength);
  const pts=[], indices=[], parts=[], vertexMap=new Map();
  const extents=[[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];
  function vertex(i){
    if(vertexMap.has(i))return vertexMap.get(i);
    const id=pts.length/3;
    for(let axis=0;axis<3;axis++){const value=src[i*3+axis];pts.push(value);extents[0][axis]=Math.min(extents[0][axis],value);extents[1][axis]=Math.max(extents[1][axis],value);}
    vertexMap.set(i,id);return id;
  }
  for(const part of header.parts){
    if(entry.category==='Other' && !/parking|praking|prk-|wheel stop/i.test(part.name))continue;
    if(/tank|fuel|drain access|antistatic|shaft|medical gas/i.test(part.name))continue;
    const first=indices.length/3;
    for(let i=part.first*3;i<(part.first+part.triangles)*3;i+=3){
      const a=faces[i],b=faces[i+1],c=faces[i+2],ys=[src[a*3+1],src[b*3+1],src[c*3+1]];
      if(Math.min(...ys)>top || Math.max(...ys)<bottom)continue;
      indices.push(vertex(a),vertex(b),vertex(c));
    }
    if(indices.length/3>first)parts.push({...part,first,triangles:indices.length/3-first});
  }
  if(!indices.length)continue;
  const positions=Buffer.from(Float32Array.from(pts).buffer), index=Buffer.from(Uint32Array.from(indices).buffer);
  const group={...header,parts,bounds:extents,positionOffset:0,positionLength:pts.length,indexOffset:positions.length,indexLength:indices.length};
  const json=Buffer.from(JSON.stringify(group)),len=Buffer.alloc(4);len.writeUInt32LE(json.length);
  const compressed=zlib.gzipSync(Buffer.concat([len,json,Buffer.alloc((4-json.length%4)%4),positions,index]));
  const file='basement5-'+groupIndex+'.bin';fs.writeFileSync(path.join(base,file),compressed);
  groups.push({category:group.category,bounds:extents,bytes:compressed.length,triangles:indices.length/3,files:[{file,bytes:compressed.length}]});
  for(let axis=0;axis<3;axis++){bounds[0][axis]=Math.min(bounds[0][axis],extents[0][axis]);bounds[1][axis]=Math.max(bounds[1][axis],extents[1][axis]);}
  stats[group.category]=(stats[group.category]||0)+parts.length;
}
catalog.models.basement={role:'basement',source:tour.source,unit:tour.unit,bounds,stats,count:Object.values(stats).reduce((a,b)=>a+b,0),groups,floorY,top,bottom};
delete catalog.models.services;
fs.writeFileSync(path.join(base,'catalog.json'),JSON.stringify(catalog));
console.log('Basement architectural packets:',groups.length,stats);
