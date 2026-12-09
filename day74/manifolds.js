// Shared Riemannian 3-Manifold Kinematics & Math Verification Engine for Day 74: FIFTH CORNER
// Matches day74/py/manifolds.py identically across E^3 {4,3,4}, S^3 {4,3,3}, H^3 {4,3,5}, and Nil Heis(Z).

export const PHI = (1.0 + Math.sqrt(5.0)) * 0.5;
export const H3_COS72 = Math.cos((2.0 * Math.PI) / 5.0);
export const H3_SINH_H = Math.sqrt(H3_COS72);
export const H3_COSH_H = Math.sqrt(1.0 + H3_COS72);
export const H3_TANH_H = H3_SINH_H / H3_COSH_H;
export const H3_INRADIUS = Math.asinh(H3_SINH_H);
export const H3_CELL_STEP = 2.0 * H3_INRADIUS;
export const NIL_TAU = 1.0;

export function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1.0;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function norm4(v) {
  const l = Math.hypot(v[0], v[1], v[2], v[3]) || 1.0;
  return [v[0] / l, v[1] / l, v[2] / l, v[3] / l];
}

export function minkDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] - a[3] * b[3];
}

export function normH3Point(p) {
  const r2 = p[0] * p[0] + p[1] * p[1] + p[2] * p[2];
  return [p[0], p[1], p[2], Math.sqrt(1.0 + r2)];
}

export function normH3Tangent(p, v) {
  const dp = minkDot(p, v);
  const w = [v[0] + dp * p[0], v[1] + dp * p[1], v[2] + dp * p[2], v[3] + dp * p[3]];
  const n2 = Math.max(1e-12, minkDot(w, w));
  const inv = 1.0 / Math.sqrt(n2);
  return [w[0] * inv, w[1] * inv, w[2] * inv, w[3] * inv];
}

export function normS3Tangent(p, v) {
  const dp = p[0] * v[0] + p[1] * v[1] + p[2] * v[2] + p[3] * v[3];
  return norm4([v[0] - dp * p[0], v[1] - dp * p[1], v[2] - dp * p[2], v[3] - dp * p[3]]);
}

export function e3Step(s, p, v) {
  return [[p[0] + s * v[0], p[1] + s * v[1], p[2] + s * v[2], 1.0], [v[0], v[1], v[2], 0.0]];
}

export function s3Step(s, p, v) {
  const c = Math.cos(s), sn = Math.sin(s);
  const p2 = [c * p[0] + sn * v[0], c * p[1] + sn * v[1], c * p[2] + sn * v[2], c * p[3] + sn * v[3]];
  const v2 = [-sn * p[0] + c * v[0], -sn * p[1] + c * v[1], -sn * p[2] + c * v[2], -sn * p[3] + c * v[3]];
  return [norm4(p2), normS3Tangent(norm4(p2), v2)];
}

export function h3Step(s, p, v) {
  const c = Math.cosh(s), sn = Math.sinh(s);
  const p2 = [c * p[0] + sn * v[0], c * p[1] + sn * v[1], c * p[2] + sn * v[2], c * p[3] + sn * v[3]];
  const v2 = [sn * p[0] + c * v[0], sn * p[1] + c * v[1], sn * p[2] + c * v[2], sn * p[3] + c * v[3]];
  const pn = normH3Point(p2);
  return [pn, normH3Tangent(pn, v2)];
}

export function nilMul(a, b, tau = NIL_TAU) {
  return [
    a[0] + b[0],
    a[1] + b[1],
    a[2] + b[2] + 0.5 * tau * (a[0] * b[1] - a[1] * b[0]),
  ];
}

export function nilGeodesicOrigin(s, vloc, tau = NIL_TAU) {
  const [vx, vy, vz] = vloc;
  const om = tau * vz;
  if (Math.abs(om) < 1e-7) {
    return [[vx * s, vy * s, vz * s], [vx, vy, vz]];
  }
  const c = Math.cos(om * s), sn = Math.sin(om * s);
  const vxy2 = vx * vx + vy * vy;
  const x = (vx * sn + vy * (c - 1.0)) / om;
  const y = (vx * (1.0 - c) + vy * sn) / om;
  const z = vz * s + 0.5 * tau * (vxy2 / om) * (s - sn / om);
  return [[x, y, z], [vx * c - vy * sn, vx * sn + vy * c, vz]];
}

export function createWalker(manifoldId) {
  const st = {
    manifold: manifoldId, // 0=E3, 1=S3, 2=H3, 3=Nil
    pos: manifoldId === 1 || manifoldId === 2 ? [0, 0, 0, 1] : [0, 0, 0, 1],
    fwd: [1, 0, 0, 0],
    left: [0, 1, 0, 0],
    up: [0, 0, 1, 0],
    yaw: 0.36,    // gentle angle toward (+x, +y) corner pillar
    pitch: -0.05,
    turns: 0,
    steps: 0,
    slope: 0.0,
    trail2D: [[0, 0]],
    heading2D: 0.0,
    closed: false,
  };
  if (manifoldId === 3) {
    st.pos = [0, 0, 0, NIL_TAU];
  }
  return st;
}

export function stepDistance(manifoldId) {
  if (manifoldId === 0 || manifoldId === 3) return 1.0;
  if (manifoldId === 1) return Math.PI * 0.5;
  return H3_CELL_STEP;
}

