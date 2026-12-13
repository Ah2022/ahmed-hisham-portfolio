const canvas = document.querySelector("canvas");
const status = document.querySelector("p");
const gl = canvas.getContext("webgl2", {antialias: true});
const fail = () => {
  status.hidden = false;
  status.textContent = "Tower A could not load. Check WebGL 2 support and reload.";
};
canvas.addEventListener("webglcontextlost", fail);

async function init() {
  const response = await fetch("./nbctower.bin");
  if (!response.ok) throw Error("Model unavailable");
  // Gzipped signed short planes: centered X/Y/Z in hundredths of an FBX unit, then material IDs.
  const data = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const count = data.byteLength / 8;
  if (!count || count % 3) throw Error("Incomplete tower mesh");
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  attach(gl.VERTEX_SHADER, `#version 300 es
    layout(location=0) in float x;
    layout(location=1) in float y;
    layout(location=2) in float z;
    layout(location=3) in float material;
    uniform vec4 orbit;
    uniform vec4 frame;
    out vec3 pos;
    flat out float kind;
    void main(){
      float depth = x*orbit.y + y*orbit.x;
      pos = vec3(x*orbit.x-y*orbit.y, z*orbit.z-depth*orbit.w, depth*orbit.z+z*orbit.w)/34000.;
      kind = material;
      gl_Position = vec4(pos.xy*frame.xy+frame.zw, pos.z, 1.);
    }`);
  attach(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in vec3 pos;
    flat in float kind;
    out vec4 color;
    void main(){
      vec3 n = normalize(cross(dFdx(pos),dFdy(pos)));
      float light = .63+.37*max(0.,dot(n,normalize(vec3(-.6,.8,.55))));
      vec3 base = kind==1. ? mix(vec3(.12,.31,.42),vec3(.56,.82,.91),clamp(.48+.36*pos.y-.45*n.x,0.,1.))
                : kind==2. ? vec3(.77,.86,.89)
                : kind==3. ? vec3(.94,.9,.81)
                : kind==4. ? vec3(.56,.63,.68) : vec3(.87,.84,.78);
      color = vec4(base*light,1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  for (let i=0; i<4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,1,gl.SHORT,false,0,i*count*2);
  }
  gl.enable(gl.DEPTH_TEST);
  const orbit = gl.getUniformLocation(program,"orbit");
  const frame = gl.getUniformLocation(program,"frame");
  let yaw, pitch, scale, dx, dy, pending;
  function draw() {
    pending = false;
    const ratio = Math.min(2,devicePixelRatio);
    const w = Math.round(innerWidth*ratio), h = Math.round(innerHeight*ratio);
    if (canvas.width!==w || canvas.height!==h) {
      canvas.width=w; canvas.height=h;
      gl.viewport(0,0,w,h);
    }
    const size = Math.min(h,w*1.85)*scale;
    gl.uniform4f(orbit, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
    gl.uniform4f(frame,size/w,size/h,dx,dy);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,count);
    status.hidden = true;
  }
  function update() {
    pitch = Math.min(1.55,Math.max(-1.55,pitch));
    scale = Math.min(8,Math.max(.7,scale));
    if (!pending) requestAnimationFrame(draw);
    pending = true;
  }
  function reset() {
    yaw=-1.5; pitch=-.44; scale=1; dx=dy=0; update();
  }
  function zoom(factor) {
    const next = Math.min(8,Math.max(.7,scale*factor));
    dx*=next/scale; dy*=next/scale; scale=next; update();
  }
  const [plus,minus,home] = document.querySelectorAll("button");
  plus.onclick=()=>zoom(1.25);
  minus.onclick=()=>zoom(.8);
  home.onclick=reset;
  const fingers = new Map();
  function gesture() {
    const [a,b] = fingers.values();
    return b ? [(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2,
      Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)] : [a.clientX,a.clientY,0];
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,e);
  };
  canvas.onlostpointercapture=e=>fingers.delete(e.pointerId);
  canvas.onpointermove=e=>{
    if(!fingers.has(e.pointerId)) return;
    const [a,b,d]=gesture();
    fingers.set(e.pointerId,e);
    const [x,y,s]=gesture();
    if (e.shiftKey || fingers.size>1) {
      if(d && s) zoom(s/d);
      dx+=2*(x-a)/innerWidth; dy-=2*(y-b)/innerHeight;
    } else {
      yaw+=(x-a)*.009; pitch+=(y-b)*.007;
    }
    update();
  };
  canvas.onwheel=e=>{
    if(document.activeElement!==canvas) return;
    e.preventDefault();
    zoom(Math.exp(-e.deltaY*.0015));
  };
  canvas.onkeydown=e=>{
    switch(e.key) {
      case "ArrowLeft": yaw-=.15; break;
      case "ArrowRight": yaw+=.15; break;
      case "ArrowUp": pitch+=.1; break;
      case "ArrowDown": pitch-=.1; break;
      case "+": case "=": zoom(1.25); break;
      case "-": zoom(.8); break;
      case "Home": reset(); break;
      default: return;
    }
    e.preventDefault(); update();
  };
  addEventListener("resize",update);
  reset();
}
init().catch(error=>{ console.error(error); fail(); });
