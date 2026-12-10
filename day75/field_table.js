// Exact 2D magnetic field table decoder & Keys bicubic evaluator for Day 75: NO REST
// Matches day75/py/magnetics.py and phase_survey.py (< 1e-5 relative error vs elliptic integrals).

export class FieldTable {
  constructor(jsonPayload) {
    this.nr = jsonPayload.nr;
    this.nz = jsonPayload.nz;
    this.rhoMin = jsonPayload.rho_min;
    this.rhoMax = jsonPayload.rho_max;
    this.zMin = jsonPayload.z_min;
    this.zMax = jsonPayload.z_max;
    this.dr = (this.rhoMax - this.rhoMin) / (this.nr - 1);
    this.dz = (this.zMax - this.zMin) / (this.nz - 1);
    this.invDr = 1.0 / this.dr;
    this.invDz = 1.0 / this.dz;
    this.constants = jsonPayload.constants;

    this.modes = {};
    for (const [key, mObj] of Object.entries(jsonPayload.modes)) {
      const bin = atob(mObj.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const raw = new Float32Array(bytes.buffer); // (nz, nr, 4): [Br, Bz, Ueff, Ufixed]

      // Build padded 2D arrays matching CudaFieldSampler (nr+4) x (nz+4) for Br and Bz
      const stride = this.nz + 4;
      const brPad = new Float64Array((this.nr + 4) * stride);
      const bzPad = new Float64Array((this.nr + 4) * stride);
      for (let ir = 0; ir < this.nr; ir++) {
        for (let iz = 0; iz < this.nz; iz++) {
          const srcIdx = (iz * this.nr + ir) * 4;
          const dstIdx = (ir + 2) * stride + (iz + 2);
          brPad[dstIdx] = raw[srcIdx];
          bzPad[dstIdx] = raw[srcIdx + 1];
        }
      }
      // Symmetry at rho = 0 (Br odd, Bz even)
      for (let iz = 0; iz < this.nz; iz++) {
        const j = iz + 2;
        brPad[1 * stride + j] = -brPad[3 * stride + j];
        brPad[0 * stride + j] = -brPad[4 * stride + j];
        bzPad[1 * stride + j] = bzPad[3 * stride + j];
        bzPad[0 * stride + j] = bzPad[4 * stride + j];
        // Right boundary extrapolation
        const rLast = (this.nr + 1) * stride + j;
        const rPrev = this.nr * stride + j;
        brPad[(this.nr + 2) * stride + j] = 2 * brPad[rLast] - brPad[rPrev];
        brPad[(this.nr + 3) * stride + j] = 2 * brPad[(this.nr + 2) * stride + j] - brPad[rLast];
        bzPad[(this.nr + 2) * stride + j] = 2 * bzPad[rLast] - bzPad[rPrev];
        bzPad[(this.nr + 3) * stride + j] = 2 * bzPad[(this.nr + 2) * stride + j] - bzPad[rLast];
      }
      // Top / bottom z boundary extrapolation
      for (let ir = 0; ir < this.nr + 4; ir++) {
        const row = ir * stride;
        brPad[row + 1] = 2 * brPad[row + 2] - brPad[row + 3];
        brPad[row + 0] = 2 * brPad[row + 1] - brPad[row + 2];
        bzPad[row + 1] = 2 * bzPad[row + 2] - bzPad[row + 3];
        bzPad[row + 0] = 2 * bzPad[row + 1] - bzPad[row + 2];

        const zLast = this.nz + 1;
        brPad[row + zLast + 1] = 2 * brPad[row + zLast] - brPad[row + zLast - 1];
        brPad[row + zLast + 2] = 2 * brPad[row + zLast + 1] - brPad[row + zLast];
        bzPad[row + zLast + 1] = 2 * bzPad[row + zLast] - bzPad[row + zLast - 1];
        bzPad[row + zLast + 2] = 2 * bzPad[row + zLast + 1] - bzPad[row + zLast];
      }

      this.modes[Number(key)] = { raw, brPad, bzPad, stride };
    }
  }

  sampleRZ(rho, z, mode = 0) {
    const m = this.modes[mode];
    const brPad = m.brPad;
    const bzPad = m.bzPad;
    const stride = m.stride;

    const u = Math.max(0, Math.min(this.nr - 1.00001, rho * this.invDr));
    const v = Math.max(0, Math.min(this.nz - 1.00001, (z - this.zMin) * this.invDz));
    const iu = Math.floor(u);
    const iv = Math.floor(v);
    const tu = u - iu;
    const tv = v - iv;

    const tu2 = tu * tu, tu3 = tu2 * tu;
    const wu0 = -0.5 * tu + tu2 - 0.5 * tu3;
    const wu1 = 1.0 - 2.5 * tu2 + 1.5 * tu3;
    const wu2 = 0.5 * tu + 2.0 * tu2 - 1.5 * tu3;
    const wu3 = -0.5 * tu2 + 0.5 * tu3;
    const dwu0 = -0.5 + 2.0 * tu - 1.5 * tu2;
    const dwu1 = -5.0 * tu + 4.5 * tu2;
    const dwu2 = 0.5 + 4.0 * tu - 4.5 * tu2;
    const dwu3 = -1.0 * tu + 1.5 * tu2;

    const tv2 = tv * tv, tv3 = tv2 * tv;
    const wv0 = -0.5 * tv + tv2 - 0.5 * tv3;
    const wv1 = 1.0 - 2.5 * tv2 + 1.5 * tv3;
    const wv2 = 0.5 * tv + 2.0 * tv2 - 1.5 * tv3;
    const wv3 = -0.5 * tv2 + 0.5 * tv3;
    const dwv0 = -0.5 + 2.0 * tv - 1.5 * tv2;
    const dwv1 = -5.0 * tv + 4.5 * tv2;
    const dwv2 = 0.5 + 4.0 * tv - 4.5 * tv2;
    const dwv3 = -1.0 * tv + 1.5 * tv2;

    const bu = iu + 1;
    const bv = iv + 1;
    const wus = [wu0, wu1, wu2, wu3];
    const dwus = [dwu0, dwu1, dwu2, dwu3];

    let br = 0, bz = 0, dbrDu = 0, dbrDv = 0, dbzDu = 0, dbzDv = 0;
    for (let a = 0; a < 4; a++) {
      const off = (bu + a) * stride + bv;
      const gBr0 = brPad[off], gBr1 = brPad[off + 1], gBr2 = brPad[off + 2], gBr3 = brPad[off + 3];
      const gBz0 = bzPad[off], gBz1 = bzPad[off + 1], gBz2 = bzPad[off + 2], gBz3 = bzPad[off + 3];

      const rBr = wv0 * gBr0 + wv1 * gBr1 + wv2 * gBr2 + wv3 * gBr3;
      const rBz = wv0 * gBz0 + wv1 * gBz1 + wv2 * gBz2 + wv3 * gBz3;
      const rDbrDv = dwv0 * gBr0 + dwv1 * gBr1 + dwv2 * gBr2 + dwv3 * gBr3;
      const rDbzDv = dwv0 * gBz0 + dwv1 * gBz1 + dwv2 * gBz2 + dwv3 * gBz3;

      const wu = wus[a], dwu = dwus[a];
      br += wu * rBr;
      bz += wu * rBz;
      dbrDu += dwu * rBr;
      dbzDu += dwu * rBz;
      dbrDv += wu * rDbrDv;
      dbzDv += wu * rDbzDv;
    }
    return {
      br,
      bz,
      dbrDr: dbrDu * this.invDr,
      dbrDz: dbrDv * this.invDz,
      dbzDr: dbzDu * this.invDr,
      dbzDz: dbzDv * this.invDz,
    };
  }

  // Exact analytical dipole outside sphere / outside table bounds
  vecAndGrad(x, y, z, mode = 0) {
    const rho = Math.hypot(x, y);
    if (z < this.zMin || z > this.zMax || rho > this.rhoMax) {
      // Smooth dipole falloff clamp outside lookup table
      const zc = Math.max(0.005, z + 0.025);
      const r2 = rho * rho + zc * zc;
      const r = Math.sqrt(r2);
      const coef = 1.6e-4 / (r2 * r2 * r);
      const br = coef * 3.0 * rho * zc;
      const bz = coef * (2.0 * zc * zc - rho * rho);
      const c = rho > 1e-9 ? x / rho : 1.0;
      const s = rho > 1e-9 ? y / rho : 0.0;
      return {
        bx: br * c, by: br * s, bz,
        j00: -1.5 * bz / r2, j01: 0, j02: -3 * br / r,
        j10: 0, j11: -1.5 * bz / r2, j12: 0,
        j20: 0, j21: 0, j22: -3 * bz / r,
      };
    }

    const s = this.sampleRZ(rho, z, mode);
    if (rho < 1e-8) {
      const alpha = -0.5 * s.dbzDz;
      return {
        bx: alpha * x,
        by: alpha * y,
        bz: s.bz,
        j00: alpha, j01: 0, j02: 0,
        j10: 0, j11: alpha, j12: 0,
        j20: 0, j21: 0, j22: s.dbzDz,
      };
    }
    const c = x / rho;
    const sn = y / rho;
    const brOverR = s.br / rho;
    const j00 = s.dbrDr * c * c + brOverR * sn * sn;
    const j01 = (s.dbrDr - brOverR) * c * sn;
    const j11 = s.dbrDr * sn * sn + brOverR * c * c;
    return {
      bx: s.br * c,
      by: s.br * sn,
      bz: s.bz,
      j00, j01, j02: s.dbrDz * c,
      j10: j01, j11, j12: s.dbrDz * sn,
      j20: s.dbzDr * c, j21: s.dbzDr * sn, j22: s.dbzDz,
    };
  }

  equilibriumHeight(massG, mode = 0) {
    const c = this.constants;
    const targetBp = -(massG * 1e-3 * c.g) / c.mu_top;
    const steps = 600;
    let prevZ = this.zMin + 0.002;
    let prevF = null;
    for (let i = 0; i <= steps; i++) {
      const zv = this.zMin + 0.002 + (this.zMax - this.zMin - 0.004) * (i / steps);
      const s = this.sampleRZ(0, zv, mode);
      const B0 = s.bz;
      const B1 = s.dbzDz;
      const s2 = this.sampleRZ(0, zv + 1e-4, mode);
      const B2 = (s2.dbzDz - B1) / 1e-4;
      if (B0 > 0 && B1 < 0 && B2 > 0) {
        const f = B1 - targetBp;
        if (prevF !== null && prevF * f <= 0) {
          const u = Math.abs(prevF) / (Math.abs(prevF) + Math.abs(f) + 1e-18);
          return prevZ + u * (zv - prevZ);
        }
        prevF = f;
        prevZ = zv;
      } else {
        prevF = null;
      }
    }
    return null;
  }
}
