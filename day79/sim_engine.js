// Shared WebGL2 3D PBR Cutaway Bronze Seismoscope + Rust WASM + Modal Bronze Audio Engine
// Used identically by site/day79/index.html and day79/itch/index.html.

export const OCTANT_NAMES = [
  'N (Kan)', 'NE (Gen)', 'E (Zhen)', 'SE (Xun)',
  'S (Li)', 'SW (Kun)', 'W (Dui)', 'NW (Qian)',
];

export const PREFECTURES = [
  { id: 'longxi_138', name: 'Longxi (138 AD)', lat: 34.95, lon: 104.85, mw: 6.8, oct: 6, dist: 696.4, baz: 275.2 },
  { id: 'dai_north',  name: 'Dai (Yanmen)',    lat: 40.35, lon: 112.65, mw: 6.6, oct: 0, dist: 636.4, baz: 1.5 },
  { id: 'liaoxi_ne',  name: 'Liaoxi (Bohai)',  lat: 39.85, lon: 119.20, mw: 6.8, oct: 1, dist: 833.6, baz: 43.9 },
  { id: 'lujiang_e',  name: 'Langya (E Sea)',  lat: 35.10, lon: 119.35, mw: 6.7, oct: 2, dist: 633.1, baz: 83.2 },
  { id: 'kuaiji_se',  name: 'Jiujiang (SE)',   lat: 30.25, lon: 117.80, mw: 6.7, oct: 3, dist: 698.3, baz: 132.5 },
  { id: 'nanyang_s',  name: 'Wuling (Chu S)',  lat: 29.05, lon: 112.15, mw: 6.6, oct: 4, dist: 618.3, baz: 182.7 },
  { id: 'shu_sw',     name: 'Wudu (Shu SW)',   lat: 30.80, lon: 106.35, mw: 6.8, oct: 5, dist: 711.5, baz: 235.2 },
  { id: 'shuofang_nw',name: 'Hexi (Zhangye)',  lat: 38.90, lon: 106.45, mw: 6.7, oct: 7, dist: 715.7, baz: 313.3 },
];

export class BronzeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playToadClang(octant = 6, forceN = 260) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const f0 = 329.63 * (1 + 0.018 * ((octant - 6 + 8) % 8));
    const gainScale = Math.min(0.45, Math.max(0.08, Math.sqrt(Math.max(forceN, 10) / 300) * 0.35));
    const modes = [
      [f0, 1.0, 2.2],
      [f0 * 1.006, 0.45, 2.4],
      [f0 * 1.54, 0.55, 1.5],
      [f0 * 2.38, 0.32, 0.9],
      [f0 * 3.15, 0.18, 0.5],
    ];
    const az = (octant * 45 * Math.PI) / 180;
    const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, Math.sin(az) * 0.7)), now);
      pan.connect(this.ctx.destination);
    }
    const dst = pan || this.ctx.destination;
    for (const [freq, amp, tau] of modes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainScale * amp, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + tau);
      osc.connect(g);
      g.connect(dst);
      osc.start(now);
      osc.stop(now + tau + 0.05);
    }
  }

  playYajiClick() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const freq of [2150, 3420]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  playLockoutSeat() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const [freq, amp, tau] of [[108, 0.25, 0.25], [238, 0.16, 0.16], [512, 0.08, 0.09]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + tau);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + tau + 0.03);
    }
  }
}

export class WasmSeismoscope {
  constructor(exports, outPtr) {
    this.ex = exports;
    this.mem = exports.memory;
    this.outPtr = outPtr;
    this.sim = exports.sim_create();
    this.lastTelemetry = this.step(0.001);
  }

  destroy() {
    if (this.sim) {
      this.ex.sim_destroy(this.sim);
      this.sim = 0;
    }
  }

  reset() {
    this.ex.sim_reset(this.sim);
    this.lastTelemetry = this.step(0.0);
  }

  configure(period_s, gap_mm, lockout, wangMode) {
    this.ex.sim_configure(this.sim, period_s, gap_mm, lockout ? 1 : 0, wangMode ? 1 : 0);
    this.lastTelemetry = this.step(0.0);
  }

