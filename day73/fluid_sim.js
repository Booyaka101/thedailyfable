// Real-time 2D Bipolar Navier-Stokes & Taylor-Couette Lagrangian particle engine for Day 73 UNSTIRRED.
// Runs identically in browsers and Node.js using Python-solved velocity tables in DAY73_VEL.

import { DAY73_VEL } from './vel_fields.js';

export const GLYCERIN_BASE = [0.955, 0.928, 0.872];
export const SIGMA = [
  [2.75, 1.95, 0.25], // 0: Prussian / Ultramarine
  [0.18, 2.55, 2.85], // 1: Vermilion
  [0.14, 0.72, 2.45], // 2: Raw Ochre
];

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
function disc(x, y, cx, cy, r, aa = 0.014) {
  return 1 - smoothstep(-aa, aa, Math.hypot(x - cx, y - cy) - r);
}
function ring(x, y, cx, cy, r0, r1, aa = 0.014) {
  const r = Math.hypot(x - cx, y - cy);
  return 1 - smoothstep(-aa, aa, Math.max(r0 - r, r - r1));
}
function segment(x, y, x0, y0, x1, y1, hw, aa = 0.012) {
  const vx = x1 - x0, vy = y1 - y0;
  const wx = x - x0, wy = y - y0;
  const vv = vx * vx + vy * vy + 1e-12;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / vv));
  return 1 - smoothstep(-aa, aa, Math.hypot(wx - t * vx, wy - t * vy) - hw);
}

export function sampleEmblemJS(name, X, Y) {
  let c0 = 0, c1 = 0, c2 = 0;
  if (name === 'drops') {
    c0 = Math.max(c0, 0.95 * disc(X, Y, 0.50, 0.14, 0.085));
    c1 = Math.max(c1, 0.95 * disc(X, Y, 0.675, 0.00, 0.095));
    c2 = Math.max(c2, 0.95 * disc(X, Y, 0.85, -0.14, 0.085));
    const bar = segment(X, Y, 0.0, 0.43, 0.0, 0.91, 0.028);
    c0 = Math.max(c0, 0.95 * bar);
    c1 = Math.max(c1, 0.35 * bar);
  } else if (name === 'sun') {
    const cx = 0.535, cy = 0.0;
    const u = X - cx, v = Y - cy;
    const ang = Math.atan2(v, u);
    const arcM = ring(X, Y, cx, cy, 0.295, 0.350) * smoothstep(-0.35, -0.15, Math.sin(ang + 0.25));
    c0 = Math.max(c0, 0.96 * arcM);
    let rayM = 0;
    for (let k = 0; k < 7; k++) {
      const th = -0.35 + k * ((2 * Math.PI) / 7);
      let rOut = Math.sin(th) > 0 ? 0.335 : 0.255;
      if (k === 2) rOut = 0.375;
      rayM = Math.max(rayM, segment(u, v, 0.145 * Math.cos(th), 0.145 * Math.sin(th), rOut * Math.cos(th), rOut * Math.sin(th), 0.021));
    }
    c0 = Math.max(c0, 0.88 * rayM);
    c2 = Math.max(c2, 0.30 * rayM);
    const sRing = ring(u, v, -0.025, 0.035, 0.080, 0.175);
    c2 = Math.max(c2, 0.98 * sRing);
    c1 = Math.max(c1, 0.22 * sRing);
    c0 = Math.max(c0, 0.96 * disc(u, v, -0.025, 0.035, 0.052));
    const pip = disc(u, v, -0.125, 0.220, 0.068);
    c1 = Math.max(c1, 1.0 * pip);
    if (pip > 0.3) c0 = c0 * (1 - 0.85 * pip);
    const blade = segment(u, v, -0.025, 0.035, 0.255, 0.165, 0.026);
    c1 = Math.max(c1, 0.85 * blade);
    c2 = Math.max(c2, 0.90 * blade);
  } else if (name === 'moon') {
    const cx = 0.535, cy = 0.0;
    const u = X - cx, v = Y - cy;
    const om = disc(u, v, -0.035, 0.065, 0.280);
    const cm = disc(u, v, 0.085, -0.015, 0.215);
    const cres = Math.max(0, Math.min(1, om * (1 - cm)));
    c1 = Math.max(c1, 1.0 * cres);
    c2 = Math.max(c2, 0.25 * cres);
    const sx = 0.145, sy = -0.145;
    const star = Math.max(
      segment(u, v, sx, sy - 0.125, sx, sy + 0.125, 0.026),
      segment(u, v, sx - 0.125, sy, sx + 0.125, sy, 0.026),
      disc(u, v, sx, sy, 0.055)
    );
    c0 = Math.max(c0, 0.98 * star);
    const sat = disc(u, v, 0.205, 0.215, 0.055);
    c2 = Math.max(c2, 0.96 * sat);
    c1 = Math.max(c1, 0.18 * sat);
  }
  return [Math.min(1.25, c0), Math.min(1.25, c1), Math.min(1.25, c2)];
}

