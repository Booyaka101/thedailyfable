// Exact singularity-free 6-DOF Levitron RK4 physics engine for Day 75: NO REST
// Matches day75/py/dynamics.py and phase_survey.py.

export class LevitronSim {
  constructor(fieldTable) {
    this.ft = fieldTable;
    this.c = fieldTable.constants;
    this.reset(20.72, 1650, 0, false);
  }

  surfaceZ(rho, mode) {
    const c = this.c;
    if (mode === 0) return (rho >= c.R_inner && rho <= c.R_outer) ? 0.0 : -c.H;
    if (mode === 1) return (rho <= c.R_outer) ? 0.0 : -c.H;
    return (rho <= c.R_sphere) ? (Math.sqrt(Math.max(0, c.R_sphere * c.R_sphere - rho * rho)) - c.R_sphere) : -c.H;
  }

  reset(massG = 20.72, rpm = 1650, mode = 0, airDrag = false, zOverride = null) {
    this.massG = massG;
    this.mKg = massG * 1e-3;
    this.rpmInit = rpm;
    this.mode = mode;
    this.airDrag = airDrag;
    this.gammaDrag = airDrag ? (1.0 / 90.0) : 0.0;

    let z0 = zOverride;
    if (z0 === null) {
      const ze = this.ft.equilibriumHeight(massG, mode);
      if (ze !== null) z0 = ze;
      else if (mode === 0) z0 = massG >= 20.97 ? 0.049 : 0.056;
      else if (mode === 1) z0 = 0.0225;
      else z0 = 0.0743;
    }

    const th = 0.5 * Math.PI / 180.0;
    const omega = rpm * 2.0 * Math.PI / 60.0;
    const nx = Math.sin(th), ny = 0.0, nz = -Math.cos(th);
    const S0 = this.c.I3 * omega;

    // 13-element state: [x, y, z, vx, vy, vz, nx, ny, nz, Lx, Ly, Lz, phi]
    this.y = new Float64Array([
      0.0005, 0.0, z0,
      0.0, 0.0, 0.0,
      nx, ny, nz,
      S0 * nx, S0 * ny, S0 * nz,
      0.0,
    ]);
    this.t = 0.0;
    this.outcome = 'HOVER';
    this.tFail = null;
    this.maxTiltDeg = 0.5;
    this.impacted = false;
    this.pendingClack = false;
  }

  setAirDrag(enabled) {
    this.airDrag = !!enabled;
    this.gammaDrag = this.airDrag ? (1.0 / 90.0) : 0.0;
  }

  poke(dvx = 0.012, dvy = 0.004) {
    if (this.impacted) return false;
    this.y[3] += dvx;
    this.y[4] += dvy;
    return true;
  }

  _rhs(state, out) {
    const c = this.c;
    const x = state[0], y = state[1], z = state[2];
    const vx = state[3], vy = state[4], vz = state[5];
    let nx = state[6], ny = state[7], nz = state[8];
    const nNorm = Math.hypot(nx, ny, nz) || 1.0;
    nx /= nNorm; ny /= nNorm; nz /= nNorm;
    const Lx = state[9], Ly = state[10], Lz = state[11];

    const f = this.ft.vecAndGrad(x, y, Math.max(0.004, z), this.mode);
    const mux = c.mu_top * nx, muy = c.mu_top * ny, muz = c.mu_top * nz;
    const Fx = f.j00 * mux + f.j10 * muy + f.j20 * muz;
    const Fy = f.j01 * mux + f.j11 * muy + f.j21 * muz;
    const Fz = f.j02 * mux + f.j12 * muy + f.j22 * muz;

    out[0] = vx; out[1] = vy; out[2] = vz;
    out[3] = Fx / this.mKg;
    out[4] = Fy / this.mKg;
    out[5] = Fz / this.mKg - c.g;

    const invI1 = 1.0 / c.I1;
    out[6] = (Ly * nz - Lz * ny) * invI1;
    out[7] = (Lz * nx - Lx * nz) * invI1;
    out[8] = (Lx * ny - Ly * nx) * invI1;

    const S = Lx * nx + Ly * ny + Lz * nz;
    const drag = this.gammaDrag * S;
    out[9] = (muy * f.bz - muz * f.by) - drag * nx;
    out[10] = (muz * f.bx - mux * f.bz) - drag * ny;
    out[11] = (mux * f.by - muy * f.bx) - drag * nz;
    out[12] = S / c.I3;
  }