  triggerQuake(dist_km, baz_deg, mw, strikeSlip = false, polarity = 1.0, ssPhiDeg = 0.0) {
    this.ex.sim_trigger_quake(this.sim, dist_km, baz_deg, mw, strikeSlip ? 1 : 0, polarity, ssPhiDeg);
  }

  triggerLatLon(lat, lon, mw, strikeSlip = false, polarity = 1.0, ssPhiDeg = 0.0) {
    this.ex.sim_trigger_latlon(this.sim, lat, lon, mw, strikeSlip ? 1 : 0, polarity, ssPhiDeg);
  }

  triggerNoise(kindInt) {
    this.ex.sim_trigger_noise(this.sim, kindInt);
  }

  manualAccel(ax, ay) {
    this.ex.sim_manual_accel(this.sim, ax, ay);
  }

  step(dt) {
    this.ex.sim_step(this.sim, dt, this.outPtr);
    const f64 = new Float64Array(this.mem.buffer, this.outPtr, 80);
    const i32 = new Int32Array(this.mem.buffer, this.outPtr, 160);
    const badao = [];
    const jaws = [];
    const balls = [];
    for (let k = 0; k < 8; k++) {
      badao.push(f64[20 + k]);
      jaws.push(f64[28 + k]);
      balls.push([f64[36 + k * 3], f64[36 + k * 3 + 1], f64[36 + k * 3 + 2]]);
    }
    this.lastTelemetry = {
      t: f64[0],
      ux: f64[1], uy: f64[2], uz: f64[3],
      qx: f64[6], qy: f64[7],
      duzhuMaxMm: f64[8],
      postLockMaxMm: f64[9],
      lockoutZ: f64[10],
      lockoutTripped: i32[22] !== 0,
      lockoutSeated: i32[23] !== 0,
      teaRippleMm: f64[12],
      teaPeakMm: f64[13],
      peakAccelGal: f64[14],
      peakDispMm: f64[15],
      dropCount: i32[32],
      firstDropOctant: i32[33],
      dropMask: i32[34],
      settledMask: i32[35],
      periodS: f64[18],
      gapMm: f64[19],
      badao,
      jaws,
      balls,
      eventFlags: i32[120],
      lastHitOctant: i32[121],
      lastHitForceN: f64[61],
    };
    return this.lastTelemetry;
  }
}

export async function loadWasmSeismoscope(wasmUrl = './duzhu_core.wasm') {
  const resp = await fetch(wasmUrl);
  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const mem = instance.exports.memory;
  const oldPages = mem.grow(1);
  return new WasmSeismoscope(instance.exports, oldPages * 65536);
}

// ---------------- Lightweight Pure-WebGL2 3D PBR Cutaway Renderer ----------------

function mat4Identity() {
  return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c*4 + r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
    }
  }
  return out;
}

