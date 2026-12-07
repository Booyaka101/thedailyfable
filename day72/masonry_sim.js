/**
 * HANGING STONE — Exact 2D Dry-Stone Sequential-Impulse Physics & Thrust-Line Engine
 *
 * Zero mortar, zero tension, zero welds:
 * - SAT convex narrowphase + Sutherland-Hodgman 2-point clipped contact manifold
 * - Warm-started sequential impulses (jn >= 0, Coulomb friction |jt| <= mu * jn)
 * - Exact discrete hanging-chain funicular solver + real-time 3-DOF thrust-line optimizer
 * - 5 Master Mason Trials with 3.0s post-drop stability timer
 */

export const G = 9.81;

export function cross2(ax, az, bx, bz) {
  return ax * bz - az * bx;
}

export function polyAreaAndCentroid(pts) {
  let a2 = 0;
  let cx = 0;
  let cz = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    const cr = p[0] * q[1] - q[0] * p[1];
    a2 += cr;
    cx += (p[0] + q[0]) * cr;
    cz += (p[1] + q[1]) * cr;
  }
  const area = 0.5 * a2;
  if (Math.abs(area) < 1e-10) {
    let sx = 0, sz = 0;
    for (const p of pts) { sx += p[0]; sz += p[1]; }
    return { area: 0, cx: sx / n, cz: sz / n };
  }
  return { area: Math.abs(area), cx: cx / (6 * area), cz: cz / (6 * area) };
}

export function polyInertiaAboutCentroid(pts, mass) {
  const { cx, cz } = polyAreaAndCentroid(pts);
  const n = pts.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const ax = pts[i][0] - cx, az = pts[i][1] - cz;
    const bx = pts[(i + 1) % n][0] - cx, bz = pts[(i + 1) % n][1] - cz;
    const cr = Math.abs(ax * bz - az * bx);
    num += cr * (ax * ax + az * az + ax * bx + az * bz + bx * bx + bz * bz);
    den += cr;
  }
  return (mass / 6.0) * (num / Math.max(den, 1e-10));
}

export function ensureCCW(pts) {
  let a2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a2 += p[0] * q[1] - q[0] * p[1];
  }
  return a2 >= 0 ? pts.map(p => [p[0], p[1]]) : [...pts].reverse().map(p => [p[0], p[1]]);
}

function makeJoint(pIn, pOut, fwd) {
  const vx = pOut[0] - pIn[0], vz = pOut[1] - pIn[1];
  const w = Math.hypot(vx, vz);
  const tx = vx / Math.max(w, 1e-12), tz = vz / Math.max(w, 1e-12);
  let nx = -tz, nz = tx;
  if (nx * fwd[0] + nz * fwd[1] < 0) {
    nx = -nx; nz = -nz;
  }
  return {
    pIn: [pIn[0], pIn[1]],
    pOut: [pOut[0], pOut[1]],
    center: [0.5 * (pIn[0] + pOut[0]), 0.5 * (pIn[1] + pOut[1])],
    width: w,
    normal: [nx, nz],
    tangent: [tx, tz],
  };
}

function attachSaddle(blocks, pIn0, pOut0, pIn1, pOut1, loadBlockIdx, totalMass, loadRatio, depth, density, targetXc = null) {
  const b = blocks[loadBlockIdx];
  const zShelf = Math.max(pOut0[1], pOut1[1]) + 0.03;
  const xl = pIn0[0] + (zShelf - pIn0[1]) * (pOut0[0] - pIn0[0]) / (pOut0[1] - pIn0[1] + 1e-12);
  const xr = pIn1[0] + (zShelf - pIn1[1]) * (pOut1[0] - pIn1[0]) / (pOut1[1] - pIn1[1] + 1e-12);
  const xc = targetXc !== null ? targetXc : 0.5 * (xl + xr);
  const hw = Math.min(0.16, 0.35 * Math.max(0.05, Math.min(Math.abs(xc - xl), Math.abs(xr - xc), 0.5 * Math.abs(xr - xl))));
  const topL = [xc - hw, zShelf];
  const topR = [xc + hw, zShelf];
  const poly6 = ensureCCW([pIn0, pOut0, topL, topR, pOut1, pIn1]);
  const info = polyAreaAndCentroid(poly6);
  b.poly = poly6;
  b.area = info.area;
  b.mass = info.area * depth * density;
  b.cx = info.cx;
  b.cz = info.cz;

  const loadMass = loadRatio * totalMass;
  const xcLoad = targetXc !== null ? (targetXc * (b.mass + loadMass) - b.mass * info.cx) / loadMass : xc;
  const lw = Math.max(0.28, 2.2 * hw);
  const lh = 0.42;
  return {
    blockIdx: loadBlockIdx,
    mass: loadMass,
    poly: [
      [xcLoad - 0.5 * lw, zShelf],
      [xcLoad + 0.5 * lw, zShelf],
      [xcLoad + 0.5 * lw, zShelf + lh],
      [xcLoad - 0.5 * lw, zShelf + lh],
    ],
    cx: xcLoad,
    cz: zShelf + 0.5 * lh,
  };
}

