// Chhota WebGL2 GLB viewer: sirf wahi features jo in do FPS gun models ko chahiye.
const M = {
  id: () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
  mul(a, b) { const o = new Array(16); for (let c=0;c<4;c++) for (let r=0;r<4;r++) o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3]; return o; },
  trs(t, q, s) {
    const [x,y,z,w]=q, [a,b,c]=s;
    return [(1-2*(y*y+z*z))*a,(2*(x*y+z*w))*a,(2*(x*z-y*w))*a,0,
            (2*(x*y-z*w))*b,(1-2*(x*x+z*z))*b,(2*(y*z+x*w))*b,0,
            (2*(x*z+y*w))*c,(2*(y*z-x*w))*c,(1-2*(x*x+y*y))*c,0, t[0],t[1],t[2],1];
  },
  persp(fov, asp, n, f) { const k=1/Math.tan(fov/2); return [k/asp,0,0,0, 0,k,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0]; }
};
const SIZE = { SCALAR:1, VEC2:2, VEC3:3, VEC4:4, MAT4:16 };
const VS = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 uv;
layout(location=3) in vec4 j; layout(location=4) in vec4 w;
uniform mat4 P, W; uniform sampler2D B; uniform bool skinned;
out vec3 vn; out vec2 vt; out vec3 vp;
mat4 bone(float i){int y=int(i);return mat4(texelFetch(B,ivec2(0,y),0),texelFetch(B,ivec2(1,y),0),texelFetch(B,ivec2(2,y),0),texelFetch(B,ivec2(3,y),0));}
void main(){
  mat4 m=W; if(skinned) m=bone(j.x)*w.x+bone(j.y)*w.y+bone(j.z)*w.z+bone(j.w)*w.w;
  vec4 q=m*vec4(p,1.); vn=mat3(m)*n; vt=uv; vp=q.xyz; gl_Position=P*q;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vn; in vec2 vt; in vec3 vp; uniform sampler2D T; uniform vec4 col; uniform float flash; out vec4 o;
void main(){
  vec4 c=texture(T,vt)*col; if(c.a<.5) discard;
  vec3 n=normalize(vn), v=normalize(-vp); if(!gl_FrontFacing) n=-n;
  vec3 L=normalize(vec3(.4,.8,.5));
  float d=max(dot(n,L),0.), fill=max(dot(n,normalize(vec3(-.6,.2,.6))),0.);
  float spec=pow(max(dot(n,normalize(L+v)),0.),40.)*.35;
  float rim=pow(1.-max(dot(n,v),0.),3.);
  vec3 rgb=pow(c.rgb,vec3(.9))*(.5+.8*d+.25*fill)+spec+rim*vec3(.16,.2,.28)+flash*vec3(.22,.13,.04);
  o=vec4(rgb,1.);
}`;

export class Gun {
  static async load(gl, url, onProgress) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + ' not found (' + res.status + ')');
    let buf;
    const total = +res.headers.get('content-length') || 0;
    if (res.body && total) {
      const rd = res.body.getReader(), parts = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress && onProgress(Math.min(1, got/total)); }
      buf = await new Blob(parts).arrayBuffer();
    } else buf = await res.arrayBuffer();
    const g = new Gun(); await g.init(gl, buf); return g;
  }

  async init(gl, buf) {
    this.gl = gl;
    const dv = new DataView(buf), len = dv.getUint32(12, true);
    const j = this.j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)));
    const bin = 28 + len;
    const read = (i) => {
      const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = SIZE[a.type];
      const T = { 5121:Uint8Array, 5123:Uint16Array, 5125:Uint32Array, 5126:Float32Array }[a.componentType];
      const off = bin + (v.byteOffset||0) + (a.byteOffset||0), stride = v.byteStride || k*T.BYTES_PER_ELEMENT;
      const out = new T(a.count*k);
      for (let r=0;r<a.count;r++) out.set(new T(buf.slice(off+r*stride, off+r*stride+k*T.BYTES_PER_ELEMENT)), r*k);
      return out;
    };
    this.prog = program(gl, VS, FS);
    this.u = {}; for (const n of ['P','W','B','T','col','skinned','flash']) this.u[n] = gl.getUniformLocation(this.prog, n);

    const images = await Promise.all((j.images||[]).map(async (im) => {
      const v = j.bufferViews[im.bufferView];
      return createImageBitmap(new Blob([new Uint8Array(buf, bin+(v.byteOffset||0), v.byteLength)], { type: im.mimeType }),
        { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'medium' });
    }));
    const tex = (src, w, h) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      if (src) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
      else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      return t;
    };
    const textures = images.map((i) => tex(i));
    const white = tex(null);

    this.parent = [];
    j.nodes.forEach((n,i) => (n.children||[]).forEach((c) => this.parent[c]=i));
    this.order = [];
    const visit = (i) => { this.order.push(i); (j.nodes[i].children||[]).forEach(visit); };
    j.scenes[j.scene||0].nodes.forEach(visit);

    this.skins = (j.skins||[]).map((s) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return { joints: s.joints, ibm: read(s.inverseBindMatrices), data: new Float32Array(s.joints.length*16), tex: t };
    });

    this.draws = [];
    j.nodes.forEach((node, ni) => {
      if (node.mesh === undefined) return;
      for (const pr of j.meshes[node.mesh].primitives) {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        ['POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0'].forEach((name, loc) => {
          const ai = pr.attributes[name]; if (ai === undefined) return;
          const a = j.accessors[ai];
          gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
          gl.bufferData(gl.ARRAY_BUFFER, read(ai), gl.STATIC_DRAW);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, SIZE[a.type], a.componentType, !!a.normalized, 0, 0);
        });
        const idx = read(pr.indices);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        const mat = j.materials?.[pr.material] || {}, pbr = mat.pbrMetallicRoughness || {};
        const ti = pbr.baseColorTexture ?? mat.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture;
        this.draws.push({ vao, count: idx.length, type: j.accessors[pr.indices].componentType, node: ni,
          skin: node.skin, name: j.meshes[node.mesh].name || '',
          tex: ti ? textures[j.textures[ti.index].source] : white,
          col: pbr.baseColorFactor || [1,1,1,1], blend: mat.alphaMode === 'BLEND' });
      }
    });

    this.channels = []; this.duration = 0;
    for (const c of j.animations[0].channels) {
      const s = j.animations[0].samplers[c.sampler], t = read(s.input), v = read(s.output);
      this.duration = Math.max(this.duration, t[t.length-1]);
      this.channels.push({ node: c.target.node, path: c.target.path, t, v, k: v.length/t.length });
    }
    this.local = j.nodes.map((n) => ({ t: n.translation||[0,0,0], q: n.rotation||[0,0,0,1], s: n.scale||[1,1,1], m: n.matrix }));
    this.world = j.nodes.map(() => M.id());
    this.pose(0);
  }

  pose(time) {
    for (const c of this.channels) {
      const { t, v, k } = c; let lo = 0, hi = t.length-1;
      while (hi - lo > 1) { const mid = (lo+hi)>>1; if (t[mid] <= time) lo = mid; else hi = mid; }
      const f = hi === lo ? 0 : Math.min(1, Math.max(0, (time - t[lo]) / (t[hi] - t[lo])));
      const out = new Array(k); let dot = 0;
      if (k === 4) for (let i=0;i<4;i++) dot += v[lo*4+i]*v[hi*4+i];
      const sign = dot < 0 ? -1 : 1;
      for (let i=0;i<k;i++) out[i] = v[lo*k+i]*(1-f) + v[hi*k+i]*f*sign;
      if (k === 4) { const l = Math.hypot(...out); for (let i=0;i<4;i++) out[i] /= l; }
      this.local[c.node][c.path === 'translation' ? 't' : c.path === 'rotation' ? 'q' : 's'] = out;
    }
    for (const i of this.order) {
      const l = this.local[i], m = l.m || M.trs(l.t, l.q, l.s), p = this.parent[i];
      this.world[i] = p === undefined ? m : M.mul(this.world[p], m);
    }
  }

  // view: 4x4 matrix jo model ko camera space mein laata hai
  draw(view, proj, flash = 0) {
    const gl = this.gl, u = this.u;
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(u.P, false, proj);
    gl.uniform1i(u.T, 0); gl.uniform1i(u.B, 1); gl.uniform1f(u.flash, flash);
    for (const s of this.skins) {
      s.joints.forEach((n, i) => s.data.set(M.mul(view, M.mul(this.world[n], s.ibm.subarray(i*16, i*16+16))), i*16));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,4,s.joints.length,0,gl.RGBA,gl.FLOAT,s.data);
    }
    gl.enable(gl.DEPTH_TEST);
    for (const d of this.draws) {
      if (/scoperender|reticle|lens/.test(d.name)) continue;
      gl.activeTexture(gl.TEXTURE1);
      if (d.skin !== undefined) gl.bindTexture(gl.TEXTURE_2D, this.skins[d.skin].tex);
      gl.uniform1i(u.skinned, d.skin !== undefined ? 1 : 0);
      gl.uniformMatrix4fv(u.W, false, M.mul(view, this.world[d.node]));
      gl.uniform4fv(u.col, d.col);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, d.tex);
      gl.bindVertexArray(d.vao);
      gl.drawElements(gl.TRIANGLES, d.count, d.type, 0);
    }
    gl.bindVertexArray(null);
  }
}

export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
export const mat = M;