function mat4Persp(fovyRad, aspect, near, far) {
  const f = 1 / Math.tan(fovyRad * 0.5);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(eye, tgt, up = [0, 0, 1]) {
  let fx = tgt[0] - eye[0], fy = tgt[1] - eye[1], fz = tgt[2] - eye[2];
  let fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  let sx = fy * up[2] - fz * up[1], sy = fz * up[0] - fx * up[2], sz = fx * up[1] - fy * up[0];
  let sl = Math.hypot(sx, sy, sz) || 1;
  sx /= sl; sy /= sl; sz /= sl;
  const ux = sy * fz - sz * fy, uy = sz * fx - sx * fz, uz = sx * fy - sy * fx;
  return new Float32Array([
    sx, ux, -fx, 0,
    sy, uy, -fy, 0,
    sz, uz, -fz, 0,
    -(sx*eye[0]+sy*eye[1]+sz*eye[2]),
    -(ux*eye[0]+uy*eye[1]+uz*eye[2]),
    fx*eye[0]+fy*eye[1]+fz*eye[2],
    1,
  ]);
}

function mat4TRS(pos, rotEulerXYZ = [0, 0, 0], scale = [1, 1, 1]) {
  const [rx, ry, rz] = rotEulerXYZ;
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  // Z * Y * X
  const m00 = cy * cz * scale[0];
  const m01 = (cz * sx * sy - cx * sz) * scale[1];
  const m02 = (cx * cz * sy + sx * sz) * scale[2];
  const m10 = cy * sz * scale[0];
  const m11 = (cx * cz + sx * sy * sz) * scale[1];
  const m12 = (cx * sy * sz - cz * sx) * scale[2];
  const m20 = -sy * scale[0];
  const m21 = cy * sx * scale[1];
  const m22 = cx * cy * scale[2];
  return new Float32Array([
    m00, m10, m20, 0,
    m01, m11, m21, 0,
    m02, m12, m22, 0,
    pos[0], pos[1], pos[2], 1,
  ]);
}

function buildMeshNormals(positions, indices) {
  const norms = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3, ib = indices[i + 1] * 3, ic = indices[i + 2] * 3;
    const ax = positions[ib] - positions[ia], ay = positions[ib + 1] - positions[ia + 1], az = positions[ib + 2] - positions[ia + 2];
    const bx = positions[ic] - positions[ia], by = positions[ic + 1] - positions[ia + 1], bz = positions[ic + 2] - positions[ia + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    norms[ia] += nx; norms[ia + 1] += ny; norms[ia + 2] += nz;
    norms[ib] += nx; norms[ib + 1] += ny; norms[ib + 2] += nz;
    norms[ic] += nx; norms[ic + 1] += ny; norms[ic + 2] += nz;
  }
  for (let i = 0; i < norms.length; i += 3) {
    const l = Math.hypot(norms[i], norms[i + 1], norms[i + 2]) || 1;
    norms[i] /= l; norms[i + 1] /= l; norms[i + 2] /= l;
  }
  return norms;
}

function createBoxGeom(sx, sy, sz, ox = 0, oy = 0, oz = 0) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const p = [
    -hx+ox,-hy+oy,-hz+oz,  hx+ox,-hy+oy,-hz+oz,  hx+ox, hy+oy,-hz+oz, -hx+ox, hy+oy,-hz+oz,
    -hx+ox,-hy+oy, hz+oz,  hx+ox,-hy+oy, hz+oz,  hx+ox, hy+oy, hz+oz, -hx+ox, hy+oy, hz+oz,
  ];
  const idx = [
    0,2,1, 0,3,2, 4,5,6, 4,6,7,
    0,1,5, 0,5,4, 2,3,7, 2,7,6,
    0,4,7, 0,7,3, 1,2,6, 1,6,5,
  ];
  return { pos: new Float32Array(p), idx: new Uint16Array(idx) };
}

function createCylGeom(rBot, rTop, h, seg = 24, zBase = 0) {
  const pos = [];
  const idx = [];
  pos.push(0, 0, zBase, 0, 0, zBase + h);
  for (let i = 0; i < seg; i++) {
    const a = (2 * Math.PI * i) / seg;
    pos.push(rBot * Math.cos(a), rBot * Math.sin(a), zBase);
  }
  for (let i = 0; i < seg; i++) {
    const a = (2 * Math.PI * i) / seg;
    pos.push(rTop * Math.cos(a), rTop * Math.sin(a), zBase + h);
  }
  for (let i = 0; i < seg; i++) {
    const inxt = (i + 1) % seg;
    const b0 = 2 + i, b1 = 2 + inxt, t0 = 2 + seg + i, t1 = 2 + seg + inxt;
    idx.push(0, b1, b0, 1, t0, t1, b0, b1, t1, b0, t1, t0);
  }
  return { pos: new Float32Array(pos), idx: new Uint16Array(idx) };
}