export function buildCircularArch({
  R = 3.0,
  tOverR = 0.14,
  nBlocks = 21,
  depth = 0.9,
  density = 2400,
  loadBlockIdx = null,
  loadMassRatio = 0.0,
} = {}) {
  const t = tOverR * R;
  const rIn = R * (1 - 0.5 * tOverR);
  const rOut = R * (1 + 0.5 * tOverR);
  const pIns = [], pOuts = [], joints = [];
  for (let j = 0; j <= nBlocks; j++) {
    const th = -0.5 * Math.PI + (Math.PI * j) / nBlocks;
    const pIn = [rIn * Math.sin(th), rIn * Math.cos(th)];
    const pOut = [rOut * Math.sin(th), rOut * Math.cos(th)];
    pIns.push(pIn);
    pOuts.push(pOut);
    joints.push(makeJoint(pIn, pOut, [Math.cos(th), -Math.sin(th)]));
  }
  const blocks = [];
  let totalMass = 0;
  for (let i = 0; i < nBlocks; i++) {
    const poly = ensureCCW([pIns[i], pOuts[i], pOuts[i + 1], pIns[i + 1]]);
    const info = polyAreaAndCentroid(poly);
    const mass = info.area * depth * density;
    totalMass += mass;
    blocks.push({ idx: i, poly, area: info.area, mass, cx: info.cx, cz: info.cz });
  }
  let saddleLoad = null;
  if (loadBlockIdx !== null && loadMassRatio > 0) {
    saddleLoad = attachSaddle(
      blocks, pIns[loadBlockIdx], pOuts[loadBlockIdx], pIns[loadBlockIdx + 1], pOuts[loadBlockIdx + 1],
      loadBlockIdx, totalMass, loadMassRatio, depth, density
    );
  }
  const plinthL = ensureCCW([[-rOut - 0.45, -0.75], [-rIn + 0.25, -0.75], [-rIn + 0.25, 0.0], [-rOut - 0.45, 0.0]]);
  const plinthR = ensureCCW([[rIn - 0.25, -0.75], [rOut + 0.45, -0.75], [rOut + 0.45, 0.0], [rIn - 0.25, 0.0]]);
  return {
    kind: 'circular',
    R_eq: R,
    tOverR,
    thickness: t,
    depth,
    density,
    nBlocks,
    blocks,
    joints,
    plinths: [plinthL, plinthR],
    saddleLoad,
    chainNodes: null,
  };
}

function solveFunicularWeights(weights, xKinks, L, rise) {
  const n = weights.length;
  const xsAll = [-L, ...xKinks, L];
  const dxs = [];
  for (let s = 0; s <= n; s++) dxs.push(xsAll[s + 1] - xsAll[s]);
  const cumBefore = [0];
  let acc = 0;
  for (let i = 0; i < n; i++) { acc += weights[i]; cumBefore.push(acc); }
  let sumCbDx = 0;
  for (let s = 0; s <= n; s++) sumCbDx += cumBefore[s] * dxs[s];
  const vL = sumCbDx / (2 * L);
  const zUnitKinks = [];
  let zRun = 0;
  for (let s = 0; s < n; s++) {
    zRun += (vL - cumBefore[s]) * dxs[s];
    zUnitKinks.push(zRun);
  }
  const zMaxUnit = Math.max(...zUnitKinks);
  const H = zMaxUnit / Math.max(rise, 1e-9);
  const kinks = xKinks.map((x, i) => [x, zUnitKinks[i] / H]);
  return { kinks, H, vL };
}