export class FluidVatSim {
  constructor(opts = {}) {
    this.R1 = DAY73_VEL.R1;
    this.R2 = DAY73_VEL.R2;
    this.e = DAY73_VEL.e;
    this.a = DAY73_VEL.a;
    this.xc2 = DAY73_VEL.xc2;
    this.xi2 = DAY73_VEL.xi2;
    this.xi1 = DAY73_VEL.xi1;
    this.nx = DAY73_VEL.nx;
    this.ny = DAY73_VEL.ny;
    this.dxi = (this.xi1 - this.xi2) / (this.nx - 1);
    this.deta = (2 * Math.PI) / this.ny;
    this.invDxi = 1 / this.dxi;
    this.invDeta = 1 / this.deta;

    // Decode int16 velocity tables into Float32Arrays (padded ny+1 for wrap)
    this.tables = {};
    for (const [k, obj] of Object.entries(DAY73_VEL.fields)) {
      const xd = new Float32Array(this.nx * (this.ny + 1));
      const ed = new Float32Array(this.nx * (this.ny + 1));
      const sc = obj.s / 32767.0;
      for (let i = 0; i < this.nx; i++) {
        for (let j = 0; j < this.ny; j++) {
          const idxSrc = i * this.ny + j;
          const idxDst = i * (this.ny + 1) + j;
          xd[idxDst] = obj.x[idxSrc] * sc;
          ed[idxDst] = obj.e[idxSrc] * sc;
        }
        xd[i * (this.ny + 1) + this.ny] = xd[i * (this.ny + 1)];
        ed[i * (this.ny + 1) + this.ny] = ed[i * (this.ny + 1)];
      }
      this.tables[k] = { xd, ed };
    }

    this.nParticles = opts.nParticles || 42000;
    this.rasterRes = opts.rasterRes || 270;
    this.px = new Float32Array(this.nParticles);
    this.py = new Float32Array(this.nParticles);
    this.pxi = new Float32Array(this.nParticles);
    this.peta = new Float32Array(this.nParticles);
    this.c0 = new Float32Array(this.nParticles);
    this.c1 = new Float32Array(this.nParticles);
    this.c2 = new Float32Array(this.nParticles);

    // Raster accumulation buffers for NCC and display
    const R2_sq = this.rasterRes * this.rasterRes;
    this.accC0 = new Float32Array(R2_sq);
    this.accC1 = new Float32Array(R2_sq);
    this.accC2 = new Float32Array(R2_sq);
    this.accW = new Float32Array(R2_sq);
    this.curGridC = new Float32Array(R2_sq * 3);
    this.refSun = null;
    this.refMoon = null;
    this.refDrops = null;

    this.concentric = false;
    this.fluidKind = 'glyc'; // 'glyc' | 'oil' | 'water'
    this.diffusivity = 0.0;
    this.theta1 = 0.0;
    this.theta2 = 0.0;
    this.swirl1 = 0.0;
    this.swirl2 = 0.0;
    this.moonStamped = false;
    this.rngState = 73101;
    this.trialId = 2;

    this.setTrial(2);
  }

  _rand() {
    // Deterministic xorshift32
    let x = this.rngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return ((x >>> 0) + 0.5) / 4294967296;
  }

