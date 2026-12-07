import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const canvas = document.querySelector("canvas");
const status = document.querySelector("#status");
const architecture = document.querySelector("#architecture");
const facade = document.querySelector("#facade");
const reset = document.querySelector("#reset");
const colors = {
  Cladding: 0xb8c9ce, "Wall trim": 0x738892, "Façade framing": 0x455d66,
  Glazing: 0x377788, "External doors": 0x667e87, Roof: 0xe1e3dd,
  Floors: 0xb1b3ad, "Internal frames": 0x687c81, "Internal glazing": 0x6295a0,
  "Stairs and rails": 0x79898d, "Walls and doors": 0xd1c8b5,
};

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdce7e8);
  scene.add(new THREE.HemisphereLight(0xfffcf2, 0xb3bcc4, 1.65));
  const sun = new THREE.DirectionalLight(0xfff7e7, 2.05);
  sun.position.set(-170,280,-220);
  scene.add(sun);
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,0.1,4000);
  const controls = new OrbitControls(camera, canvas);
  controls.minZoom = .5;
  controls.maxZoom = 30;
  controls.maxPolarAngle = Math.PI * .93;
  controls.addEventListener("change", () => renderer.render(scene,camera));
  const response = await fetch("./model.json");
  if (!response.ok) throw Error("Model index unavailable");
  const layers = await response.json();
  const bounds = new THREE.Box3();
  const model = new THREE.Group();
  scene.add(model);
  let loaded = 0;
  await Promise.all(layers.map(async layer => {
    const packet = await fetch("./" + layer.file);
    if (!packet.ok) throw Error("Model geometry unavailable");
    const stream = packet.body.pipeThrough(new DecompressionStream("gzip"));
    const data = await new Response(stream).arrayBuffer();
    const count = layer.vertices * 3;
    const mm = new Int32Array(data,0,count);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(mm,n=>n/1000),3));
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(data,count*4,layer.triangles*3),1));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: colors[layer.label], roughness: .84, flatShading: true, side: THREE.DoubleSide,
    }));
    mesh.userData = layer;
    model.add(mesh);
    for (const corner of layer.bounds) bounds.expandByPoint(new THREE.Vector3(...corner));
    loaded += 1;
    status.textContent = `Loading PL2 geometry… ${loaded} of ${layers.length} layers`;
  }));
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const radius = size.length()/2;
  const grid = new THREE.GridHelper(radius*3,48,0xa7bbbd,0xc3d2d3);
  grid.position.set(center.x,bounds.min.y-.2,center.z);
  scene.add(grid);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const aspect = w/h;
    const half = Math.max(radius*.7,radius*1.07/aspect);
    Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    renderer.render(scene,camera);
  }
  function fit() {
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(new THREE.Vector3(-.82,.73,-1).normalize(),radius*3);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.update();
    resize();
  }
  function select(onlyFacade) {
    for (const mesh of model.children) mesh.visible = !onlyFacade || mesh.userData.facade;
    architecture.setAttribute("aria-pressed",String(!onlyFacade));
    facade.setAttribute("aria-pressed",String(onlyFacade));
    const visible = model.children.filter(m=>m.visible);
    const parts = visible.reduce((n,m)=>n+m.userData.parts,0);
    document.querySelector("#details").textContent = (onlyFacade ? "Façade" : "Architecture") + " · " + parts.toLocaleString() + " model parts";
    renderer.render(scene,camera);
  }
  architecture.onclick = () => select(false);
  facade.onclick = () => select(true);
  reset.onclick = fit;
  canvas.onkeydown = e => {
    if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) {
      const offset = camera.position.clone().sub(controls.target);
      const orbit = new THREE.Spherical().setFromVector3(offset);
      if (e.key === "ArrowLeft") orbit.theta -= .12;
      if (e.key === "ArrowRight") orbit.theta += .12;
      if (e.key === "ArrowUp") orbit.phi -= .1;
      if (e.key === "ArrowDown") orbit.phi += .1;
      orbit.phi = THREE.MathUtils.clamp(orbit.phi,.02,controls.maxPolarAngle);
      camera.position.copy(controls.target).add(offset.setFromSpherical(orbit));
    } else if (["+","=","-"].includes(e.key)) {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom*(e.key==="-"?.82:1.22),controls.minZoom,controls.maxZoom);
      camera.updateProjectionMatrix();
    } else return;
    e.preventDefault();
    controls.update();
    renderer.render(scene,camera);
  };
  new ResizeObserver(resize).observe(canvas.parentElement);
  fit();
  select(false);
  for (const button of [architecture,facade,reset]) button.disabled=false;
  status.hidden = true;
}
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && parent!==window) parent.postMessage({type:"ceer-viewer-close"},location.origin);
});
start().catch(error => {
  console.error(error);
  status.textContent = "The 3D model could not load. Enable WebGL and reload to retry.";
});