export function buildCatenaryArch({
  span = 6.0,
  rise = 3.0,
  tOverR = 0.06,
  nBlocks = 21,
  depth = 0.9,
  density = 2400,
  loadBlockIdx = null,
  loadMassRatio = 0.0,
  customChainWeights = null,
} = {}) {
  const R_eq = 0.5 * span;
  const t = tOverR * R_eq;
  const L = 0.5 * span;

  // Initial equal-arc x coordinates along parabola
  const xDense = [], zDense = [], sDense = [0];
  for (let k = 0; k <= 1000; k++) {
    const u = -1 + (2 * k) / 1000;
    const x = u * L;
    const z = rise * (1 - u * u);
    xDense.push(x); zDense.push(z);
    if (k > 0) sDense.push(sDense[k - 1] + Math.hypot(x - xDense[k - 1], z - zDense[k - 1]));
  }
  const sTotal = sDense[sDense.length - 1];
  let xKinks = [];
  let dIdx = 0;
  for (let i = 0; i < nBlocks; i++) {
    const sTgt = ((2 * i + 1) / (2 * nBlocks)) * sTotal;
    while (dIdx < sDense.length - 2 && sDense[dIdx + 1] < sTgt) dIdx++;
    const f = (sTgt - sDense[dIdx]) / Math.max(sDense[dIdx + 1] - sDense[dIdx], 1e-12);
    xKinks.push(xDense[dIdx] + f * (xDense[dIdx + 1] - xDense[dIdx]));
  }

  let weights = customChainWeights ? customChainWeights.slice() : new Array(nBlocks).fill(500);
  let solved = solveFunicularWeights(weights, xKinks, L, rise);

  for (let it = 0; it < 45; it++) {
    const allPts = [[-L, 0], ...solved.kinks, [L, 0]];
    const jC = [allPts[0]];
    for (let j = 1; j < nBlocks; j++) jC.push([0.5 * (allPts[j][0] + allPts[j + 1][0]), 0.5 * (allPts[j][1] + allPts[j + 1][1])]);
    jC.push(allPts[nBlocks + 1]);

    const pIns = [], pOuts = [];
    for (let j = 0; j <= nBlocks; j++) {
      const sx = allPts[j + 1][0] - allPts[j][0], sz = allPts[j + 1][1] - allPts[j][1];
      const sl = Math.hypot(sx, sz) || 1e-12;
      const nx = -sz / sl, nz = sx / sl;
      pIns.push([jC[j][0] - 0.5 * t * nx, jC[j][1] - 0.5 * t * nz]);
      pOuts.push([jC[j][0] + 0.5 * t * nx, jC[j][1] + 0.5 * t * nz]);
    }
    const newW = [], newX = [];
    let rawSum = 0;
    for (let i = 0; i < nBlocks; i++) {
      const poly = ensureCCW([pIns[i], pOuts[i], pOuts[i + 1], pIns[i + 1]]);
      const info = polyAreaAndCentroid(poly);
      const m = info.area * depth * density;
      rawSum += m;
      newW.push(customChainWeights ? customChainWeights[i] : m);
      newX.push(info.cx);
    }
    if (!customChainWeights && loadBlockIdx !== null && loadMassRatio > 0) {
      newW[loadBlockIdx] += loadMassRatio * rawSum;
    }
    const prevK = solved.kinks;
    xKinks = xKinks.map((x, i) => 0.65 * newX[i] + 0.35 * x);
    weights = weights.map((w, i) => 0.65 * newW[i] + 0.35 * w);
    solved = solveFunicularWeights(weights, xKinks, L, rise);
    let maxDiff = 0;
    for (let i = 0; i < nBlocks; i++) {
      maxDiff = Math.max(maxDiff, Math.abs(solved.kinks[i][0] - prevK[i][0]), Math.abs(solved.kinks[i][1] - prevK[i][1]));
    }
    if (maxDiff < 1e-7) break;
  }

  const allPts = [[-L, 0], ...solved.kinks, [L, 0]];
  const jC = [allPts[0]];
  for (let j = 1; j < nBlocks; j++) jC.push([0.5 * (allPts[j][0] + allPts[j + 1][0]), 0.5 * (allPts[j][1] + allPts[j + 1][1])]);
  jC.push(allPts[nBlocks + 1]);

  const pIns = [], pOuts = [], joints = [];
  for (let j = 0; j <= nBlocks; j++) {
    const sx = allPts[j + 1][0] - allPts[j][0], sz = allPts[j + 1][1] - allPts[j][1];
    const sl = Math.hypot(sx, sz) || 1e-12;
    const ux = sx / sl, uz = sz / sl;
    const nx = -uz, nz = ux;
    const pIn = [jC[j][0] - 0.5 * t * nx, jC[j][1] - 0.5 * t * nz];
    const pOut = [jC[j][0] + 0.5 * t * nx, jC[j][1] + 0.5 * t * nz];
    pIns.push(pIn); pOuts.push(pOut);
    joints.push(makeJoint(pIn, pOut, [ux, uz]));
  }
  const blocks = [];
  let totalStone = 0;
  for (let i = 0; i < nBlocks; i++) {
    const poly = ensureCCW([pIns[i], pOuts[i], pOuts[i + 1], pIns[i + 1]]);
    const info = polyAreaAndCentroid(poly);
    const mass = info.area * depth * density;
    totalStone += mass;
    blocks.push({ idx: i, poly, area: info.area, mass, cx: info.cx, cz: info.cz });
  }
  let saddleLoad = null;
  if (loadBlockIdx !== null && loadMassRatio > 0) {
    saddleLoad = attachSaddle(
      blocks, pIns[loadBlockIdx], pOuts[loadBlockIdx], pIns[loadBlockIdx + 1], pOuts[loadBlockIdx + 1],
      loadBlockIdx, totalStone, loadMassRatio, depth, density, solved.kinks[loadBlockIdx][0]
    );
  }

  const t0 = joints[0].tangent, tN = joints[nBlocks].tangent;
  const paL = [pIns[0][0] - 0.10 * t0[0], pIns[0][1] - 0.10 * t0[1]];
  const pbL = [pOuts[0][0] + 0.10 * t0[0], pOuts[0][1] + 0.10 * t0[1]];
  const plinthL = ensureCCW([[pbL[0] - 0.25, -0.75], [paL[0] + 0.12, -0.75], paL, pbL]);
  const paR = [pIns[nBlocks][0] - 0.10 * tN[0], pIns[nBlocks][1] - 0.10 * tN[1]];
  const pbR = [pOuts[nBlocks][0] + 0.10 * tN[0], pOuts[nBlocks][1] + 0.10 * tN[1]];
  const plinthR = ensureCCW([[paR[0] - 0.12, -0.75], [pbR[0] + 0.25, -0.75], pbR, paR]);

  return {
    kind: customChainWeights ? 'custom_chain' : 'catenary',
    R_eq,
    tOverR,
    thickness: t,
    depth,
    density,
    nBlocks,
    blocks,
    joints,
    plinths: [plinthL, plinthR],
    saddleLoad,
    chainNodes: allPts,
  };
}

export function buildGothicArch({
  span = 6.0,
  rise = 4.0,
  tOverR = 0.11,
  nBlocks = 20, // even number so central pointed keystone joint sits cleanly at x=0!
  depth = 0.9,
  density = 2400,
} = {}) {
  const L = 0.5 * span;
  const R_eq = L;
  const t = tOverR * R_eq;
  // Two-centered pointed arc passing through (-L, 0) and (0, rise):
  // Circle centered at (xc, 0) with R_arc = L + xc and xc^2 + rise^2 = R_arc^2 => (L + xc)^2 = xc^2 + rise^2
  // => L^2 + 2*L*xc = rise^2 => xc = (rise^2 - L^2) / (2*L)
  const xc = (rise * rise - L * L) / (2 * L);
  const R_arc = L + xc;
  const thMax = Math.atan2(rise, xc); // angle from horizontal springing up to pointed apex
  const halfN = Math.floor(nBlocks / 2);
  const totalN = 2 * halfN;

  const pIns = [], pOuts = [], joints = [];
  // Left half: center at (+xc, 0), angle from pi (at -L, 0) down to pi - thMax (at 0, rise)
  for (let j = 0; j <= halfN; j++) {
    const a = Math.PI - (j / halfN) * thMax;
    const nx = Math.cos(a), nz = Math.sin(a);
    const pIn = [xc + (R_arc - 0.5 * t) * nx, (R_arc - 0.5 * t) * nz];
    const pOut = [xc + (R_arc + 0.5 * t) * nx, (R_arc + 0.5 * t) * nz];
    if (j === halfN) {
      // Pointed vertical apex joint on x = 0!
      const zApex = rise;
      const pApexIn = [0, zApex - 0.5 * t / Math.sin(thMax)];
      const pApexOut = [0, zApex + 0.5 * t / Math.sin(thMax)];
      pIns.push(pApexIn); pOuts.push(pApexOut);
      joints.push(makeJoint(pApexIn, pApexOut, [1, 0]));
    } else {
      pIns.push(pIn); pOuts.push(pOut);
      joints.push(makeJoint(pIn, pOut, [Math.sin(a), -Math.cos(a)]));
    }
  }
  // Right half: mirror across x = 0
  for (let j = halfN + 1; j <= totalN; j++) {
    const jMir = totalN - j;
    const pIn = [-pIns[jMir][0], pIns[jMir][1]];
    const pOut = [-pOuts[jMir][0], pOuts[jMir][1]];
    const a = (jMir / halfN) * thMax;
    pIns.push(pIn); pOuts.push(pOut);
    joints.push(makeJoint(pIn, pOut, [Math.sin(a), Math.cos(a)]));
  }

  const blocks = [];
  for (let i = 0; i < totalN; i++) {
    const poly = ensureCCW([pIns[i], pOuts[i], pOuts[i + 1], pIns[i + 1]]);
    const info = polyAreaAndCentroid(poly);
    blocks.push({ idx: i, poly, area: info.area, mass: info.area * depth * density, cx: info.cx, cz: info.cz });
  }
  const plinthL = ensureCCW([[-(L + 0.5 * t + 0.45), -0.75], [-(L - 0.5 * t - 0.25), -0.75], [-(L - 0.5 * t - 0.25), 0], [-(L + 0.5 * t + 0.45), 0]]);
  const plinthR = ensureCCW([[(L - 0.5 * t - 0.25), -0.75], [(L + 0.5 * t + 0.45), -0.75], [(L + 0.5 * t + 0.45), 0], [(L - 0.5 * t - 0.25), 0]]);
  return {
    kind: 'gothic',
    R_eq,
    tOverR,
    thickness: t,
    depth,
    density,
    nBlocks: totalN,
    blocks,
    joints,
    plinths: [plinthL, plinthR],
    saddleLoad: null,
    chainNodes: null,
  };
}

