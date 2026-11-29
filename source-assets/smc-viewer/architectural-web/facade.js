// The upper tower floor plates in 3DView2 extend from x -114.4 to 33.4 m
// and z -21.0 to 38.5 m. The rendered envelope sits just beyond their edges.
import * as THREE from 'three';

const envelope = {west:-114.55, east:33.55, back:-21.15, front:38.65};
const sill = 13.3, parapet = 40.4;
function elevationTexture(width, endWall) {
  const canvas = document.createElement('canvas');
  canvas.width = endWall ? 1024 : 2048;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const y = metres => h * (1 - metres / parapet);
  const panes = Math.round(width / 1.6);
  const glass = ctx.createLinearGradient(0, 0, 0, h);
  glass.addColorStop(0, endWall ? '#668798' : '#83b3ba');
  glass.addColorStop(.45, endWall ? '#517783' : '#57959d');
  glass.addColorStop(.68, '#285c63');
  glass.addColorStop(1, '#47636a');
  ctx.fillStyle = glass;
  ctx.fillRect(0,0,w,h);
  for (let i=0;i<panes;i++) {
    const x=w*i/panes, panel=w/panes;
    ctx.fillStyle='rgba(220,240,242,'+(.035+.035*Math.cos(i*1.83))+')';
    ctx.fillRect(x,0,panel, h);
    ctx.fillStyle='rgba(25,53,60,.55)'; ctx.fillRect(x,0,1.5,h);
    ctx.fillStyle='rgba(210,233,230,.52)'; ctx.fillRect(x+1.5,0,1,h);
    // Vertical podium fins flank the recessed glazed entrance in the reference.
    if(endWall || i/panes<.30 || i/panes>.65) {
      const top=y(sill), pitch=h-top;
      ctx.fillStyle=i%3===0?'#ac9e89':'#c2b49e'; ctx.fillRect(x,top,panel,pitch);
      for(let storey=0;storey<3;storey++){
        ctx.fillStyle='#4f5958';ctx.fillRect(x+panel*.38,top+pitch*(storey+.13)/3,panel*.47,pitch*.21);
      }
      ctx.fillStyle='#d5c6ae';ctx.fillRect(x,top,panel*.20,pitch);
      ctx.fillStyle='#8d8274';ctx.fillRect(x+panel*.20,top,panel*.09,pitch);
    }
  }
  for(const band of [sill,24.7,parapet-.25]){
    ctx.fillStyle='#3c5054';ctx.fillRect(0,y(band),w,Math.max(2,h*.006));
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

export function createFacade(root) {
  const {west,east,back,front}=envelope;
  const cx=(west+east)/2, cz=(back+front)/2;
  const elevations=[
    [east-west,cx,front,0], [east-west,cx,back,Math.PI],
    [front-back,west,cz,-Math.PI/2], [front-back,east,cz,Math.PI/2]
  ];
  const faces=elevations.map(([width,x,z,angle],i)=>{
    const map=elevationTexture(width,i>1);
    const material=new THREE.MeshStandardMaterial({map,roughness:.49,metalness:.13});
    const face=new THREE.Mesh(new THREE.PlaneGeometry(width,parapet),material);
    face.rotation.y=angle;
    root.add(face);
    return {face,x,z,angle};
  });
  return {
    faces:faces.map(item=>item.face),
    update(mode,amount,show){
      for(const {face,x,z,angle} of faces){
        face.visible=show && ['Exterior','Façade','Roof'].includes(mode);
        const offset=mode==='Façade'?amount*22:0;
        face.position.set(x+Math.sin(angle)*offset,parapet/2,z+Math.cos(angle)*offset);
      }
    },
    dispose(){for(const {face} of faces){face.material.map.dispose();face.material.dispose();face.geometry.dispose();root.remove(face);}}
  };
}