  _randn() {
    const u1 = Math.max(1e-7, this._rand());
    const u2 = this._rand();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  xyToBipolar(x, y) {
    const xr = x + this.xc2;
    const numR = xr + this.a;
    const denR = xr - this.a;
    const r2Num = numR * numR + y * y;
    const r2Den = Math.max(1e-16, denR * denR + y * y);
    const xi = Math.max(this.xi2, Math.min(this.xi1, 0.5 * Math.log(Math.max(1e-16, r2Num / r2Den))));
    let eta = -(Math.atan2(y, numR) - Math.atan2(y, denR));
    const twoPi = 2 * Math.PI;
    eta = ((eta % twoPi) + twoPi) % twoPi;
    return [xi, eta];
  }

  bipolarToXY(xi, eta) {
    const d = Math.cosh(xi) - Math.cos(eta);
    return [this.a * Math.sinh(xi) / d - this.xc2, (this.a * Math.sin(eta)) / d];
  }

  _seedParticles(concentric) {
    this.rngState = 73101;
    const eUse = concentric ? 0.0 : this.e;
    const r1sq = this.R1 * this.R1 + 1e-4;
    const r2sq = this.R2 * this.R2 - 1e-4;
    let k = 0;
    // Stratified quasi-uniform rejection sampling inside annulus (plus extra density in active wide-gap region)
    while (k < this.nParticles) {
      const rx = (this._rand() * 2 - 1) * this.R2;
      const ry = (this._rand() * 2 - 1) * this.R2;
      if (rx * rx + ry * ry <= r2sq && (rx + eUse) * (rx + eUse) + ry * ry >= r1sq) {
        this.px[k] = rx;
        this.py[k] = ry;
        if (!concentric) {
          const [xi, eta] = this.xyToBipolar(rx, ry);
          this.pxi[k] = xi;
          this.peta[k] = eta;
        }
        k++;
      }
    }
  }

  _stampEmblem(name, additive = false) {
    for (let k = 0; k < this.nParticles; k++) {
      const [e0, e1, e2] = sampleEmblemJS(name, this.px[k], this.py[k]);
      if (additive) {
        this.c0[k] = Math.min(1.5, this.c0[k] + e0);
        this.c1[k] = Math.min(1.5, this.c1[k] + e1);
        this.c2[k] = Math.min(1.5, this.c2[k] + e2);
      } else {
        this.c0[k] = e0;
        this.c1[k] = e1;
        this.c2[k] = e2;
      }
    }
  }

  _computeRefBuffer(name, concentric) {
    const R = this.rasterRes;
    const eUse = concentric ? 0 : this.e;
    const out = new Float32Array(R * R * 3);
    const mask = new Uint8Array(R * R);
    for (let iy = 0; iy < R; iy++) {
      const Y = 1.02 - (2.04 * (iy + 0.5)) / R;
      for (let ix = 0; ix < R; ix++) {
        const X = -1.02 + (2.04 * (ix + 0.5)) / R;
        const idx = iy * R + ix;
        if (X * X + Y * Y <= 0.999 * 0.999 && (X + eUse) * (X + eUse) + Y * Y >= 0.351 * 0.351) {
          mask[idx] = 1;
          const [e0, e1, e2] = sampleEmblemJS(name, X, Y);
          out[idx * 3] = e0;
          out[idx * 3 + 1] = e1;
          out[idx * 3 + 2] = e2;
        }
      }
    }
    return { data: out, mask };
  }

  setTrial(trialId) {
    this.trialId = trialId;
    this.theta1 = 0.0;
    this.theta2 = 0.0;
    this.swirl1 = 0.0;
    this.swirl2 = 0.0;
    this.moonStamped = false;

    if (trialId === 1) {
      this.concentric = true;
      this.fluidKind = 'glyc';
      this.diffusivity = 0.0;
    } else if (trialId === 2) {
      this.concentric = false;
      this.fluidKind = 'glyc';
      this.diffusivity = 0.0;
    } else if (trialId === 3) {
      this.concentric = false;
      this.fluidKind = 'water';
      this.diffusivity = 0.0;
    } else if (trialId === 4) {
      this.concentric = false;
      this.fluidKind = 'glyc';
      this.diffusivity = 0.0005;
    } else {
      this.concentric = false;
      this.fluidKind = 'glyc';
      this.diffusivity = 0.0;
    }

    this._seedParticles(this.concentric);
    this._stampEmblem(this.concentric ? 'drops' : 'sun', false);

    if (!this.refDrops) this.refDrops = this._computeRefBuffer('drops', true);
    if (!this.refSun) this.refSun = this._computeRefBuffer('sun', false);
    if (!this.refMoon) this.refMoon = this._computeRefBuffer('moon', false);
  }

  stampMoon() {
    if (this.concentric) return;
    this._stampEmblem('moon', true);
    this.moonStamped = true;
  }

  paintDye(xNorm, yNorm, pigmentIdx = 1, radius = 0.065) {
    const eUse = this.concentric ? 0.0 : this.e;
    if (xNorm * xNorm + yNorm * yNorm > 0.995 * 0.995) return;
    if ((xNorm + eUse) * (xNorm + eUse) + yNorm * yNorm < 0.355 * 0.355) return;
    const r2 = radius * radius;
    const arr = pigmentIdx === 0 ? this.c0 : (pigmentIdx === 1 ? this.c1 : this.c2);
    for (let k = 0; k < this.nParticles; k++) {
      const dx = this.px[k] - xNorm;
      const dy = this.py[k] - yNorm;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2) {
        const w = 1 - Math.sqrt(d2) / radius;
        arr[k] = Math.min(1.4, arr[k] + 0.95 * w);
      }
    }
  }