/**
 * Real-time exact 3-DOF static thrust-line feasibility & max-margin solver in pure JS.
 * Searches (H, V_L, f0) maximizing minimum normalized edge margin delta across all N+1 joints.
 */
export function solveThrustLineJS(arch, tiltDeg = 0, mu = 0.85, includeLoad = true) {
  const n = arch.nBlocks;
  const nj = n + 1;
  const alpha = (tiltDeg * Math.PI) / 180;
  const gx = G * Math.sin(alpha), gz = -G * Math.cos(alpha);
  if (includeLoad && arch.saddleLoad && Math.abs(Math.tan(alpha)) > mu + 1e-6) {
    return { feasible: false, margin: 0, points: [] };
  }

  const W = [];
  const Cx = [], Cz = [];
  let totalW = 0;
  for (let i = 0; i < n; i++) {
    let m = arch.blocks[i].mass;
    let cx = arch.blocks[i].cx, cz = arch.blocks[i].cz;
    if (includeLoad && arch.saddleLoad && arch.saddleLoad.blockIdx === i) {
      const ml = arch.saddleLoad.mass;
      cx = (m * cx + ml * arch.saddleLoad.cx) / (m + ml);
      cz = (m * cz + ml * arch.saddleLoad.cz) / (m + ml);
      m += ml;
    }
    const wx = m * gx, wz = m * gz;
    W.push([wx, wz]);
    Cx.push(cx); Cz.push(cz);
    totalW += m * G;
  }

  // Evaluate a candidate (H, V_L, f0) across joints 0..n
  const j0 = arch.joints[0];
  function evalMargin(H, VL, f0) {
    // Force at joint 0: F0 = (H, VL) acting at p0 = pIn0 + f0*(pOut0 - pIn0)
    // Wait: let F0 be expressed in global (x, z) so Fx = H, Fz = VL!
    let fx = H, fz = VL;
    const p0x = j0.pIn[0] + f0 * (j0.pOut[0] - j0.pIn[0]);
    const p0z = j0.pIn[1] + f0 * (j0.pOut[1] - j0.pIn[1]);
    // Moment about origin of F0:
    let m0 = cross2(p0x, p0z, fx, fz);
    let minMarg = Math.min(f0, 1 - f0);
    // Check friction on joint 0
    const nj0 = fx * j0.normal[0] + fz * j0.normal[1];
    const tj0 = fx * j0.tangent[0] + fz * j0.tangent[1];
    if (nj0 <= 0) return { ok: false, score: -10 + nj0 / totalW, pts: [] };
    const muRatio0 = Math.abs(tj0) / nj0;
    if (muRatio0 > mu) minMarg = Math.min(minMarg, (mu - muRatio0) * 0.5);

    const pts = [[p0x, p0z]];
    let curFx = fx, curFz = fz, curM = m0;

    for (let i = 0; i < n; i++) {
      // Equilibrium of block i: F_i - F_{i+1} + W_i = 0 => F_{i+1} = F_i + W_i; M_{i+1} = M_i + c_i x W_i
      curFx += W[i][0];
      curFz += W[i][1];
      curM += cross2(Cx[i], Cz[i], W[i][0], W[i][1]);

      const ji = arch.joints[i + 1];
      const nComp = curFx * ji.normal[0] + curFz * ji.normal[1];
      const tComp = curFx * ji.tangent[0] + curFz * ji.tangent[1];
      if (nComp <= 1e-3) return { ok: false, score: -5 + nComp / totalW, pts: [] };
      const muRatio = Math.abs(tComp) / nComp;
      const muSlack = mu - muRatio;

      // Intersection of line (p x F = curM) with segment [pIn, pOut]:
      // (pIn + f * dP) x F = curM => f = (curM - pIn x F) / (dP x F)
      const dpx = ji.pOut[0] - ji.pIn[0], dpz = ji.pOut[1] - ji.pIn[1];
      const denom = cross2(dpx, dpz, curFx, curFz);
      if (Math.abs(denom) < 1e-6) return { ok: false, score: -8, pts: [] };
      const f = (curM - cross2(ji.pIn[0], ji.pIn[1], curFx, curFz)) / denom;
      const edgeMarg = Math.min(f, 1 - f);
      const localScore = muSlack < 0 ? Math.min(edgeMarg, muSlack * 0.5) : edgeMarg;
      minMarg = Math.min(minMarg, localScore);
      pts.push([ji.pIn[0] + f * dpx, ji.pIn[1] + f * dpz]);
    }
    return { ok: minMarg >= -1e-4, score: minMarg, pts };
  }

  // Reasonable physical scale for H and V_L:
  const baseV = 0.5 * totalW;

  // Coarse grid over (H/W, VL/W, f0) + exact moment-center analytical seed
  let best = { ok: false, score: -1e9, pts: [], H: 0.4 * totalW, VL: baseV, f0: 0.5 };
  // Analytical 3-pin funicular seed passing through left springing center, crown center, right springing center
  const jMid = arch.joints[Math.floor(n / 2)];
  const p0c = j0.center, pMc = jMid.center, pNc = arch.joints[n].center;
  const spanX = Math.max(pNc[0] - p0c[0], 0.5);
  let sumMomentR = 0, sumLeftW = 0, sumLeftMomentM = 0;
  for (let i = 0; i < n; i++) {
    sumMomentR += (pNc[0] - Cx[i]) * (-W[i][1]) - (pNc[1] - Cz[i]) * W[i][0];
    if (i < Math.floor(n / 2)) {
      sumLeftW += -W[i][1];
      sumLeftMomentM += (pMc[0] - Cx[i]) * (-W[i][1]);
    }
  }
  const vLSeed = sumMomentR / spanX;
  const hSeed = Math.max(0.05 * totalW, (vLSeed * (pMc[0] - p0c[0]) - sumLeftMomentM) / Math.max(pMc[1] - p0c[1], 0.3));
  const seedR = evalMargin(hSeed, vLSeed, 0.5);
  if (seedR.score > best.score) best = { ...seedR, H: hSeed, VL: vLSeed, f0: 0.5 };

  for (let hR = 0.12; hR <= 1.20; hR += 0.04) {
    for (let vR = 0.25; vR <= 0.80; vR += 0.05) {
      for (let f0 = 0.05; f0 <= 0.95; f0 += 0.15) {
        const H = hR * totalW, VL = vR * totalW;
        const r = evalMargin(H, VL, f0);
        if (r.score > best.score) best = { ...r, H, VL, f0 };
      }
    }
  }

  // Coordinate-pattern + diagonal refinement around best candidate
  let stepH = 0.03 * totalW, stepV = 0.03 * totalW, stepF = 0.08;
  for (let pass = 0; pass < 18; pass++) {
    let improved = true;
    while (improved) {
      improved = false;
      for (const [dH, dV, dF] of [
        [stepH, 0, 0], [-stepH, 0, 0],
        [0, stepV, 0], [0, -stepV, 0],
        [0, 0, stepF], [0, 0, -stepF],
        [stepH, 0, stepF], [-stepH, 0, -stepF],
        [stepH, 0, -stepF], [-stepH, 0, stepF],
        [stepH, stepV, 0], [-stepH, -stepV, 0],
      ]) {
        const H = best.H + dH, VL = best.VL + dV, f0 = Math.max(0, Math.min(1, best.f0 + dF));
        if (H <= 0.01 * totalW) continue;
        const r = evalMargin(H, VL, f0);
        if (r.score > best.score + 1e-6) {
          best = { ...r, H, VL, f0 };
          improved = true;
        }
      }
    }
    stepH *= 0.55; stepV *= 0.55; stepF *= 0.55;
  }

  return {
    feasible: best.score >= 0,
    margin: Math.max(0, best.score),
    points: best.pts,
    H: best.H,
    VL: best.VL,
  };
}

