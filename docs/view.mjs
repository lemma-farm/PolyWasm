// Orthographic field renderer. The vertex shader warps the actual FE field,
// so orbiting and changing magnification need no solver work or buffer copies.
const vertexSource = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 displacement;
layout(location=2) in float value;
uniform mat3 rotation;
uniform vec3 center;
uniform vec3 scale;
uniform float warp;
uniform vec2 range;
out vec3 local;
out vec3 bary;
out float field;
void main() {
  local = rotation * (position + warp * displacement - center);
  gl_Position = vec4(local * scale, 1.);
  field = (value - range.x) / max(range.y - range.x, 1.e-30);
  bary = vec3(0.);
  bary[gl_VertexID % 3] = 1.;
}`;

const fragmentSource = `#version 300 es
precision highp float;
in vec3 local;
in vec3 bary;
in float field;
uniform float lines;
uniform float thickness;
uniform vec3 palette[8];
out vec4 color;
void main() {
  vec3 n = normalize(cross(dFdx(local), dFdy(local)));
  float light = .81 + .22 * dot(n, normalize(vec3(-.25,.84,.48)));
  float t = clamp(field, 0., 1.) * 7.;
  int i = min(6, int(t));
  vec3 rgb = mix(palette[i], palette[i+1], t - float(i)) * light;
  vec3 edge = smoothstep(vec3(0.), fwidth(bary) * thickness, bary);
  float mask = 1. - min(min(edge.x,edge.y),edge.z);
  color = vec4(mix(rgb, vec3(.022, .044, .079), mask * lines), 1.);
}`;

export const colors = ['#5455ff','#227afc','#05b8ff','#14e0c3','#8aec75','#ffe451','#ff952b','#ff493d'];

function program(gl) {
  const p = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  return p;
}

export class View {
  constructor(canvas, axes) {
    this.canvas = canvas;
    this.axes = axes;
    this.mesh = true;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) throw Error('Enable WebGL 2 to see the field. You can still solve and download files.');
    const p = program(gl);
    gl.useProgram(p);
    gl.enable(gl.DEPTH_TEST);
    this.uniforms = Object.fromEntries(['rotation','center','scale','warp','range','lines','thickness','palette']
      .map(name => [name, gl.getUniformLocation(p, name)]));
    gl.uniform3fv(this.uniforms.palette, colors.flatMap(hex =>
      hex.slice(1).match(/../g).map(c => parseInt(c, 16) / 255)));
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    for (let i=0; i<3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12);
    }
    new ResizeObserver(() => this.draw()).observe(canvas);
    const pointers = new Map();
    const distance = () => {
      const [a,b] = pointers.values();
      return Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
    };
    canvas.onpointerdown = e => {
      pointers.set(e.pointerId, e);
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onlostpointercapture = e => pointers.delete(e.pointerId);
    canvas.onpointermove = e => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const before = pointers.size === 2 && distance();
      pointers.set(e.pointerId, e);
      if (!this.field) return;
      if (before) this.zoomBy(distance() / before);
      else {
        this.yaw -= (e.clientX-prev.clientX)*.009;
        this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch+(e.clientY-prev.clientY)*.009));
        this.draw();
      }
    };
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoomBy(Math.exp(-e.deltaY * .0011));
    }, { passive: false });
    canvas.onkeydown = e => {
      if (!this.field) return;
      if (e.key === 'Home') this.reset();
      else if (e.key === '+' || e.key === '=') this.zoomBy(1.15);
      else if (e.key === '-') this.zoomBy(1/1.15);
      else if (e.key.startsWith('Arrow')) {
        this.yaw += .1*((e.key === 'ArrowLeft')-(e.key === 'ArrowRight'));
        this.pitch += .1*((e.key === 'ArrowDown')-(e.key === 'ArrowUp'));
        this.draw();
      } else return;
      e.preventDefault();
    };
  }
  set(field, warp) {
    this.field = field;
    if (!field) { this.draw(); return; }
    this.warp = warp;
    const { gl, uniforms } = this;
    gl.uniform2f(uniforms.range, field.min, field.max);
    this.reset(false);
  }
  fit() {
    // Use one view for all time steps, including the undeformed coordinates.
    const lo = [Infinity,Infinity,Infinity], hi = lo.map(n => -n);
    for (const {vertices:v} of this.field.frames) {
      for (let i=0; i<v.length; i+=7) {
        for (let j=0; j<3; j++) {
          const x = v[i+j], u = x + v[i+j+3]*this.warp;
          lo[j] = Math.min(lo[j],x,u);
          hi[j] = Math.max(hi[j],x,u);
        }
      }
    }
    this.center = lo.map((n,j) => (n+hi[j])/2);
    this.extent = lo.map((n,j) => hi[j]-n);
    this.flat = this.extent[2] < 1e-6 * Math.max(...this.extent);
    this.fitWarp = this.warp;
  }
  frame(index) {
    const data = this.field.frames[index].vertices;
    this.gl.bufferData(this.gl.ARRAY_BUFFER, data, this.gl.STATIC_DRAW);
    this.count = data.length / 7;
    this.draw();
  }
  reset(render = true) {
    if (!this.field) return;
    if (!render || this.fitWarp !== this.warp) this.fit();
    this.zoom = 1;
    this.yaw = this.flat ? 0 : .62;
    this.pitch = this.flat ? 0 : .39;
    const r = this.rotation();
    this.footprint = [0,1].map(i => this.extent.reduce((sum,n,j) => sum + Math.abs(r[3*j+i])*n, 0));
    if (render) this.draw();
  }
  zoomBy(scale) {
    if (!this.field) return;
    this.zoom = Math.max(.22, Math.min(8, this.zoom * scale));
    this.draw();
  }
  rotation() {
    const c=Math.cos(this.yaw), s=Math.sin(this.yaw), u=Math.cos(this.pitch), v=Math.sin(this.pitch);
    return [c,-s*v,s*u, 0,u,v, -s,-c*v,c*u];
  }
  draw() {
    const { gl, canvas, uniforms: loc } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth*dpr), h = Math.round(canvas.clientHeight*dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!this.field) return;
    const r=this.rotation();
    const size = Math.min(w*.88/this.footprint[0], h*.87/this.footprint[1]) * this.zoom * 2;
    gl.uniformMatrix3fv(loc.rotation, false, r);
    gl.uniform3fv(loc.center, this.center);
    gl.uniform3f(loc.scale, size/w, size/h, -.25 / Math.hypot(...this.extent));
    gl.uniform1f(loc.lines, this.mesh ? .58 : 0);
    gl.uniform1f(loc.thickness, dpr * (this.count > 15000 ? .58 : 1.04));
    gl.uniform1f(loc.warp, this.warp);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
    [...this.axes.children].forEach((group,i) => {
      const dx=r[i*3], dy=-r[i*3+1];
      const [line, text] = group.children;
      line.setAttribute('x2', dx*23);
      line.setAttribute('y2', dy*23);
      text.setAttribute('x', dx*33);
      text.setAttribute('y', dy*33+3);
      group.style.opacity = dx*dx+dy*dy < .05 ? 0 : 1;
    });
  }
}
