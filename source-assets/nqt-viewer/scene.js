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
  const pins = [];
  let pinRequest;
  function loadPins() {
    if (!pinRequest) pinRequest = fetch('./anchors.json', {signal: abort.signal})
      .then(response => response.ok ? response.json() : {})
      .then(data => {
        if (disposed) return;
        for (const [key, item] of Object.entries(data)) {
          const label = document.createElement('span');
          label.className = 'system-pin pin-' + key;
          label.textContent = item.label;
          label.setAttribute('aria-hidden', 'true');
          label.hidden = true;
          host.append(label);
          pins.push({key, label, point: new THREE.Vector3(...item.point), screen: new THREE.Vector3()});
        }
        render();
      }).catch(() => {});
  }
  function render() {
    if (disposed || !view) return;
    renderer.render(scene, camera);
    const width = host.clientWidth, height = host.clientHeight;
    const occupied = [];
    for (const {key, label, point, screen} of pins) {
      label.hidden = true;
      if (mode !== 'mep' || state[key] < .96) continue;
      screen.copy(point).project(camera);
      const x = (1 + screen.x) * width / 2, y = (1 - screen.y) * height / 2;
      const boxWidth = label.textContent.length * 6 + 22;
      const left = x + boxWidth + 7 > width ? x - boxWidth : x;
      if (left < 0 || left + boxWidth > width || y < 28 || y > height - 34) continue;
      if (occupied.some(box => Math.abs(box.y - y) < 24 && left < box.right && left + boxWidth > box.left)) continue;
      occupied.push({left, right:left + boxWidth, y});
      label.style.left = x + 'px'; label.style.top = y + 'px';
      label.classList.toggle('align-left', left < x);
      label.hidden = false;
    }
  }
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
    root.traverse(o => { if (o.isMesh) { o.material.flatShading = true; o.material.forceSinglePass = true; o.material.needsUpdate = true; } });
    root.visible = false; scene.add(root);
    return root;
  }
  const roots = new Map();
  const services = ['fire', 'drainage', 'hvac'];
  const offsets = { east: [2.4,0,0], west: [-2.4,0,0], north: [0,0,-2.4], south: [0,0,2.4] };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, painted = false, selectedSystems = services;
  let state = { building: 0, structure: 0, fire: 0, drainage: 0, hvac: 0, peel: 0 };
  function show(next) {
    state = next;
    for (const [key, root] of roots) {
      const opacity = next[key];
      root.visible = opacity > .001;
      if (!root.visible) continue;
      root.traverse(mesh => {
        if (!mesh.isMesh) return;
        const mat = mesh.material;
        const translucent = opacity < .999;
        if (mat.transparent !== translucent) {
          mat.transparent = translucent;
          mat.depthWrite = !translucent;
          mat.needsUpdate = true;
        }
        mat.opacity = opacity;
        if (key === 'building') {
          const offset = offsets[mesh.name.split('_').pop()];
          if (offset) mesh.position.set(...offset).multiplyScalar(next.peel);
        }
      });
    }
    render();
  }
  function load(key) {
    if (!layers.has(key)) layers.set(key, getLayer(key).then(root => {
      roots.set(key, root);
      return root;
    }).catch(error => { layers.delete(key); throw error; }));
    return layers.get(key);
  }
  async function select(key, enabled = services) {
    const serial = ++request;
    cancelAnimationFrame(frame);
    mode = key;
    selectedSystems = services.filter(system => enabled.includes(system));
    if (key === 'mep') loadPins();
    const required = key === 'mep' ? ['structure', ...selectedSystems] : [key];
    try {
      await Promise.all(required.map(load));
      if (disposed || serial !== request) return;
      const target = { building: 0, structure: 0, fire: 0, drainage: 0, hvac: 0, peel: key === 'building' ? 0 : 1 };
      if (key === 'mep') {
        target.structure = selectedSystems.length ? .10 : 1;
        for (const system of selectedSystems) target[system] = 1;
      } else {
        target[key] = 1;
      }
      const from = { ...state };
      const duration = painted && !reduced.matches ? 650 : 0;
      const startTime = performance.now();
      function step(now) {
        if (disposed || serial !== request) return;
        const t = duration && !reduced.matches ? Math.min(1, (now - startTime) / duration) : 1;
        const ease = t * t * (3 - 2 * t);
        const next = { ...target };
        for (const name of Object.keys(target)) next[name] = from[name] + (target[name] - from[name]) * ease;
        show(next);
        if (t < 1) frame = requestAnimationFrame(step);
        else { painted = true; ready(key); }
      }
      step(startTime);
    } catch (error) {
      if (!disposed && serial === request) failed(error);
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(frame); abort.abort(); observer.disconnect(); controls.dispose();
    scene.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
    renderer.dispose(); renderer.domElement.remove(); pins.forEach(pin => pin.label.remove());
  }
  window.addEventListener('pagehide', e => { if (!e.persisted) dispose(); });
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); failed(Error('Graphics context lost')); });
  renderer.domElement.addEventListener('webglcontextrestored', () => { if (!disposed) select(mode, selectedSystems); });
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