// ============================================================================
// 2D Sequential-Impulse Rigid-Body Engine (SAT + 2-point clipped manifold)
// ============================================================================

function toWorldVerts(b) {
  const c = Math.cos(b.theta), s = Math.sin(b.theta);
  const out = new Array(b.localPoly.length);
  for (let i = 0; i < b.localPoly.length; i++) {
    const lx = b.localPoly[i][0], lz = b.localPoly[i][1];
    out[i] = [b.x + c * lx - s * lz, b.z + s * lx + c * lz];
  }
  return out;
}

function findBestSeparatingAxis(vertsA, vertsB) {
  let bestDist = -1e18;
  let bestAxis = [0, 1];
  let bestEdgeIdx = 0;
  const nA = vertsA.length;
  for (let i = 0; i < nA; i++) {
    const p0 = vertsA[i], p1 = vertsA[(i + 1) % nA];
    const ex = p1[0] - p0[0], ez = p1[1] - p0[1];
    const elen = Math.hypot(ex, ez) || 1e-12;
    // Outward normal for CCW polygon is (ez, -ex)/elen
    const nx = ez / elen, nz = -ex / elen;
    // Find minimum projection of B along normal minus p0 projection
    let minProj = 1e18;
    const refProj = nx * p0[0] + nz * p0[1];
    for (let k = 0; k < vertsB.length; k++) {
      const d = nx * vertsB[k][0] + nz * vertsB[k][1] - refProj;
      if (d < minProj) minProj = d;
    }
    if (minProj > 0) return { separated: true };
    if (minProj > bestDist) {
      bestDist = minProj;
      bestAxis = [nx, nz];
      bestEdgeIdx = i;
    }
  }
  return { separated: false, dist: bestDist, normal: bestAxis, edgeIdx: bestEdgeIdx };
}

function clipSegmentToLine(pts, p0, nx, nz) {
  if (pts.length === 0) return pts;
  const out = [];
  const d0 = nx * (pts[0][0] - p0[0]) + nz * (pts[0][1] - p0[1]);
  const d1 = pts.length > 1 ? nx * (pts[1][0] - p0[0]) + nz * (pts[1][1] - p0[1]) : d0;
  if (d0 <= 1e-9) out.push(pts[0]);
  if (pts.length > 1) {
    if ((d0 > 1e-9 && d1 <= 1e-9) || (d0 <= 1e-9 && d1 > 1e-9)) {
      const t = d0 / (d0 - d1);
      out.push([pts[0][0] + t * (pts[1][0] - pts[0][0]), pts[0][1] + t * (pts[1][1] - pts[0][1])]);
    }
    if (d1 <= 1e-9) out.push(pts[1]);
  }
  return out;
}