  _sampleVel(tab, xi, eta) {
    const sx = Math.max(0, Math.min(this.nx - 1.0001, (xi - this.xi2) * this.invDxi));
    const ix = sx | 0;
    const wx = sx - ix;
    const twoPi = 2 * Math.PI;
    const ew = ((eta % twoPi) + twoPi) % twoPi;
    const sy = ew * this.invDeta;
    const iy = Math.min(this.ny - 1, sy | 0);
    const wy = sy - iy;

    const stride = this.ny + 1;
    const b = ix * stride + iy;
    const w00 = (1 - wx) * (1 - wy);
    const w01 = (1 - wx) * wy;
    const w10 = wx * (1 - wy);
    const w11 = wx * wy;
    const xd = tab.xd, ed = tab.ed;
    return [
      w00 * xd[b] + w01 * xd[b + 1] + w10 * xd[b + stride] + w11 * xd[b + stride + 1],
      w00 * ed[b] + w01 * ed[b + 1] + w10 * ed[b + stride] + w11 * ed[b + stride + 1],
    ];
  }

  _advectBipolarTable(tab, dtDimless) {
    const sub = Math.max(1, Math.ceil(Math.abs(dtDimless) / 0.08));
    const h = dtDimless / sub;
    const twoPi = 2 * Math.PI;
    const xi2 = this.xi2, xi1 = this.xi1;
    const n = this.nParticles;
    const pxi = this.pxi, peta = this.peta;
    const D = this.diffusivity;
    const sigScale = D > 0 ? Math.sqrt(2 * D * Math.abs(h)) : 0;

    for (let s = 0; s < sub; s++) {
      for (let k = 0; k < n; k++) {
        let xi = pxi[k], eta = peta[k];
        const [k1x, k1y] = this._sampleVel(tab, xi, eta);
        const [k2x, k2y] = this._sampleVel(tab, Math.max(xi2, Math.min(xi1, xi + 0.5 * h * k1x)), eta + 0.5 * h * k1y);
        const [k3x, k3y] = this._sampleVel(tab, Math.max(xi2, Math.min(xi1, xi + 0.5 * h * k2x)), eta + 0.5 * h * k2y);
        const [k4x, k4y] = this._sampleVel(tab, Math.max(xi2, Math.min(xi1, xi + h * k3x)), eta + h * k3y);
        xi += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
        eta += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);

        if (sigScale > 0) {
          const hs = this.a / Math.max(1e-6, Math.cosh(xi) - Math.cos(eta));
          const nrm = sigScale / hs;
          xi += this._randn() * nrm;
          eta += this._randn() * nrm;
        }
        if (xi < xi2) xi = 2 * xi2 - xi;
        if (xi > xi1) xi = 2 * xi1 - xi;
        pxi[k] = Math.max(xi2, Math.min(xi1, xi));
        peta[k] = ((eta % twoPi) + twoPi) % twoPi;
      }
    }
    for (let k = 0; k < n; k++) {
      const [x, y] = this.bipolarToXY(pxi[k], peta[k]);
      this.px[k] = x;
      this.py[k] = y;
    }
  }

  _advectConcentric(dTh1, dTh2) {
    const R1 = this.R1, R2 = this.R2;
    const R1sq = R1 * R1, R2sq = R2 * R2;
    const denom = R2sq - R1sq;
    const D = this.diffusivity;
    const dtEff = Math.abs(dTh1) * R1 + Math.abs(dTh2) * R2;
    const sig = D > 0 ? Math.sqrt(2 * D * dtEff) : 0;

    for (let k = 0; k < this.nParticles; k++) {
      let x = this.px[k], y = this.py[k];
      let r = Math.hypot(x, y);
      let th = Math.atan2(y, x);
      const rSq = Math.max(R1sq, Math.min(R2sq, r * r));
      const dth = (dTh1 * R1sq * (R2sq - rSq) + dTh2 * R2sq * (rSq - R1sq)) / (rSq * denom);
      th += dth;
      if (sig > 0) {
        r += (D / Math.max(0.1, r)) * dtEff + this._randn() * sig;
        th += (sig / Math.max(0.1, r)) * this._randn();
        if (r < R1) r = 2 * R1 - r;
        if (r > R2) r = 2 * R2 - r;
        r = Math.max(R1 + 1e-4, Math.min(R2 - 1e-4, r));
      }
      this.px[k] = r * Math.cos(th);
      this.py[k] = r * Math.sin(th);
    }
  }

  stepCrank(dTheta1, dTheta2, dtSec = 0.016) {
    this.theta1 += dTheta1;
    this.theta2 += dTheta2;
    if (this.concentric) {
      this._advectConcentric(dTheta1, dTheta2);
      return;
    }

    if (this.fluidKind === 'glyc') {
      if (Math.abs(dTheta1) > 1e-7) {
        this._advectBipolarTable(this.tables.stokes_in, dTheta1 * this.R1);
      }
      if (Math.abs(dTheta2) > 1e-7) {
        this._advectBipolarTable(this.tables.stokes_out, dTheta2 * this.R2);
      }
      return;
    }

    // Finite-Re inertia: split into asymmetric boundary-layer drive + phase-lagged coasting bulk swirl.
    const ds = Math.abs(dTheta1) * this.R1 + Math.abs(dTheta2) * this.R2;
    const isWater = this.fluidKind === 'water';
    const blWeight = isWater ? 0.90 : 0.45;
    const tauDim = isWater ? 2.6 : 0.45;
    const swGain = isWater ? 0.65 : 0.25;

    if (Math.abs(dTheta1) > 1e-7) {
      const tabBL = dTheta1 >= 0 ? this.tables[`${this.fluidKind}_in_p`] : this.tables[`${this.fluidKind}_in_m`];
      this._advectBipolarTable(tabBL, Math.abs(dTheta1) * this.R1 * blWeight);
      if (blWeight < 0.999) {
        this._advectBipolarTable(this.tables.stokes_in, dTheta1 * this.R1 * (1 - blWeight));
      }
    }
    if (Math.abs(dTheta2) > 1e-7) {
      const tabBL = dTheta2 >= 0 ? this.tables[`${this.fluidKind}_out_p`] : this.tables[`${this.fluidKind}_out_m`];
      this._advectBipolarTable(tabBL, Math.abs(dTheta2) * this.R2 * blWeight);
      if (blWeight < 0.999) {
        this._advectBipolarTable(this.tables.stokes_out, dTheta2 * this.R2 * (1 - blWeight));
      }
    }

    const decay = Math.exp(-ds / tauDim);
    this.swirl1 = this.swirl1 * decay + dTheta1 * swGain;
    this.swirl2 = this.swirl2 * decay + dTheta2 * swGain;
    if (ds > 1e-6) {
      const advS = Math.min(0.65, ds * 0.55);
      if (Math.abs(this.swirl1) > 1e-5) {
        this._advectBipolarTable(this.tables.stokes_in, this.swirl1 * this.R1 * advS);
      }
      if (Math.abs(this.swirl2) > 1e-5) {
        this._advectBipolarTable(this.tables.stokes_out, this.swirl2 * this.R2 * advS);
      }
    }
  }

  coastStep(dtSec = 0.016) {
    if (this.concentric || this.fluidKind === 'glyc') return;
    const decay = Math.exp(-dtSec / (this.fluidKind === 'water' ? 0.65 : 0.16));
    const d1 = this.swirl1 * (1 - decay) * 0.55;
    const d2 = this.swirl2 * (1 - decay) * 0.55;
    this.swirl1 *= decay;
    this.swirl2 *= decay;
    if (Math.abs(d1) > 1e-5) this._advectBipolarTable(this.tables.stokes_in, d1 * this.R1);
    if (Math.abs(d2) > 1e-5) this._advectBipolarTable(this.tables.stokes_out, d2 * this.R2);
  }

  rasterize() {
    const R = this.rasterRes;
    this.accC0.fill(0);
    this.accC1.fill(0);
    this.accC2.fill(0);
    this.accW.fill(0);

    const n = this.nParticles;
    const scale = R / 2.04;
    for (let k = 0; k < n; k++) {
      const fx = (this.px[k] + 1.02) * scale - 0.5;
      const fy = (1.02 - this.py[k]) * scale - 0.5;
      const ix = fx | 0;
      const iy = fy | 0;
      if (ix < 0 || ix >= R - 1 || iy < 0 || iy >= R - 1) continue;
      const wx = fx - ix;
      const wy = fy - iy;
      const w00 = (1 - wx) * (1 - wy);
      const w01 = wx * (1 - wy);
      const w10 = (1 - wx) * wy;
      const w11 = wx * wy;
      const c0 = this.c0[k], c1 = this.c1[k], c2 = this.c2[k];
      const idx = iy * R + ix;
      this.accC0[idx] += c0 * w00; this.accC1[idx] += c1 * w00; this.accC2[idx] += c2 * w00; this.accW[idx] += w00;
      this.accC0[idx + 1] += c0 * w01; this.accC1[idx + 1] += c1 * w01; this.accC2[idx + 1] += c2 * w01; this.accW[idx + 1] += w01;
      this.accC0[idx + R] += c0 * w10; this.accC1[idx + R] += c1 * w10; this.accC2[idx + R] += c2 * w10; this.accW[idx + R] += w10;
      this.accC0[idx + R + 1] += c0 * w11; this.accC1[idx + R + 1] += c1 * w11; this.accC2[idx + R + 1] += c2 * w11; this.accW[idx + R + 1] += w11;
    }

    for (let idx = 0; idx < R * R; idx++) {
      const w = this.accW[idx];
      if (w > 1e-4) {
        this.curGridC[idx * 3] = this.accC0[idx] / w;
        this.curGridC[idx * 3 + 1] = this.accC1[idx] / w;
        this.curGridC[idx * 3 + 2] = this.accC2[idx] / w;
      } else {
        this.curGridC[idx * 3] = 0;
        this.curGridC[idx * 3 + 1] = 0;
        this.curGridC[idx * 3 + 2] = 0;
      }
    }
    return this.curGridC;
  }

  computeNCC(targetName = null) {
    this.rasterize();
    const nm = targetName || (this.concentric ? 'drops' : 'sun');
    const refObj = nm === 'drops' ? this.refDrops : (nm === 'moon' ? this.refMoon : this.refSun);
    const ref = refObj.data;
    const mask = refObj.mask;
    const cur = this.curGridC;
    const R = this.rasterRes;

    let sumA = 0, sumB = 0, cnt = 0;
    for (let idx = 0; idx < R * R; idx++) {
      if (!mask[idx] || this.accW[idx] < 1e-4) continue;
      for (let c = 0; c < 3; c++) {
        sumA += cur[idx * 3 + c];
        sumB += ref[idx * 3 + c];
        cnt++;
      }
    }
    if (cnt === 0) return 0;
    const mA = sumA / cnt, mB = sumB / cnt;
    let num = 0, dA = 0, dB = 0;
    for (let idx = 0; idx < R * R; idx++) {
      if (!mask[idx] || this.accW[idx] < 1e-4) continue;
      for (let c = 0; c < 3; c++) {
        const da = cur[idx * 3 + c] - mA;
        const db = ref[idx * 3 + c] - mB;
        num += da * db;
        dA += da * da;
        dB += db * db;
      }
    }
    const den = Math.sqrt(dA * dB);
    return den < 1e-9 ? 0 : num / den;
  }
}
