// Monograph dot engine (WebGL1, all motion on the GPU). 40k–120k ultra-fine points sampled from topic masks.
// Tone comes from density: a point is drawn or dropped by the brightness of its spot (as in an etching), and
// overlapping points add up. Between topics each point leaves on its own schedule and is carried by a two-pass,
// two-octave curl-noise field, so the form peels off in sheets and billows before settling into the next one.
//
//   const e = MonographDots(canvas, { order: ["index", …], shapes: { key: { P, focal, box, pending } }, count, onFrame })
//   e.show(key) · e.refresh(key) · e.place({x, y, r}) · e.glide({x, y, r}, ms)
(function (root) {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const DELAY = .45, SPAN = 1 - DELAY;

  const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.; vec4 s1=floor(b1)*2.+1.; vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
// divergence-free 2D flow: the curl of a noise potential, two octaves
vec2 curl1(vec3 p){ const float e=.03;
  float a=snoise(p+vec3(0.,e,0.)), b=snoise(p-vec3(0.,e,0.)), c=snoise(p+vec3(e,0.,0.)), d=snoise(p-vec3(e,0.,0.));
  return vec2(a-b,-(c-d))/(2.*e); }
vec2 curl(vec3 p){ return curl1(p)+.45*curl1(p*2.13+vec3(5.2,1.3,0.)); }`;

  const VS = `precision highp float;
attribute vec4 a; attribute vec4 b; attribute vec4 r;
uniform float uT, uU, uOff, uYaw, uPitch, uFade, uDpr, uR, uCarry, uDen; uniform vec2 uC, uRes, uPtr;
varying float vA; varying float vB;
${NOISE}
void main(){
  float d=${DELAY.toFixed(2)}*(.65*fract(r.y+uOff)+.35*r.z);
  float p=clamp((uU-d)/${SPAN.toFixed(2)},0.,1.);
  float e=p<.5?4.*p*p*p:1.-pow(-2.*p+2.,3.)/2.;
  float lum=mix(a.w,b.w,e), dust=step(r.w,.085);
  if(dust>.5) lum*=.45;
  // keep or drop by tone first (cheap): this is where the shading comes from
  float v=clamp(pow(lum,.8),0.,1.);  // sampling already follows tone; keep the midtones as a faint continuous body
  if(lum<.002||r.x>(.01+.99*v)*uDen){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
  vec3 base=mix(a.xyz,b.xyz,e);
  // a retarget mid-flight starts at p=0: carry the old billow and let it settle instead of snapping
  float env=max(pow(sin(3.14159*p),1.2),uCarry*(1.-smoothstep(0.,.35,uU)));
  float amp=.2*env, tt=uT*.11;  // only a transition billows; at rest the form is rigid and only turns in space
  vec3 pos=base;
  if(env>.02){ // silk: advect twice through the two-octave field, so neighbours stay together in sheets that fold over
    vec3 q=base; q.xy+=curl(vec3(base.xy*1.25,tt))*amp*.5;
    pos.xy+=curl(vec3(q.xy*1.25,tt+3.1))*amp;
    pos.xy+=normalize(base.xy+1e-4)*env*.18*length(base.xy);
  }
  float lift=0.;
  if(dust>.5){ // a fixed halo of dust on one side, part of the object: it turns with it, never drifts
    vec2 dir=normalize(curl1(vec3(base.xy*.7,9.))+vec2(.9,-.35));
    pos.xy+=dir*(.03+.42*r.z*r.z); pos.z+=(r.y-.5)*.3;
  }
  // rigid 3D turn: yaw, then pitch, then perspective
  float cy=cos(uYaw), sy=sin(uYaw), cp=cos(uPitch), sp=sin(uPitch);
  float x=pos.x*cy+pos.z*sy, z0=-pos.x*sy+pos.z*cy;
  float y=pos.y*cp-z0*sp, z=pos.y*sp+z0*cp, f=3./(3.6-z);
  vec2 sc=uC+vec2(x,y)*f*uR;
  gl_Position=vec4(sc.x/uRes.x*2.-1.,1.-sc.y/uRes.y*2.,0.,1.);
  float sq=step(.98,r.w)*step(.5,v);  // ~2% square nodes, only in the lit parts
  float s=sq>.5?2.+fract(r.z*13.):.5+.7*pow(fract(r.z*7.31),1.6);
  float px=s*uDpr; gl_PointSize=max(1.,px);
  vB=v;
  vA=(sq>.5?.18:.4)*(.12+.88*v)*min(1.,px*px)*uFade*(1.-.35*dust)*(1.-.85*lift*lift);
}`;
  // colour comes from the theme: bone on x-ray film, carbon on paper (uLo for faint dots, uHi for lit ones)
  const FS = `precision mediump float; varying float vA; varying float vB; uniform vec3 uLo, uHi; uniform float uGain;
void main(){ vec3 col=mix(uLo,uHi,clamp(vB*1.2,0.,1.)); float a=min(1.,vA*uGain); gl_FragColor=vec4(col*a,a); }`;
  const hex = h => { h = h.trim().replace("#", ""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
  // paper: ordinary "over" blending, so stacked dots darken like ink; x-ray: additive, so ridges glow like film
  const palette = () => { const cs = getComputedStyle(document.documentElement), paper = document.documentElement.dataset.theme === "light";
    return { lo: hex(cs.getPropertyValue("--dot-lo") || "#B5B4AE"), hi: hex(cs.getPropertyValue("--dot-hi") || "#DEDCD6"), gain: paper ? 1.5 : 1, paper }; };

  function MonographDots(canvas, opts) {
    const order = opts.order, shapes = opts.shapes, N = opts.count, DUR = reduce ? 1 : (opts.duration || 3000);
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl) { canvas.style.display = "none"; return null; }
    // r: keep threshold, position along the bearing order (i/N), two randoms
    const rng = MonographMasks.rngOf(11), R = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) R.set([rng(), i / N, rng(), rng()], 4 * i);
    const A = new Float32Array(shapes[order[0]].P);
    let B = shapes[order[0]].P, u, bA, bB, lost = false;
    function init() {  // also run again after the GPU drops and restores the context
      const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      const U = n => gl.getUniformLocation(prog, n);
      u = { T: U("uT"), U: U("uU"), Off: U("uOff"), Yaw: U("uYaw"), Pitch: U("uPitch"), Fade: U("uFade"), Dpr: U("uDpr"), C: U("uC"), Res: U("uRes"), Ptr: U("uPtr"), R: U("uR"), Carry: U("uCarry"), Den: U("uDen"), Lo: U("uLo"), Hi: U("uHi"), Gain: U("uGain") };
      const buf = (data, name, usage) => { const bo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bo); gl.bufferData(gl.ARRAY_BUFFER, data, usage); const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 0, 0); return bo; };
      bA = buf(A, "a", gl.DYNAMIC_DRAW); bB = buf(B, "b", gl.DYNAMIC_DRAW); buf(R, "r", gl.STATIC_DRAW);
      gl.enable(gl.BLEND); blend();
    }
    let pal = palette(), palFrom = pal, palT0 = -1e9;
    const blend = () => pal.paper ? gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA) : gl.blendFunc(gl.ONE, gl.ONE);
    // a theme switch: fade the ink colours over 600 ms, swap the blending at once; motion carries on untouched
    document.addEventListener("themechange", () => { palFrom = curPal(performance.now()); pal = palette(); palT0 = performance.now(); if (!lost) blend(); });
    const curPal = ts => { const k = Math.min(1, (ts - palT0) / 600), m = (a, b) => a.map((x, i) => x + (b[i] - x) * k);
      return { lo: m(palFrom.lo, pal.lo), hi: m(palFrom.hi, pal.hi), gain: palFrom.gain + (pal.gain - palFrom.gain) * k }; };
    init();
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { init(); lost = false; });

    let W = 1, H = 1, dpr = 1;
    const measure = () => { const rc = canvas.getBoundingClientRect(); W = Math.max(1, rc.width); H = Math.max(1, rc.height); dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); };
    measure();
    // phones fire resize whenever the URL bar shows or hides; only a real change of size reallocates the canvas
    addEventListener("resize", () => { const rc = canvas.getBoundingClientRect(); if (Math.abs(rc.width - W) > 1 || Math.abs(rc.height - H) > 120 || !matchMedia("(pointer: coarse)").matches) measure(); });

    let cur = 0, from = 0, t0 = -1e9, off = 0, fade = 1, fadeT0 = 0, carry = 0, den = 1, slow = 0, lastTs = 0;
    const geo = { x: .5, y: .5, r: .4 }; let gFrom = null, gTo = null, g0 = 0, gDur = 1;
    let ptr = null;
    addEventListener("pointermove", e => { if (e.pointerType === "mouse") ptr = [e.clientX, e.clientY]; }, { passive: true });
    document.addEventListener("mouseleave", () => { ptr = null; });

    const start = performance.now(), lean = [0, 0]; let swing = 1;
    function frame(ts) {
      requestAnimationFrame(frame);
      if (document.hidden || lost) { lastTs = 0; return; }
      // keep the frame rate: thin the stipple (never cut a wedge of the bearing order) while frames run long
      if (lastTs) { slow = slow * .95 + (ts - lastTs > 22 ? .05 : 0); if (slow > .5 && den > .5) { den *= .9; slow = 0; } else if (slow < .01) den = Math.min(1, den * 1.002); }  // recovers when frames are fast again
      lastTs = ts;
      if (gTo) { const k = Math.min(1, (ts - g0) / gDur), q = ease(k); for (const key of ["x", "y", "r"]) geo[key] = gFrom[key] + (gTo[key] - gFrom[key]) * q; if (k >= 1) gTo = null; }
      const uu = Math.max(0, Math.min(1, (ts - t0) / DUR));  // rAF time can precede show()'s performance.now()
      if (reduce) fade = Math.min(1, (ts - fadeT0) / 700);
      const Rpx = geo.r * Math.min(W, H), cx = geo.x * W, cy = geo.y * H, t = (ts - start) / 1000;
      const pu = ptr && !reduce ? [(ptr[0] - cx) / (Rpx * .833), (ptr[1] - cy) / (Rpx * .833)] : [9, 9];
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u.T, reduce ? 0 : t); gl.uniform1f(u.U, uu); gl.uniform1f(u.Off, off);
      // a slow swing so the depth reads, leaning a little toward the cursor (eased, so it never jerks)
      const tx = pu[0] < 5 ? Math.max(-1, Math.min(1, pu[0])) : 0, ty = pu[1] < 5 ? Math.max(-1, Math.min(1, pu[1])) : 0;
      lean[0] += (tx - lean[0]) * .04; lean[1] += (ty - lean[1]) * .04;
      // a true 3D form (the ribbon) takes the full swing; a photo plate only a gentle one, or it stops reading as itself
      const sw = order[cur] === "index" ? 1 : .22; swing += (sw - swing) * (sw < swing ? .25 : .03);   // down fast: a plate must never show folded
      const yaw = reduce ? 0 : swing * (.62 * Math.sin(t * .16) + .3 * lean[0]), pitch = reduce ? 0 : swing * (.22 + .12 * Math.sin(t * .11) - .2 * lean[1]);
      gl.uniform1f(u.Yaw, yaw); gl.uniform1f(u.Pitch, pitch); gl.uniform1f(u.Fade, fade); gl.uniform1f(u.Dpr, dpr);
      gl.uniform2f(u.C, cx * dpr, cy * dpr); gl.uniform2f(u.Res, W * dpr, H * dpr); gl.uniform1f(u.R, Rpx * dpr);
      gl.uniform2f(u.Ptr, pu[0], pu[1]); gl.uniform1f(u.Carry, carry); gl.uniform1f(u.Den, den);
      const cp = curPal(ts); gl.uniform3fv(u.Lo, cp.lo); gl.uniform3fv(u.Hi, cp.hi); gl.uniform1f(u.Gain, cp.gain);
      gl.drawArrays(gl.POINTS, 0, N);
      if (opts.onFrame) {
        const k = ease(uu), sa = shapes[order[from]], sb = shapes[order[cur]], mix = (x, y) => x + (y - x) * k;
        const toS = (x, y) => { const z0 = -x * Math.sin(yaw), yy = y * Math.cos(pitch) - z0 * Math.sin(pitch), z = y * Math.sin(pitch) + z0 * Math.cos(pitch), f = 3 / (3.6 - z);
          return [cx + x * Math.cos(yaw) * f * Rpx, cy + yy * f * Rpx]; };
        const bx = (a, b) => { const c = [toS(a[0], a[1]), toS(b[0], a[1]), toS(a[0], b[1]), toS(b[0], b[1])];
          return [[Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1]))], [Math.max(...c.map(p => p[0])), Math.max(...c.map(p => p[1]))]]; };
        opts.onFrame({ key: order[cur], index: cur, u: uu, W, H, center: [cx, cy], radius: Rpx, count: N, pending: sb.pending,
          focal: toS(mix(sa.focal[0], sb.focal[0]), mix(sa.focal[1], sb.focal[1])),
          box: bx([mix(sa.box[0], sb.box[0]), mix(sa.box[1], sb.box[1])], [mix(sa.box[2], sb.box[2]), mix(sa.box[3], sb.box[3])]) });
      }
    }
    requestAnimationFrame(frame);

    return {
      show(key) {
        const s = order.indexOf(key); if (s < 0 || s === cur) return;
        // freeze where every point is heading now (same schedule as the shader) as the new start, then aim anew
        const now = performance.now(), uu = Math.max(0, Math.min(1, (now - t0) / DUR));
        if (uu < 1) for (let i = 0; i < N; i++) {
          const d = DELAY * (.65 * ((R[4 * i + 1] + off) % 1) + .35 * R[4 * i + 2]), e = ease(Math.max(0, Math.min(1, (uu - d) / SPAN)));
          for (let c = 0; c < 4; c++) A[4 * i + c] += (B[4 * i + c] - A[4 * i + c]) * e;
        } else A.set(B);
        carry = uu < 1 ? Math.sin(Math.PI * Math.max(0, Math.min(1, (uu - .25) / .55))) : 0;
        if (uu >= 1) from = cur;
        B = shapes[key].P; cur = s; t0 = now; off = Math.random();
        gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferSubData(gl.ARRAY_BUFFER, 0, A);
        gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, B);
        if (reduce) { fade = 0; fadeT0 = now; }
      },
      // a mask that finished sampling after start: if it is the one on screen, aim at it now
      refresh(key) { if (order[cur] !== key) return; B = shapes[key].P; gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, B); },
      place(g) { Object.assign(geo, g); gTo = null; },
      glide(g, ms = 1400) { gFrom = { ...geo }; gTo = { ...geo, ...g }; g0 = performance.now(); gDur = reduce ? 1 : ms; },
      get key() { return order[cur]; },
    };
  }
  root.MonographDots = MonographDots;
})(window);