function collidePolys(vertsA, vertsB) {
  const sA = findBestSeparatingAxis(vertsA, vertsB);
  if (sA.separated) return null;
  const sB = findBestSeparatingAxis(vertsB, vertsA);
  if (sB.separated) return null;

  let refVerts, incVerts, edgeIdx, flip, normal;
  // Bias slightly toward A to prevent oscillation on near-parallel faces
  if (sB.dist > sA.dist + 1e-5) {
    refVerts = vertsB; incVerts = vertsA; edgeIdx = sB.edgeIdx; flip = true;
    normal = [-sB.normal[0], -sB.normal[1]]; // points from A -> B
  } else {
    refVerts = vertsA; incVerts = vertsB; edgeIdx = sA.edgeIdx; flip = false;
    normal = [sA.normal[0], sA.normal[1]]; // points from A -> B
  }

  const refNormal = flip ? [-normal[0], -normal[1]] : [normal[0], normal[1]];
  const v1 = refVerts[edgeIdx], v2 = refVerts[(edgeIdx + 1) % refVerts.length];

  // Find incident edge on incVerts most anti-parallel to refNormal
  let minDot = 1e18, incIdx = 0;
  for (let i = 0; i < incVerts.length; i++) {
    const p0 = incVerts[i], p1 = incVerts[(i + 1) % incVerts.length];
    const ex = p1[0] - p0[0], ez = p1[1] - p0[1];
    const elen = Math.hypot(ex, ez) || 1e-12;
    const dot = (ez / elen) * refNormal[0] + (-ex / elen) * refNormal[1];
    if (dot < minDot) { minDot = dot; incIdx = i; }
  }

  let clipPts = [incVerts[incIdx], incVerts[(incIdx + 1) % incVerts.length]];
  // Edge tangent v1 -> v2
  const ex = v2[0] - v1[0], ez = v2[1] - v1[1];
  const elen = Math.hypot(ex, ez) || 1e-12;
  const tx = ex / elen, tz = ez / elen;
  // Clip against side planes at v1 (outward normal -t) and v2 (outward normal +t)
  clipPts = clipSegmentToLine(clipPts, v1, -tx, -tz);
  clipPts = clipSegmentToLine(clipPts, v2, tx, tz);
  if (clipPts.length === 0) return null;

  const contacts = [];
  for (let k = 0; k < clipPts.length; k++) {
    const pt = clipPts[k];
    const sep = refNormal[0] * (pt[0] - v1[0]) + refNormal[1] * (pt[1] - v1[1]);
    if (sep <= 0.0005) {
      contacts.push({ x: pt[0], z: pt[1], pen: Math.max(0, -sep), slot: k });
    }
  }
  if (contacts.length === 0) return null;
  return { nx: normal[0], nz: normal[1], contacts };
}

export class MasonryWorld {
  constructor(arch, { mu = 0.85, tiltDeg = 0, includeLoad = true } = {}) {
    this.arch = arch;
    this.mu = mu;
    this.tiltDeg = tiltDeg;
    this.t = 0;
    this.centeringActive = true;
    this.centeringDropping = false;
    this.centeringDrop = 0;
    this.centeringDropStart = 0;
    this.bodies = [];
    this.staticBodies = [];
    this.warm = new Map();
    this.impactEvents = [];
    this.removedIndices = new Set();

    // Stone voussoir bodies (centered at centroid)
    for (let i = 0; i < arch.nBlocks; i++) {
      const b = arch.blocks[i];
      const localPoly = b.poly.map(([px, pz]) => [px - b.cx, pz - b.cz]);
      const I = polyInertiaAboutCentroid(b.poly, b.mass);
      this.bodies.push({
        id: i,
        kind: 'stone',
        localPoly,
        x: b.cx, z: b.cz, theta: 0,
        vx: 0, vz: 0, omega: 0,
        mass: b.mass, invMass: 1 / b.mass,
        I, invI: 1 / I,
        restX: b.cx, restZ: b.cz,
        removed: false,
      });
    }

    // Saddle load block if present
    if (includeLoad && arch.saddleLoad) {
      const sl = arch.saddleLoad;
      const localPoly = sl.poly.map(([px, pz]) => [px - sl.cx, pz - sl.cz]);
      const I = polyInertiaAboutCentroid(sl.poly, sl.mass);
      this.bodies.push({
        id: arch.nBlocks,
        kind: 'load',
        localPoly,
        x: sl.cx, z: sl.cz, theta: 0,
        vx: 0, vz: 0, omega: 0,
        mass: sl.mass, invMass: 1 / sl.mass,
        I, invI: 1 / I,
        restX: sl.cx, restZ: sl.cz,
        removed: false,
      });
    }

    // Plinths + workshop floor as static bodies
    for (let k = 0; k < arch.plinths.length; k++) {
      this.staticBodies.push({ id: 1000 + k, kind: 'plinth', worldVerts: arch.plinths[k] });
    }
    this.staticBodies.push({
      id: 1099,
      kind: 'floor',
      worldVerts: [[-10, -1.6], [10, -1.6], [10, -0.75], [-10, -0.75]],
    });

    // Centering cradle pads 0.5 mm below each block's intrados
    this.centeringPads = [];
    for (let i = 0; i < arch.nBlocks; i++) {
      const pa = arch.joints[i].pIn, pb = arch.joints[i + 1].pIn;
      const sx = pb[0] - pa[0], sz = pb[1] - pa[1];
      const slen = Math.hypot(sx, sz) || 1e-9;
      let nx = sz / slen, nz = -sx / slen;
      if (nz > 0) { nx = -nx; nz = -nz; }
      const paP = [pa[0] + 0.12 * sx + 0.0004 * nx, pa[1] + 0.12 * sz + 0.0004 * nz];
      const pbP = [pb[0] - 0.12 * sx + 0.0004 * nx, pb[1] - 0.12 * sz + 0.0004 * nz];
      const padBase = ensureCCW([paP, pbP, [pbP[0] + 0.09 * nx, pbP[1] + 0.09 * nz], [paP[0] + 0.09 * nx, paP[1] + 0.09 * nz]]);
      this.centeringPads.push({ id: 2000 + i, baseVerts: padBase });
    }

    this._refreshWorldVerts();
  }