  step(dtTotal, dtSub = 1.0 / 960.0) {
    const nSub = Math.max(1, Math.round(dtTotal / dtSub));
    const dt = dtTotal / nSub;
    const k1 = new Float64Array(13);
    const k2 = new Float64Array(13);
    const k3 = new Float64Array(13);
    const k4 = new Float64Array(13);
    const tmp = new Float64Array(13);

    for (let s = 0; s < nSub; s++) {
      const y = this.y;
      if (!this.impacted) {
        this._rhs(y, k1);
        for (let i = 0; i < 13; i++) tmp[i] = y[i] + 0.5 * dt * k1[i];
        this._rhs(tmp, k2);
        for (let i = 0; i < 13; i++) tmp[i] = y[i] + 0.5 * dt * k2[i];
        this._rhs(tmp, k3);
        for (let i = 0; i < 13; i++) tmp[i] = y[i] + dt * k3[i];
        this._rhs(tmp, k4);
        for (let i = 0; i < 13; i++) {
          y[i] += (dt / 6.0) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
        }
        const nNorm = Math.hypot(y[6], y[7], y[8]) || 1.0;
        y[6] /= nNorm; y[7] /= nNorm; y[8] /= nNorm;
      } else {
        // Post-impact damped contact & settle onto ceramic ring / bench (clamped cleanly within bench radius)
        const rho = Math.hypot(y[0], y[1]);
        if (rho > 0.125) {
          // Rest cleanly at outer bench margin once ejected
          y[3] *= 0.80; y[4] *= 0.80; y[5] *= 0.80;
          y[9] *= 0.85; y[10] *= 0.85; y[11] *= 0.85;
          const zBench = -this.c.H + 0.0085;
          y[2] += (zBench - y[2]) * 0.15;
          continue;
        }
        this._rhs(y, k1);
        const zFloor = this.surfaceZ(rho, this.mode);
        const projZ = Math.max(0.008, Math.abs(y[8]) * 0.011 + Math.sqrt(Math.max(0, 1 - y[8] * y[8])) * 0.015);
        const zBot = y[2] - projZ;
        if (zBot < zFloor) {
          const pen = zFloor - zBot;
          k1[5] += (95.0 * pen - 2.4 * y[5]) / this.mKg;
          y[3] *= 0.96; y[4] *= 0.96;
          const S = y[9] * y[6] + y[10] * y[7] + y[11] * y[8];
          const Lpx = y[9] - S * y[6], Lpy = y[10] - S * y[7], Lpz = y[11] - S * y[8];
          y[9] -= 0.04 * Lpx + 0.02 * S * y[6];
          y[10] -= 0.04 * Lpy + 0.02 * S * y[7];
          y[11] -= 0.04 * Lpz + 0.02 * S * y[8];
          const nzTgt = y[8] >= 0 ? 1.0 : -1.0;
          k1[9] += 0.025 * (-y[7] * nzTgt);
          k1[10] += 0.025 * (y[6] * nzTgt);
        }
        for (let i = 0; i < 13; i++) y[i] += dt * k1[i];
        const nNorm = Math.hypot(y[6], y[7], y[8]) || 1.0;
        y[6] /= nNorm; y[7] /= nNorm; y[8] /= nNorm;
        // Solid ceramic inner-bore wall constraint when inside hole below top face
        if (this.mode === 0 && y[2] < 0.0) {
          const rNew = Math.hypot(y[0], y[1]);
          if (rNew > this.c.R_inner - 0.005 && rNew < this.c.R_inner + 0.004) {
            const sc = (this.c.R_inner - 0.005) / (rNew || 1.0);
            y[0] *= sc; y[1] *= sc;
            y[3] *= -0.25; y[4] *= -0.25;
          }
        }
        const zFloor2 = this.surfaceZ(Math.hypot(y[0], y[1]), this.mode);
        const projZ2 = Math.max(0.008, Math.abs(y[8]) * 0.011 + Math.sqrt(Math.max(0, 1 - y[8] * y[8])) * 0.015);
        if (y[2] - projZ2 < zFloor2) {
          y[2] = zFloor2 + projZ2;
          if (y[5] < 0) y[5] *= -0.20;
        }
      }

      this.t += dt;
      const tiltNow = Math.acos(Math.max(-1, Math.min(1, -this.y[8]))) * 180.0 / Math.PI;
      if (tiltNow > this.maxTiltDeg) this.maxTiltDeg = tiltNow;

      if (!this.impacted) {
        const rho = Math.hypot(this.y[0], this.y[1]);
        const zFloor = this.surfaceZ(rho, this.mode);
        const hitFloor = (this.y[2] - 0.011) <= zFloor;
        const hitRoof = this.y[2] > 0.125;
        const hitEdge = rho > 0.088;
        if (hitFloor || hitRoof || hitEdge) {
          this.impacted = true;
          this.tFail = this.t;
          if (hitFloor) this.pendingClack = true;
          if (this.maxTiltDeg > 90.0) this.outcome = 'FLIP';
          else if (hitEdge) this.outcome = 'EJECT';
          else if (hitRoof) this.outcome = 'POP';
          else if (this.maxTiltDeg > 41.0) this.outcome = 'FLIP';
          else this.outcome = 'DROP';
        }
      }
    }
  }

  getState() {
    const y = this.y;
    const S = y[9] * y[6] + y[10] * y[7] + y[11] * y[8];
    const rpm = Math.abs(S) / this.c.I3 * 60.0 / (2.0 * Math.PI);
    const tiltDeg = Math.acos(Math.max(-1, Math.min(1, -y[8]))) * 180.0 / Math.PI;
    return {
      t: this.t,
      x: y[0], y: y[1], z: y[2],
      rhoMm: Math.hypot(y[0], y[1]) * 1000.0,
      zMm: y[2] * 1000.0,
      nx: y[6], ny: y[7], nz: y[8],
      phi: y[12],
      rpm,
      tiltDeg,
      outcome: this.outcome,
      impacted: this.impacted,
      tFail: this.tFail,
      massG: this.massG,
      mode: this.mode,
    };
  }
}