export function moveWalker(st, distSigned, rightSigned = 0.0, upSigned = 0.0) {
  const m = st.manifold;
  if (m === 0) {
    st.pos[0] += distSigned * st.fwd[0] - rightSigned * st.left[0];
    st.pos[1] += distSigned * st.fwd[1] - rightSigned * st.left[1];
    st.pos[2] = Math.max(-0.34, Math.min(2.5, st.pos[2] + upSigned));
    return st;
  }
  if (m === 1) {
    const [p1, f1] = s3Step(distSigned, st.pos, st.fwd);
    st.pos = p1; st.fwd = f1;
    st.left = normS3Tangent(st.pos, st.left);
    st.up = normS3Tangent(st.pos, st.up);
    if (Math.abs(rightSigned) > 1e-7) {
      const [p2, l2] = s3Step(-rightSigned, st.pos, st.left);
      st.pos = p2; st.left = l2;
      st.fwd = normS3Tangent(st.pos, st.fwd);
      st.up = normS3Tangent(st.pos, st.up);
    }
    return st;
  }
  if (m === 2) {
    const [p1, f1] = h3Step(distSigned, st.pos, st.fwd);
    st.pos = p1; st.fwd = f1;
    st.left = normH3Tangent(st.pos, st.left);
    st.up = normH3Tangent(st.pos, st.up);
    if (Math.abs(rightSigned) > 1e-7) {
      const [p2, l2] = h3Step(-rightSigned, st.pos, st.left);
      st.pos = p2; st.left = l2;
      st.fwd = normH3Tangent(st.pos, st.fwd);
      st.up = normH3Tangent(st.pos, st.up);
    }
    return st;
  }
  // Nil: horizontal left-translation keeps horizontal 1-form omega == 0 (zero slope!)
  const vx = distSigned * st.fwd[0] - rightSigned * st.left[0];
  const vy = distSigned * st.fwd[1] - rightSigned * st.left[1];
  const next = nilMul(st.pos, [vx, vy, upSigned], NIL_TAU);
  st.pos = [next[0], next[1], next[2], NIL_TAU];
  return st;
}

export function turnWalker90Left(st) {
  const oldFwd = [...st.fwd];
  const oldLeft = [...st.left];
  st.fwd = oldLeft;
  st.left = [-oldFwd[0], -oldFwd[1], -oldFwd[2], -oldFwd[3]];
  st.turns += 1;
  st.heading2D += Math.PI * 0.5;
  return st;
}

export function walkOneCornerRule(st) {
  // Exact rule: walk 1 room forward, turn 90.0 degrees left.
  const d = stepDistance(st.manifold);
  moveWalker(st, d);
  st.steps += 1;
  // Update 2D compass polyline
  const last = st.trail2D[st.trail2D.length - 1];
  st.trail2D.push([last[0] + Math.cos(st.heading2D), last[1] + Math.sin(st.heading2D)]);
  turnWalker90Left(st);

  // Measure geodesic distance from home room center (0,0,0,1) or (0,0,0)
  const home = homeDistance(st);
  st.closed = home.xyDist < 1e-4;
  return { ...home, turns: st.turns, steps: st.steps };
}

export function homeDistance(st) {
  const m = st.manifold;
  if (m === 0) {
    const d = Math.hypot(st.pos[0], st.pos[1], st.pos[2]);
    return { dist: d, xyDist: Math.hypot(st.pos[0], st.pos[1]), zOffset: st.pos[2] };
  }
  if (m === 1) {
    const dot = Math.max(-1.0, Math.min(1.0, st.pos[3]));
    const d = Math.acos(dot);
    return { dist: d, xyDist: d, zOffset: 0.0 };
  }
  if (m === 2) {
    const d = Math.acosh(Math.max(1.0, st.pos[3]));
    return { dist: d, xyDist: d, zOffset: 0.0 };
  }
  const xy = Math.hypot(st.pos[0], st.pos[1]);
  const d = Math.hypot(xy, st.pos[2]);
  return { dist: d, xyDist: xy, zOffset: st.pos[2] };
}

export function getCameraBasis(st) {
  const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw);
  const cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
  const fLook = [
    cy * st.fwd[0] + sy * st.left[0],
    cy * st.fwd[1] + sy * st.left[1],
    cy * st.fwd[2] + sy * st.left[2],
    cy * st.fwd[3] + sy * st.left[3],
  ];
  const rLook = [
    sy * st.fwd[0] - cy * st.left[0],
    sy * st.fwd[1] - cy * st.left[1],
    sy * st.fwd[2] - cy * st.left[2],
    sy * st.fwd[3] - cy * st.left[3],
  ];
  const fCam = [
    cp * fLook[0] + sp * st.up[0],
    cp * fLook[1] + sp * st.up[1],
    cp * fLook[2] + sp * st.up[2],
    cp * fLook[3] + sp * st.up[3],
  ];
  const uCam = [
    -sp * fLook[0] + cp * st.up[0],
    -sp * fLook[1] + cp * st.up[1],
    -sp * fLook[2] + cp * st.up[2],
    -sp * fLook[3] + cp * st.up[3],
  ];
  const eyePos = [...st.pos];
  if (st.manifold === 0 || st.manifold === 3) {
    eyePos[2] -= 0.04;
  }
  return { pos: eyePos, fwd: fCam, right: rLook, up: uCam };
}

export function expectedCorners(manifoldId) {
  return [4, 3, 5, 4][manifoldId];
}

export function expectedHolonomyDeg(manifoldId, turns) {
  if (manifoldId === 1 && turns >= 3) return 90.0;
  if (manifoldId === 2 && turns >= 5) return -90.0;
  return 0.0;
}

export function s3AngularDiamDeg(d, r0 = 0.24) {
  const ratio = Math.sin(r0) / Math.max(1e-6, Math.abs(Math.sin(d)));
  if (ratio >= 1.0) return 180.0;
  return (2.0 * Math.asin(ratio) * 180.0) / Math.PI;
}