  strikeCentering() {
    if (!this.centeringActive || this.centeringDropping) return;
    this.centeringDropping = true;
    this.centeringDropStart = this.t;
  }

  removeStone(idx) {
    const b = this.bodies[idx];
    if (!b || b.kind !== 'stone' || b.removed) return false;
    b.removed = true;
    this.removedIndices.add(idx);
    // Wake neighbors slightly? No, gravity immediately acts!
    return true;
  }

  _refreshWorldVerts() {
    for (const b of this.bodies) {
      if (!b.removed) b.worldVerts = toWorldVerts(b);
    }
    const dz = this.centeringDrop;
    for (const p of this.centeringPads) {
      p.worldVerts = p.baseVerts.map(([x, z]) => [x, z - dz]);
    }
  }

  step(frameDt = 1 / 60, substeps = 4, iterations = 55) {
    const dt = frameDt / substeps;
    const ar = (this.tiltDeg * Math.PI) / 180;
    const gx = G * Math.sin(ar), gz = -G * Math.cos(ar);

    for (let sub = 0; sub < substeps; sub++) {
      this.t += dt;
      if (this.centeringDropping && this.centeringActive) {
        const u = Math.min(1, (this.t - this.centeringDropStart) / 0.65);
        this.centeringDrop = 1.45 * 0.5 * (1 - Math.cos(Math.PI * u));
        if (u >= 1) {
          this.centeringActive = false;
          this.centeringDropping = false;
        }
      }
      this._refreshWorldVerts();

      // Apply gravity
      for (const b of this.bodies) {
        if (b.removed) continue;
        b.vx += gx * dt;
        b.vz += gz * dt;
      }

      // Narrowphase contacts
      const manifolds = [];
      const activeBodies = this.bodies.filter(b => !b.removed);

      // Stone-stone (and stone-load)
      for (let i = 0; i < activeBodies.length; i++) {
        const a = activeBodies[i];
        for (let j = i + 1; j < activeBodies.length; j++) {
          const b = activeBodies[j];
          // Quick AABB check
          if (Math.abs(a.x - b.x) > 1.2 || Math.abs(a.z - b.z) > 1.2) continue;
          const res = collidePolys(a.worldVerts, b.worldVerts);
          if (res) manifolds.push({ a, b, isStaticB: false, nx: res.nx, nz: res.nz, contacts: res.contacts });
        }
        // Static plinths & floor
        for (const sb of this.staticBodies) {
          const res = collidePolys(a.worldVerts, sb.worldVerts);
          if (res) manifolds.push({ a, b: sb, isStaticB: true, nx: res.nx, nz: res.nz, contacts: res.contacts });
        }
        // Centering pads if still close
        if (this.centeringActive && this.centeringDrop < 0.25 && a.kind === 'stone') {
          const pad = this.centeringPads[a.id];
          if (pad) {
            const res = collidePolys(a.worldVerts, pad.worldVerts);
            if (res) manifolds.push({ a, b: pad, isStaticB: true, nx: res.nx, nz: res.nz, contacts: res.contacts });
          }
        }
      }

      // Pre-step & warm start
      const nextWarm = new Map();
      const slop = 0.0006;
      const baumgarte = 0.18 / dt;
      for (const m of manifolds) {
        const { a, b, isStaticB, nx, nz } = m;
        const tx = -nz, tz = nx;
        const muEff = (b.kind === 'centering') ? 0.45 : this.mu;
        m.tx = tx; m.tz = tz; m.mu = muEff;

        for (const c of m.contacts) {
          const key = `${a.id}:${b.id}:${c.slot}`;
          const prev = this.warm.get(key);
          c.key = key;
          c.rax = c.x - a.x; c.raz = c.z - a.z;
          c.rbx = isStaticB ? 0 : c.x - b.x;
          c.rbz = isStaticB ? 0 : c.z - b.z;

          const rAxN = c.rax * nz - c.raz * nx;
          const rBxN = isStaticB ? 0 : (c.rbx * nz - c.rbz * nx);
          const rAxT = c.rax * tz - c.raz * tx;
          const rBxT = isStaticB ? 0 : (c.rbx * tz - c.rbz * tx);

          const invB = isStaticB ? 0 : b.invMass;
          const invIB = isStaticB ? 0 : b.invI;
          c.effN = 1 / Math.max(a.invMass + invB + rAxN * rAxN * a.invI + rBxN * rBxN * invIB, 1e-12);
          c.effT = 1 / Math.max(a.invMass + invB + rAxT * rAxT * a.invI + rBxT * rBxT * invIB, 1e-12);
          c.bias = Math.max(0, c.pen - slop) * baumgarte;

          if (prev) {
            c.jn = prev.jn;
            c.jt = prev.jt;
            c.wasNew = false;
            const px = c.jn * nx + c.jt * tx;
            const pz = c.jn * nz + c.jt * tz;
            a.vx -= px * a.invMass; a.vz -= pz * a.invMass;
            a.omega -= (c.rax * pz - c.raz * px) * a.invI;
            if (!isStaticB) {
              b.vx += px * b.invMass; b.vz += pz * b.invMass;
              b.omega += (c.rbx * pz - c.rbz * px) * b.invI;
            }
          } else {
            c.jn = 0; c.jt = 0;
            c.wasNew = true;
          }
        }
      }

      // Sequential impulse iterations
      for (let it = 0; it < iterations; it++) {
        for (const m of manifolds) {
          const { a, b, isStaticB, nx, nz, tx, tz, mu: muEff } = m;
          for (const c of m.contacts) {
            const vax = a.vx - a.omega * c.raz, vaz = a.vz + a.omega * c.rax;
            const vbx = isStaticB ? 0 : b.vx - b.omega * c.rbz;
            const vbz = isStaticB ? 0 : b.vz + b.omega * c.rbx;
            const rvx = vbx - vax, rvz = vbz - vaz;

            // Friction
            const vt = rvx * tx + rvz * tz;
            let djt = -vt * c.effT;
            const maxJt = muEff * c.jn;
            const oldJt = c.jt;
            c.jt = Math.max(-maxJt, Math.min(maxJt, oldJt + djt));
            djt = c.jt - oldJt;
            const ftx = djt * tx, ftz = djt * tz;
            a.vx -= ftx * a.invMass; a.vz -= ftz * a.invMass;
            a.omega -= (c.rax * ftz - c.raz * ftx) * a.invI;
            if (!isStaticB) {
              b.vx += ftx * b.invMass; b.vz += ftz * b.invMass;
              b.omega += (c.rbx * ftz - c.rbz * ftx) * b.invI;
            }

            // Normal impulse (zero tension: jn >= 0)
            const vax2 = a.vx - a.omega * c.raz, vaz2 = a.vz + a.omega * c.rax;
            const vbx2 = isStaticB ? 0 : b.vx - b.omega * c.rbz;
            const vbz2 = isStaticB ? 0 : b.vz + b.omega * c.rbx;
            const vn = (vbx2 - vax2) * nx + (vbz2 - vaz2) * nz;
            let djn = (-vn + c.bias) * c.effN;
            const oldJn = c.jn;
            c.jn = Math.max(0, oldJn + djn);
            djn = c.jn - oldJn;
            const fnx = djn * nx, fnz = djn * nz;
            a.vx -= fnx * a.invMass; a.vz -= fnz * a.invMass;
            a.omega -= (c.rax * fnz - c.raz * fnx) * a.invI;
            if (!isStaticB) {
              b.vx += fnx * b.invMass; b.vz += fnz * b.invMass;
              b.omega += (c.rbx * fnz - c.rbz * fnx) * b.invI;
            }
          }
        }
      }

      // Store warm-starting & emit impact audio events
      for (const m of manifolds) {
        for (const c of m.contacts) {
          nextWarm.set(c.key, { jn: c.jn, jt: c.jt });
          if (c.wasNew && c.jn > 18 && this.t > 0.08 && this.impactEvents.length < 32) {
            this.impactEvents.push({ x: c.x, strength: Math.min(1, c.jn / 180) });
          }
        }
      }
      this.warm = nextWarm;

      // Integrate positions (minimal damping only for numerical clean rest)
      for (const b of activeBodies) {
        b.vx *= 0.9994; b.vz *= 0.9994; b.omega *= 0.9992;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.theta += b.omega * dt;
      }
    }
    this._refreshWorldVerts();
  }