function createSphereGeom(r, uSeg = 16, vSeg = 12) {
  const pos = [];
  const idx = [];
  for (let iv = 0; iv <= vSeg; iv++) {
    const v = iv / vSeg;
    const phi = -Math.PI * 0.5 + Math.PI * v;
    const cp = Math.cos(phi), sp = Math.sin(phi);
    for (let iu = 0; iu <= uSeg; iu++) {
      const th = (2 * Math.PI * iu) / uSeg;
      pos.push(r * cp * Math.cos(th), r * cp * Math.sin(th), r * sp);
    }
  }
  const stride = uSeg + 1;
  for (let iv = 0; iv < vSeg; iv++) {
    for (let iu = 0; iu < uSeg; iu++) {
      const a = iv * stride + iu, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  return { pos: new Float32Array(pos), idx: new Uint16Array(idx) };
}

function urnProfileR(z) {
  const t = (z - 0.05) / 1.92;
  let r = 0.35;
  if (t < 0.08) r = 0.41 - 0.04 * Math.sin((Math.PI * t) / 0.08);
  else if (t < 0.72) r = 0.40 + 0.22 * Math.sin(Math.PI * Math.pow((t - 0.08) / 0.64, 0.85));
  else if (t < 0.90) r = 0.515 - 0.16 * ((t - 0.72) / 0.18);
  else r = 0.355 * Math.cos(0.47 * Math.PI * Math.min(1, (t - 0.90) / 0.10));
  for (const [bz, amp, wid] of [[0.36, 0.013, 0.025], [0.96, 0.016, 0.032], [1.36, 0.015, 0.026]]) {
    r += amp * Math.exp(-Math.pow((z - bz) / wid, 2));
  }
  return Math.max(0.025, r);
}

function createUrnCutawayGeom() {
  const nAz = 64, nZ = 28;
  const pos = [];
  const norm = [];
  const idx = [];
  const wall = 0.030;
  const zVals = [];
  for (let iz = 0; iz < nZ; iz++) zVals.push(0.05 + (1.92 * iz) / (nZ - 1));
  const solid = [];
  for (let iz = 0; iz < nZ - 1; iz++) {
    const zc = 0.5 * (zVals[iz] + zVals[iz + 1]);
    const row = [];
    for (let ia = 0; ia < nAz; ia++) {
      const azDeg = ((ia + 0.5) * 360) / nAz;
      row.push(!((azDeg >= 126 && azDeg <= 248) && (zc >= 0.24 && zc <= 1.34)));
    }
    solid.push(row);
  }
  const slopeR = (z) => (urnProfileR(z + 0.01) - urnProfileR(z - 0.01)) / 0.02;
  const wallNorm = (a, z, sign) => {
    const dr = slopeR(z);
    const len = Math.hypot(1.0, dr) || 1;
    const nr = sign / len, nz = (-dr * sign) / len;
    return [nr * Math.sin(a), nr * Math.cos(a), nz];
  };
  const addFlatQuad = (p0, p1, p2, p3) => {
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = pos.length / 3;
    pos.push(...p0, ...p1, ...p2, ...p3);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const addSmoothQuad = (p0, p1, p2, p3, n0, n1, n2, n3) => {
    const base = pos.length / 3;
    pos.push(...p0, ...p1, ...p2, ...p3);
    norm.push(...n0, ...n1, ...n2, ...n3);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const pt = (r, a, z) => [r * Math.sin(a), r * Math.cos(a), z];
  for (let iz = 0; iz < nZ - 1; iz++) {
    const z0 = zVals[iz], z1 = zVals[iz + 1];
    const ro0 = urnProfileR(z0), ro1 = urnProfileR(z1);
    const ri0 = Math.max(0.01, ro0 - wall), ri1 = Math.max(0.01, ro1 - wall);
    for (let ia = 0; ia < nAz; ia++) {
      if (!solid[iz][ia]) continue;
      const ian = (ia + 1) % nAz;
      const a0 = (2 * Math.PI * ia) / nAz, a1 = (2 * Math.PI * ian) / nAz;
      const o00 = pt(ro0, a0, z0), o01 = pt(ro0, a1, z0), o11 = pt(ro1, a1, z1), o10 = pt(ro1, a0, z1);
      const i00 = pt(ri0, a0, z0), i01 = pt(ri0, a1, z0), i11 = pt(ri1, a1, z1), i10 = pt(ri1, a0, z1);
      addSmoothQuad(o00, o10, o11, o01, wallNorm(a0, z0, 1), wallNorm(a0, z1, 1), wallNorm(a1, z1, 1), wallNorm(a1, z0, 1));
      addSmoothQuad(i00, i01, i11, i10, wallNorm(a0, z0, -1), wallNorm(a1, z0, -1), wallNorm(a1, z1, -1), wallNorm(a0, z1, -1));
      if (iz === 0 || !solid[iz - 1][ia]) addFlatQuad(o00, o01, i01, i00);
      if (iz === nZ - 2 || !solid[iz + 1][ia]) addFlatQuad(o10, i10, i11, o11);
      if (!solid[iz][(ia - 1 + nAz) % nAz]) addFlatQuad(o00, i00, i10, o10);
      if (!solid[iz][ian]) addFlatQuad(o01, o11, i11, i01);
    }
  }
  return { pos: new Float32Array(pos), norm: new Float32Array(norm), idx: new Uint16Array(idx) };
}

function createDragonHeadGeom() {
  // Loft smooth S-curve dragon neck + snout along +X
  const pts = [
    [0.50, 0, 1.38], [0.55, 0, 1.40], [0.59, 0, 1.445],
    [0.625, 0, 1.47], [0.66, 0, 1.47], [0.688, 0, 1.462],
  ];
  const rs = [0.050, 0.040, 0.036, 0.038, 0.030, 0.019];
  const nR = 10;
  const pos = [];
  const idx = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], r = rs[i];
    for (let j = 0; j < nR; j++) {
      const a = (2 * Math.PI * j) / nR;
      pos.push(p[0], p[1] + r * Math.cos(a), p[2] + r * 0.92 * Math.sin(a));
    }
  }
  for (let i = 0; i < pts.length - 1; i++) {
    for (let j = 0; j < nR; j++) {
      const jn = (j + 1) % nR;
      const a = i * nR + j, b = i * nR + jn, c = (i + 1) * nR + jn, d = (i + 1) * nR + j;
      idx.push(a, b, c, a, c, d);
    }
  }
  return { pos: new Float32Array(pos), idx: new Uint16Array(idx) };
}

export class SeismoscopeView3D {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 not available');
    this.gl = gl;

    // Camera orbit angles (default looking cleanly into South-Southwest cutaway + West dragon!)
    this.camYaw = -2.22;
    this.camPitch = 0.24;
    this.camDist = 3.55;
    this.camTarget = [-0.10, 0.0, 0.88];
    this.viewPreset = 'observatory';

    this._initProgram();
    this._initMeshes();
  }

  setPreset(name) {
    this.viewPreset = name;
    if (name === 'observatory') {
      this.camYaw = -1.78; this.camPitch = 0.24; this.camDist = 3.55; this.camTarget = [-0.08, 0.0, 0.88];
    } else if (name === 'cutaway') {
      this.camYaw = -1.74; this.camPitch = 0.14; this.camDist = 1.95; this.camTarget = [0.0, 0.0, 0.72];
    } else if (name === 'west') {
      this.camYaw = -2.28; this.camPitch = 0.22; this.camDist = 2.75; this.camTarget = [-0.36, 0.0, 0.74];
    } else if (name === 'compass') {
      this.camYaw = -1.92; this.camPitch = 0.94; this.camDist = 3.05; this.camTarget = [-0.15, 0.0, 0.22];
    }
  }

  _initProgram() {
    const gl = this.gl;
    const vs = `#version 300 es
      layout(location=0) in vec3 aPos;
      layout(location=1) in vec3 aNorm;
      uniform mat4 uMVP;
      uniform mat4 uModel;
      out vec3 vWPos;
      out vec3 vWNorm;
      void main() {
        vec4 wp = uModel * vec4(aPos, 1.0);
        vWPos = wp.xyz;
        vWNorm = mat3(uModel) * aNorm;
        gl_Position = uMVP * wp;
      }`;
    const fs = `#version 300 es
      precision highp float;
      in vec3 vWPos;
      in vec3 vWNorm;
      uniform vec3 uCamPos;
      uniform vec3 uColor;
      uniform float uMetal;
      uniform float uRough;
      uniform float uEmissive;
      out vec4 fragColor;
      void main() {
        vec3 N = normalize(vWNorm);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(uCamPos - vWPos);
        vec3 L1 = normalize(vec3(-0.65, -0.75, 0.72));
        vec3 L2 = normalize(vec3(0.55, 0.65, 0.55));
        vec3 L3 = normalize(vec3(0.05, -0.25, 0.85)); // internal chamber warm bounce

        float ndl1 = max(dot(N, L1), 0.0);
        float ndl2 = max(dot(N, L2), 0.0);
        float ndl3 = max(dot(N, L3), 0.0) * (length(vWPos.xy) < 0.55 ? 1.2 : 0.25);

        vec3 H1 = normalize(L1 + V);
        vec3 H2 = normalize(L2 + V);
        float shin = mix(128.0, 12.0, uRough);
        float spec1 = pow(max(dot(N, H1), 0.0), shin) * (1.2 - uRough * 0.7);
        float spec2 = pow(max(dot(N, H2), 0.0), shin * 0.6) * 0.4;

        vec3 skyAmb = mix(vec3(0.09, 0.08, 0.07), vec3(0.24, 0.21, 0.17), 0.5 + 0.5 * N.z);
        vec3 diff = uColor * (1.0 - uMetal * 0.65);
        vec3 specCol = mix(vec3(0.18), uColor * 1.15, uMetal);

        vec3 lit = diff * (skyAmb + vec3(1.15, 0.96, 0.72) * ndl1 + vec3(0.35, 0.45, 0.62) * ndl2 + vec3(1.0, 0.78, 0.48) * ndl3 * 0.65)
                 + specCol * (vec3(1.2, 1.0, 0.76) * spec1 + vec3(0.55, 0.70, 0.92) * spec2)
                 + uColor * uEmissive;

        // Subtle courtyard floor horizon fog
        float dist = length(uCamPos - vWPos);
        lit = mix(lit, vec3(0.05, 0.055, 0.07), clamp((dist - 5.5) / 14.0, 0.0, 0.7));
        // ACES-like tone map & gamma
        lit = (lit * (2.51 * lit + 0.03)) / (lit * (2.43 * lit + 0.59) + 0.14);
        fragColor = vec4(pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
      }`;
    const comp = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, comp(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, comp(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    this.uMVP = gl.getUniformLocation(prog, 'uMVP');
    this.uModel = gl.getUniformLocation(prog, 'uModel');
    this.uCamPos = gl.getUniformLocation(prog, 'uCamPos');
    this.uColor = gl.getUniformLocation(prog, 'uColor');
    this.uMetal = gl.getUniformLocation(prog, 'uMetal');
    this.uRough = gl.getUniformLocation(prog, 'uRough');
    this.uEmissive = gl.getUniformLocation(prog, 'uEmissive');
  }

  _uploadGeom(g) {
    const gl = this.gl;
    const norms = g.norm || buildMeshNormals(g.pos, g.idx);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbP = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbP);
    gl.bufferData(gl.ARRAY_BUFFER, g.pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const vbN = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbN);
    gl.bufferData(gl.ARRAY_BUFFER, norms, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: g.idx.length };
  }

  _initMeshes() {
    this.mPlinth = this._uploadGeom(createCylGeom(1.02, 0.98, 0.08, 8, -0.02));
    this.mFloor = this._uploadGeom(createCylGeom(8.5, 8.5, 0.04, 32, -0.06));
    this.mUrn = this._uploadGeom(createUrnCutawayGeom());
    this.mFinial = this._uploadGeom(createSphereGeom(0.075, 16, 10));
    this.mShaft = this._uploadGeom(createCylGeom(0.022, 0.022, 1.56, 16, -1.06));
    this.mTopBob = this._uploadGeom(createCylGeom(0.14, 0.125, 0.14, 24, 0.41));
    this.mBotBob = this._uploadGeom(createCylGeom(0.135, 0.125, 0.16, 24, -0.92));
    this.mNeck = this._uploadGeom(createCylGeom(0.041, 0.041, 0.030, 20, -0.705));
    this.mStriker = this._uploadGeom(createCylGeom(0.055, 0.055, 0.036, 20, -1.07));
    this.mLockCollar = this._uploadGeom(createCylGeom(0.084, 0.074, 0.036, 24, -0.018));
    this.mBadao = this._uploadGeom(createBoxGeom(0.16, 0.018, 0.018, 0.14, 0, 0.27));
    this.mDragon = this._uploadGeom(createDragonHeadGeom());
    this.mJaw = this._uploadGeom(createBoxGeom(0.115, 0.038, 0.014, 0.028, 0, -0.012));
    this.mToad = this._uploadGeom(createCylGeom(0.088, 0.076, 0.11, 12, 0.04));
    this.mBall = this._uploadGeom(createSphereGeom(0.025, 16, 12));
    this.mTeaBowl = this._uploadGeom(createCylGeom(0.062, 0.092, 0.095, 24, 0.0));
    this.mTeaWater = this._uploadGeom(createCylGeom(0.080, 0.080, 0.008, 24, 0.088));
    this.mAzRay = this._uploadGeom(createBoxGeom(0.52, 0.016, 0.006, 0.64, 0, 0.062));
  }

  _draw(vp, mesh, model, color, metal, rough, emissive = 0.0) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uMVP, false, vp);
    gl.uniformMatrix4fv(this.uModel, false, model);
    gl.uniform3fv(this.uColor, color);
    gl.uniform1f(this.uMetal, metal);
    gl.uniform1f(this.uRough, rough);
    gl.uniform1f(this.uEmissive, emissive);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  render(tel, highlightOct = -1) {
    const gl = this.gl;
    const w = this.canvas.width, h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.04, 0.045, 0.055, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const aspect = w / Math.max(1, h);
    const camX = this.camTarget[0] + this.camDist * Math.cos(this.camPitch) * Math.cos(this.camYaw);
    const camY = this.camTarget[1] + this.camDist * Math.cos(this.camPitch) * Math.sin(this.camYaw);
    const camZ = this.camTarget[2] + this.camDist * Math.sin(this.camPitch);
    const eye = [camX, camY, Math.max(0.15, camZ)];
    const proj = mat4Persp((aspect < 0.85 ? 48 : 38) * Math.PI / 180, aspect, 0.05, 40.0);
    const view = mat4LookAt(eye, this.camTarget);
    const vp = mat4Mul(proj, view);

    gl.useProgram(this.prog);
    gl.uniform3fv(this.uCamPos, eye);

    const basePos = [tel.ux * 2.5, tel.uy * 2.5, tel.uz * 2.5];
    const baseM = mat4TRS(basePos);

    // Courtyard floor & dark bluestone Bagua plinth
    this._draw(vp, this.mFloor, mat4Identity(), [0.10, 0.095, 0.09], 0.0, 0.78);
    this._draw(vp, this.mPlinth, baseM, [0.11, 0.125, 0.15], 0.05, 0.65);

    // Bronze cutaway urn + finial
    const patina = [0.28, 0.21, 0.11];
    const gold = [0.85, 0.62, 0.23];
    const collarCol = tel.lockoutSeated ? [0.95, 0.56, 0.18] : [0.58, 0.42, 0.20];
    this._draw(vp, this.mUrn, baseM, patina, 0.92, 0.36);
    this._draw(vp, this.mFinial, mat4TRS([basePos[0], basePos[1], basePos[2] + 2.02]), gold, 0.96, 0.20);

    // Counterpoised duzhu pillar pivoted at Z_PIVOT = 1.32
    // Visual tilt amplified mildly (x2.0) when < 0.02 rad so subtle 6 mm seismic swings read legibly on phone screens!
    const rx = (tel.qy / 1.05);
    const ry = -(tel.qx / 1.05);
    const duzhuM = mat4TRS([basePos[0], basePos[1], basePos[2] + 1.32], [rx * 2.0, ry * 2.0, 0]);
    this._draw(vp, this.mShaft, duzhuM, gold, 0.96, 0.22);
    this._draw(vp, this.mTopBob, duzhuM, patina, 0.92, 0.32);
    this._draw(vp, this.mBotBob, duzhuM, patina, 0.92, 0.32);
    this._draw(vp, this.mNeck, duzhuM, gold, 0.96, 0.18);
    this._draw(vp, this.mStriker, duzhuM, gold, 0.98, 0.15);

    // 3.5 kg Lockout Drop-Collar around Z_NECK (0.64) + lockoutZ
    const lockM = mat4TRS([basePos[0], basePos[1], basePos[2] + 0.64 + tel.lockoutZ]);
    this._draw(vp, this.mLockCollar, lockM, collarCol, 0.94, 0.24, tel.lockoutSeated ? 0.08 : 0.0);

    // 8 Dragons, Jaws, Badao pins, Toads, Bagua compass rays, and Bronze Balls
    for (let k = 0; k < 8; k++) {
      const az = (k * 45 * Math.PI) / 180;
      const ex = Math.sin(az), ey = Math.cos(az);
      const rotZ = Math.atan2(ey, ex);
      const dropped = (tel.dropMask & (1 << k)) !== 0;
      const hl = k === highlightOct || dropped;

      const azM = mat4TRS(basePos, [0, 0, rotZ]);
      this._draw(vp, this.mAzRay, azM, hl ? [0.95, 0.72, 0.26] : [0.55, 0.42, 0.20], 0.95, 0.25, hl ? 0.18 : 0.0);
      this._draw(vp, this.mDragon, azM, patina, 0.92, 0.34);

      const badaoM = mat4TRS([basePos[0] + tel.badao[k] * ex, basePos[1] + tel.badao[k] * ey, basePos[2]], [0, 0, rotZ]);
      this._draw(vp, this.mBadao, badaoM, gold, 0.96, 0.20);

      const hx = basePos[0] + 0.615 * ex, hy = basePos[1] + 0.615 * ey, hz = basePos[2] + 1.44;
      const jawM = mat4TRS([hx, hy, hz], [0, tel.jaws[k], rotZ]);
      this._draw(vp, this.mJaw, jawM, patina, 0.92, 0.35);

      const toadM = mat4TRS([basePos[0] + 0.765 * ex, basePos[1] + 0.765 * ey, basePos[2]], [0, 0, rotZ]);
      this._draw(vp, this.mToad, toadM, hl ? [0.42, 0.31, 0.16] : patina, 0.92, 0.36, hl ? 0.06 : 0.0);

      const bp = tel.balls[k];
      const ballM = mat4TRS([bp[0] + basePos[0], bp[1] + basePos[1], bp[2] + basePos[2]]);
      this._draw(vp, this.mBall, ballM, [0.96, 0.74, 0.26], 0.99, 0.12, dropped ? 0.12 : 0.0);
    }

    // Foreground Celadon Tea Bowl & Rippling Water Surface at (-0.82, -1.05, -0.02)
    const teaM = mat4TRS([basePos[0] - 0.82, basePos[1] - 1.05, basePos[2] - 0.02]);
    this._draw(vp, this.mTeaBowl, teaM, [0.38, 0.56, 0.48], 0.05, 0.18);
    const rip = Math.min(1.0, tel.teaRippleMm / 2.0);
    const waterScale = [1.0 + 0.02 * rip * Math.sin(tel.t * 36), 1.0 + 0.02 * rip * Math.cos(tel.t * 28), 1.0 + 0.8 * rip];
    const waterM = mat4TRS([basePos[0] - 0.82, basePos[1] - 1.05, basePos[2] - 0.02], [0.05 * rip * Math.sin(tel.t * 24), 0.05 * rip * Math.cos(tel.t * 20), 0], waterScale);
    this._draw(vp, this.mTeaWater, waterM, [0.64 + 0.22 * rip, 0.52 + 0.18 * rip, 0.22 + 0.12 * rip], 0.25, 0.04, 0.06 * rip);
  }
}
