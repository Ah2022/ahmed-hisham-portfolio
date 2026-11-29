import * as THREE from 'three';
import {decodeGrid,pointAt,cellAt,canTravel} from './walk-grid.mjs';

export function createWalk({camera,controls,canvas,center,load,prepare,restore,resize}){
 let nav,active=false,loading=false,guided=false,overview=false,sweep='off',sweepTime=0,routeIndex=1,yaw=0,pitch=0,lastTime=null,saved,drag=null;
 const keys=new Set(),abort=new AbortController(),signal=abort.signal;
 const $=id=>document.getElementById(id);
 document.querySelector('.views').insertAdjacentHTML('beforeend','<button id="enter-walk">Walk inside ↗</button>');
 document.body.insertAdjacentHTML('beforeend',`<section id="walk-panel" aria-label="Interior walkthrough" hidden>
 <div class="walk-heading"><div><span class="eyebrow">SMC / WALKTHROUGH</span><h2>Basement 5</h2></div><button id="exit-walk">Exit to orbit</button></div>
 <p id="walk-level">Parking level · −22.75 m</p><p class="walk-help">Drag to look · W A S D or arrow keys to walk · Esc to exit</p>
 <div class="walk-actions"><button id="walk-tour">Start guided walk</button><button id="skip-sweep" hidden>Skip to parking walk</button><button id="walk-overview">Whole floor</button><button id="walk-home">Return to start</button><label>Speed <select id="walk-speed"><option value="1.2">Normal</option><option value=".6">Slow</option><option value="3">Fast</option></select></label></div>
 <div class="walk-stops"><label for="walk-stop">Viewpoint</label><select id="walk-stop"></select><button id="walk-go">Go to viewpoint</button></div>
 <p id="walk-feedback" role="status">Preparing the interior…</p><canvas id="walk-map" width="240" height="130" aria-label="Walking area and current position"></canvas>
 <p class="walk-note">Play tour crosses the full floor in cutaway, then follows the parking aisles at eye level.</p>
 <div class="walk-pad" aria-label="Touch walking controls"><button data-walk="ArrowUp" aria-label="Walk forward">↑</button><button data-walk="ArrowLeft" aria-label="Step left">←</button><button data-walk="ArrowDown" aria-label="Walk backward">↓</button><button data-walk="ArrowRight" aria-label="Step right">→</button></div></section>`);
 const map=$('walk-map'),ctx=map.getContext('2d');let mapImage,mapBounds;
 function setFeedback(s){$('walk-feedback').textContent=s;}
 function stop(){sweep='off';$('skip-sweep').hidden=true;guided=false;keys.clear();$('walk-tour').textContent='Start guided walk';}
 function sourcePosition(){return {x:camera.position.x+center.x,z:camera.position.z+center.z};}
 function orient(){camera.rotation.set(pitch,yaw,0,'YXZ');}
 function place(index){overview=false;const p=pointAt(nav,nav.route[index]),q=pointAt(nav,nav.route[Math.min(index+1,nav.route.length-1)]);camera.position.set(p.x-center.x,nav.y+nav.eyeHeight-center.y,p.z-center.z);if(index<nav.route.length-1)yaw=Math.atan2(-(q.x-p.x),-(q.z-p.z));pitch=0;orient();routeIndex=Math.min(index+1,nav.route.length-1);drawMap();}
 function prepareMap(){const indices=Array.from(nav.cells.keys()).filter(i=>nav.cells[i]);const xs=indices.map(i=>i%nav.width),zs=indices.map(i=>Math.floor(i/nav.width));mapBounds={x:xs.reduce((a,b)=>Math.min(a,b))-3,z:zs.reduce((a,b)=>Math.min(a,b))-3,w:xs.reduce((a,b)=>Math.max(a,b))-xs.reduce((a,b)=>Math.min(a,b))+7,h:zs.reduce((a,b)=>Math.max(a,b))-zs.reduce((a,b)=>Math.min(a,b))+7};ctx.fillStyle='#e4eae1';ctx.fillRect(0,0,map.width,map.height);ctx.fillStyle='#92afa1';for(const i of indices){const p=mapPoint(pointAt(nav,i));ctx.fillRect(p.x,p.y,Math.max(1,map.width/mapBounds.w),Math.max(1,map.height/mapBounds.h));}ctx.strokeStyle='#3b7769';ctx.lineWidth=1.5;ctx.beginPath();nav.route.forEach((i,j)=>{const p=mapPoint(pointAt(nav,i));j?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);});ctx.stroke();mapImage=ctx.getImageData(0,0,map.width,map.height);}
 function mapPoint(p){return {x:((p.x-nav.ox)/nav.step-mapBounds.x)*map.width/mapBounds.w,y:((p.z-nav.oz)/nav.step-mapBounds.z)*map.height/mapBounds.h};}
 function drawMap(){if(!mapImage)return;ctx.putImageData(mapImage,0,0);const p=mapPoint(sourcePosition());ctx.fillStyle='#a54c27';ctx.beginPath();ctx.arc(p.x,p.y,4,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#a54c27';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-Math.sin(yaw)*11,p.y-Math.cos(yaw)*11);ctx.stroke();}
 async function enter(autoPlay=false){if(active||loading)return;loading=true;$('enter-walk').disabled=true;$('enter-walk').textContent='Loading interior…';
  try{if(!nav){const r=await fetch('./assets/walk-nav.json');if(!r.ok)throw Error('The walking area could not be loaded.');nav=decodeGrid(await r.json());nav.viewpoints.forEach((index,i)=>{const option=new Option("Parking view "+(i+1),String(index));$("walk-stop").add(option);});}await load(nav);
   saved={position:camera.position.clone(),quaternion:camera.quaternion.clone(),target:controls.target.clone(),fov:camera.fov,near:camera.near};prepare();active=true;controls.enabled=false;camera.fov=68;camera.near=.04;camera.updateProjectionMatrix();document.body.classList.add('walking');$('walk-panel').hidden=false;canvas.tabIndex=0;resize();if(!mapImage)prepareMap();place(0);setFeedback('Ready to explore · eye height 1.65 m');$('exit-walk').focus();if(autoPlay){
     $('skip-sweep').hidden=false;sweep='playing';sweepTime=0;overview=true;
     $('walk-tour').textContent='Pause tour';setFeedback('Basement 5 · full-floor cutaway');renderSweep(0);
   }
  }catch(e){$('enter-walk').textContent='Retry walkthrough';$('enter-walk').title=e.message;throw e;}finally{loading=false;$('enter-walk').disabled=false;if(active)$('enter-walk').textContent='Walk inside ↗';}}
 function exit(){if(!active)return;stop();active=false;drag=null;document.body.classList.remove('walking');$('walk-panel').hidden=true;camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);camera.fov=saved.fov;camera.near=saved.near;camera.updateProjectionMatrix();controls.target.copy(saved.target);controls.enabled=true;restore();resize();$('enter-walk').focus();}
 $('exit-walk').onclick=exit;$('walk-home').onclick=()=>{stop();place(0);setFeedback('Returned to the route start.');};
 $('walk-go').onclick=()=>{stop();place(Number($('walk-stop').value));setFeedback('Viewpoint '+($('walk-stop').selectedIndex+1)+' · drag to look around.');};
 $('walk-tour').onclick=()=>{
   if(sweep!=='off'){
     sweep=sweep==='playing'?'paused':'playing';
     $('walk-tour').textContent=sweep==='playing'?'Pause tour':'Resume tour';return;
   }
   if(guided){stop();setFeedback('Guided walk paused.');$('walk-tour').textContent='Resume guided walk';}else{if(overview)place(routeIndex);if(!canTravel(nav,sourcePosition(),pointAt(nav,nav.route[routeIndex])))place(0);if(routeIndex>=nav.route.length-1)place(0);guided=true;$('walk-tour').textContent='Pause guided walk';setFeedback('Following the model-derived route.');}};
 // Frame the entire plate, then traverse its long axis in section before entering parking.
 function renderSweep(seconds){
   const progress=Math.min(1,seconds/16);
   const x=nav.ox+nav.width*nav.step/2-center.x, z=nav.oz+nav.height*nav.step/2-center.z;
   const width=nav.width*nav.step,depth=nav.height*nav.step;
   const full=Math.max(width/camera.aspect,depth)/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
   const ease=t=>t*t*(3-2*t);
   const entry=ease(Math.min(1,progress/.30)), traverse=ease(Math.max(0,(progress-.30)/.70));
   const targetX=x+width*entry*(-.34+.68*traverse), floor=nav.y-center.y;
   const height=THREE.MathUtils.lerp(full*1.2,Math.max(depth*.87,depth/camera.aspect),entry);
   camera.position.set(targetX-width*.04*entry,floor+height,z+depth*(.25+.30*entry));
   camera.lookAt(targetX,floor,z);
 }
 function startParking(){
   stop();place(0);guided=true;$('walk-tour').textContent='Pause guided walk';
   setFeedback('Basement 5 · guided parking walk');
 }
 $('skip-sweep').onclick=startParking;
 $('walk-overview').onclick=()=>{
   stop();overview=true;
   const x=nav.ox+nav.width*nav.step/2-center.x,z=nav.oz+nav.height*nav.step/2-center.z;
   const distance=Math.max(nav.width*nav.step/camera.aspect,nav.height*nav.step)/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
   camera.position.set(x,nav.y-center.y+distance*1.18,z+.001);camera.lookAt(x,nav.y-center.y,z);
   setFeedback('Basement 5 architectural cutaway · choose a viewpoint to step back inside.');
 };
 function move(dx,dz){const p=sourcePosition(),next={x:p.x+dx,z:p.z+dz};if(canTravel(nav,p,next)){camera.position.x+=dx;camera.position.z+=dz;return true;}return false;}
 const allowed=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
 window.addEventListener('keydown',e=>{if(!active)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();exit();return;}if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(allowed.has(e.code)){if(overview){stop();place(routeIndex);}e.preventDefault();guided=false;$('walk-tour').textContent='Start guided walk';keys.add(e.code);setFeedback('Free walk · movement stays inside the walking area.');}},{capture:true,signal});
 window.addEventListener('keyup',e=>keys.delete(e.code),{signal});window.addEventListener('blur',()=>{if(active&&guided)setFeedback('Guided walk paused while the viewer is inactive.');stop();drag=null;},{signal});document.addEventListener('visibilitychange',()=>{if(document.hidden){if(active&&guided)setFeedback('Guided walk paused while the viewer is inactive.');stop();drag=null;}},{signal});
 canvas.addEventListener('pointerdown',e=>{if(!active||overview)return;stop();drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);canvas.focus();},{signal});
 canvas.addEventListener('pointermove',e=>{if(!active||drag?.id!==e.pointerId)return;yaw-=(e.clientX-drag.x)*.004;pitch=THREE.MathUtils.clamp(pitch-(e.clientY-drag.y)*.004,-1.25,1.25);drag={id:e.pointerId,x:e.clientX,y:e.clientY};orient();drawMap();},{signal});
 const release=()=>{drag=null;};canvas.addEventListener('pointerup',release,{signal});canvas.addEventListener('pointercancel',release,{signal});
 document.querySelectorAll('[data-walk]').forEach(b=>{b.addEventListener('pointerdown',e=>{e.preventDefault();if(overview)place(routeIndex);stop();keys.add(b.dataset.walk);b.setPointerCapture(e.pointerId);},{signal});for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,()=>keys.delete(b.dataset.walk),{signal});});
 return {get overview(){return active&&overview;},get active(){return active;},get loading(){return loading;},enter,exit,
  visible(g){return g.role==='basement';},
  inspect(){const p=sourcePosition();return {active,guided:guided||sweep==='playing',phase:sweep==='off'?'parking':'whole-floor',overview,level:nav?.label,position:p,cell:nav?cellAt(nav,p.x,p.z):null,routeIndex};},
  update(t){const dt=Math.min(.05,Math.max(0,lastTime===null?0:t-lastTime));lastTime=t;if(!active)return;if(sweep!=='off'){if(sweep==='playing'){sweepTime+=dt;renderSweep(sweepTime);if(sweepTime>=16)startParking();}return;}if(overview)return;const speed=Number($('walk-speed').value);
   if(guided){let budget=dt*speed;while(budget>0&&guided){const p=sourcePosition(),q=pointAt(nav,nav.route[routeIndex]),dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);if(d<.001){if(++routeIndex>=nav.route.length){routeIndex=nav.route.length-1;stop();setFeedback('Route complete · explore here or return to start.');break;}continue;}const step=Math.min(d,budget);if(!move(dx/d*step,dz/d*step)){stop();setFeedback('Route paused at the walking boundary.');break;}const desired=Math.atan2(-dx,-dz),delta=Math.atan2(Math.sin(desired-yaw),Math.cos(desired-yaw));yaw+=THREE.MathUtils.clamp(delta,-dt*2,dt*2);pitch*=.9;orient();budget-=step;}}
   else{const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),r=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));if(f||r){const d=dt*speed/Math.hypot(f,r),dx=(-Math.sin(yaw)*f+Math.cos(yaw)*r)*d,dz=(-Math.cos(yaw)*f-Math.sin(yaw)*r)*d;if(!move(dx,dz)){move(dx,0);move(0,dz);setFeedback('Walking boundary · turn or choose a viewpoint.');}}}drawMap();
  },dispose(){abort.abort();$('walk-panel').remove();$('enter-walk').remove();}};
}