  metrics() {
    let maxDisp = 0, ke = 0, crownDrop = 0;
    const crownIdx = Math.floor(this.arch.nBlocks / 2);
    for (const b of this.bodies) {
      if (b.removed) continue;
      const disp = Math.hypot(b.x - b.restX, b.z - b.restZ);
      if (disp > maxDisp) maxDisp = disp;
      ke += 0.5 * b.mass * (b.vx * b.vx + b.vz * b.vz) + 0.5 * b.I * b.omega * b.omega;
      if (b.id === crownIdx) crownDrop = b.restZ - b.z;
    }
    return {
      t: this.t,
      maxDisp,
      crownDrop,
      ke,
      collapsed: maxDisp > 0.25,
    };
  }
}

export const TRIALS = [
  {
    id: 'heyman',
    title: "1. Heyman's Razor",
    goal: 'Find the thinnest standing semicircle (must be <= 0.118 t/R and stand 3.0 s).',
    preset: 'circular',
    defaults: { tOverR: 0.095, loadRatio: 0, tiltDeg: 0 },
    lockPreset: true,
    lockLoad: true,
    lockTilt: true,
    checkWin: (sim, arch) => !sim.centeringActive && !sim.centeringDropping && arch.kind === 'circular' && arch.tOverR <= 0.118 && sim.metrics().maxDisp < 0.12,
  },
  {
    id: 'half_stone',
    title: '2. Half the Stone',
    goal: 'Span 6 m with paper-thin stone (t/R <= 0.065) and stand 3.0 s after striking centering.',
    preset: 'catenary',
    defaults: { tOverR: 0.060, loadRatio: 0, tiltDeg: 0 },
    lockPreset: false,
    lockLoad: true,
    lockTilt: true,
    checkWin: (sim, arch) => !sim.centeringActive && !sim.centeringDropping && arch.tOverR <= 0.065 && sim.metrics().maxDisp < 0.12,
  },
  {
    id: 'spire',
    title: '3. Off-Center Spire',
    goal: 'Hold a 1.40x quarter-span load at t/R = 0.14 using Hooke hanging inversion.',
    preset: 'circular',
    defaults: { tOverR: 0.140, loadRatio: 1.40, tiltDeg: 0 },
    lockPreset: false,
    lockLoad: true,
    lockTilt: true,
    checkWin: (sim, arch) => !sim.centeringActive && !sim.centeringDropping && arch.saddleLoad && sim.metrics().maxDisp < 0.12,
  },
  {
    id: 'quake',
    title: '4. The Earthquake',
    goal: 'Survive 14 deg gravity tilt at t/R = 0.16 (compare Semicircle vs Catenary).',
    preset: 'circular',
    defaults: { tOverR: 0.160, loadRatio: 0, tiltDeg: 14 },
    lockPreset: false,
    lockLoad: true,
    lockTilt: false,
    checkWin: (sim, _arch) => !sim.centeringActive && !sim.centeringDropping && sim.tiltDeg >= 14 && sim.metrics().maxDisp < 0.12,
  },
  {
    id: 'keystone',
    title: '5. Keystone Pull',
    goal: 'Strike centering so the arch stands, then tap the middle keystone to trigger collapse.',
    preset: 'circular',
    defaults: { tOverR: 0.140, loadRatio: 0, tiltDeg: 0 },
    lockPreset: true,
    lockLoad: true,
    lockTilt: true,
    checkWin: (sim, _arch) => sim.removedIndices.size > 0 && sim.metrics().collapsed,
  },
];
