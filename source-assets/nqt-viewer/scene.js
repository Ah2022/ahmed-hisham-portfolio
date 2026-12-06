import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function start(host, ready, failed) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  host.append(renderer.domElement);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false; // Zoom buttons keep the page wheel and pinch available.
  controls.minPolarAngle = .18;
  controls.maxPolarAngle = Math.PI * .48;
  controls.enableDamping = false;
  controls.touches.ONE = THREE.TOUCH.ROTATE;
  controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
  renderer.domElement.style.touchAction = 'pan-y';
  const ambient = new THREE.HemisphereLight(0xfffbf4, 0xc9d5df, 2.2);
  const sun = new THREE.DirectionalLight(0xfff1da, 2.2);
  sun.position.set(-50, 90, 70);
  scene.add(ambient, sun);
  const loader = new GLTFLoader();
  const layers = new Map();
  let mode = 'building', disposed = false, view, request = 0;
  const abort = new AbortController();
  const render = () => { if (!disposed && view) renderer.render(scene, camera); };
  const resize = () => {
    if (!view || !host.clientHeight) return;
    const aspect = host.clientWidth / host.clientHeight;
    const halfHeight = Math.max(view.height, view.width / aspect) * .54;
    Object.assign(camera, { left: -halfHeight * aspect, right: halfHeight * aspect, top: halfHeight, bottom: -halfHeight });
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    render();
  };
  const reset = () => {
    if (!view) return;
    controls.target.fromArray(view.target);
    camera.position.fromArray(view.direction).multiplyScalar(210).add(controls.target);
    camera.zoom = 1;
    controls.update(); resize();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  controls.addEventListener('change', render);
  function release(root) {
    root.traverse(o => { o.geometry?.dispose(); if (o.material) o.material.dispose(); });
  }
  async function getLayer(key) {
    const response = await fetch('./' + key + '.glb.gz', { signal: abort.signal });
    if (!response.ok) throw Error('Geometry unavailable');
    const bytes = await response.arrayBuffer();
    // Hosts may apply Content-Encoding to a precompressed static asset.
    const head = new Uint8Array(bytes, 0, 2);
    let decoded = bytes;
    if (head[0] === 31 && head[1] === 139) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      decoded = await new Response(stream).arrayBuffer();
    }
    const root = (await loader.parseAsync(decoded, '')).scene;
    if (disposed) { release(root); throw Error('Viewer closed'); }
    root.traverse(o => { if (o.isMesh) { o.material.flatShading = true; o.material.needsUpdate = true; } });
    root.visible = false; scene.add(root);
    return root;
  }
  async function select(key) {
    const serial = ++request;
    mode = key;
    if (!layers.has(key)) layers.set(key, getLayer(key).catch(e => { layers.delete(key); throw e; }));
    try {
      const root = await layers.get(key);
      if (disposed || serial !== request) return;
      scene.children.forEach(o => { if (o.isGroup) o.visible = o === root; });
      resize(); ready(key);
    } catch (error) { if (!disposed && serial === request) failed(error); }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; abort.abort(); observer.disconnect(); controls.dispose();
    scene.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
    renderer.dispose(); renderer.domElement.remove();
  }
  window.addEventListener('pagehide', e => { if (!e.persisted) dispose(); });
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); failed(Error('Graphics context lost')); });
  renderer.domElement.addEventListener('webglcontextrestored', () => { if (!disposed) select(mode); });
  try {
    const response = await fetch('./view.json', {signal:abort.signal});
    if (!response.ok) throw Error('View unavailable');
    view = await response.json(); reset();
  } catch (error) { dispose(); throw error; }
  return {
    select, reset,
    zoom(factor) { camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, .7, 2.4); camera.updateProjectionMatrix(); render(); },
    orbit(step) { const delta = camera.position.clone().sub(controls.target); delta.applyAxisAngle(new THREE.Vector3(0,1,0), step); camera.position.copy(delta.add(controls.target)); controls.update(); render(); }
  };
}
