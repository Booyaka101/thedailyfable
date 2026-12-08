// Interactive optical fluid unmixing studio for Day 73: UNSTIRRED
import { FluidVatSim, GLYCERIN_BASE, SIGMA } from './fluid_sim.js';

const TWO_PI = Math.PI * 2;
const THETA1_CYC = 1.35 * TWO_PI;
const THETA2_CYC = -0.75 * TWO_PI;

const FLUID_BASE = {
  glyc: [GLYCERIN_BASE[0], GLYCERIN_BASE[1], GLYCERIN_BASE[2]],
  oil: [0.915, 0.942, 0.968],
  water: [0.896, 0.942, 0.978],
};

const SIGMA_MAT = Array.isArray(SIGMA[0])
  ? SIGMA
  : [
      [SIGMA[0], SIGMA[1], SIGMA[2]],
      [SIGMA[3], SIGMA[4], SIGMA[5]],
      [SIGMA[6], SIGMA[7], SIGMA[8]],
    ];

const TRIAL_DEFS = {
  1: {
    name: '1. Taylor 1966',
    goal: 'Concentric (e = 0): crank or auto-run +4 turns to smear into circular rings, then unwind -4 back to crisp drops.',
    fluid: 'glyc',
    diff: 0,
    target: 'drops',
    concentric: true,
  },
  2: {
    name: '2. Chaotic Swap',
    goal: 'Eccentric Chaos (e = 0.30, Re = 0.01): stir 4 asymmetric cycles (128x filament stretch), then reverse the crank to unmix.',
    fluid: 'glyc',
    diff: 0,
    target: 'sun',
    concentric: false,
  },
  3: {
    name: '3. Inertia Break',
    goal: 'Water (Re = 300): run the exact same +4 / -4 crank protocol and watch fluid inertia shatter time-reversibility.',
    fluid: 'water',
    diff: 0,
    target: 'sun',
    concentric: false,
  },
  4: {
    name: '4. Batchelor Cliff',
    goal: 'Diffusion (Pe = 1,300): sub-micron filament stretching amplifies molecular diffusion so unmixing fails (NCC < 0.08).',
    fluid: 'glyc',
    diff: 5e-4,
    target: 'sun',
    concentric: false,
  },
  5: {
    name: '5. Palimpsest',
    goal: 'Two-Turn Secret: stir +2 cycles, click Stamp Moon at Turn 2, stir +2 more to Turn 4, then unwind to Turn 2 (Moon) and Turn 0 (Sun).',
    fluid: 'glyc',
    diff: 0,
    target: 'palimpsest',
    concentric: false,
  },
};

function expDecayColor(c0, c1, c2, base) {
  const s = SIGMA_MAT;
  const r = base[0] * Math.exp(-(c0 * s[0][0] + c1 * s[1][0] + c2 * s[2][0]));
  const g = base[1] * Math.exp(-(c0 * s[0][1] + c1 * s[1][1] + c2 * s[2][1]));
  const b = base[2] * Math.exp(-(c0 * s[0][2] + c1 * s[1][2] + c2 * s[2][2]));
  return [
    Math.max(0, Math.min(255, (r * 255) | 0)),
    Math.max(0, Math.min(255, (g * 255) | 0)),
    Math.max(0, Math.min(255, (b * 255) | 0)),
  ];
}

class BrassClickAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.acc1 = 0;
    this.acc2 = 0;
  }

  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // ignore blocked audio contexts
    }
  }

  tick(dTh1, dTh2, fluidKind) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const step = TWO_PI / 44;
    this.acc1 += Math.abs(dTh1);
    this.acc2 += Math.abs(dTh2);
    let fired = false;
    if (this.acc1 >= step) {
      this.acc1 %= step;
      this._click(fluidKind === 'water' ? 1480 : fluidKind === 'oil' ? 1120 : 860, 0.045);
      fired = true;
    }
    if (!fired && this.acc2 >= step) {
      this.acc2 %= step;
      this._click(fluidKind === 'water' ? 1240 : 720, 0.038);
    }
  }

  chime(freq = 660) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.498, now + 0.14);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.22);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {
      // ignore
    }
  }

  _click(freq, amp) {
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.42, now + 0.018);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.0004, now + 0.022);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.025);
    } catch {
      // ignore
    }
  }
}

export function initStudio() {
  const canvas = document.getElementById('vatCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const isCoarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const nParticles = isCoarse ? 22000 : 30000;
  const rasterRes = isCoarse ? 210 : 250;
  const sim = new FluidVatSim({ nParticles, rasterRes });
  const audio = new BrassClickAudio();

  const offCanvas = document.createElement('canvas');
  offCanvas.width = rasterRes;
  offCanvas.height = rasterRes;
  const offCtx = offCanvas.getContext('2d');
  const offImg = offCtx.createImageData(rasterRes, rasterRes);

  const state = {
    trialIdx: 2,
    tool: 'crank', // 'crank' | 'paint'
    pigment: 1, // 0=Prussian, 1=Vermilion, 2=Ochre
    soundOn: true,
    dirtyRaster: true,
    ncc: 1.0,
    nccSun: 1.0,
    nccMoon: 0.0,
    queue: [], // list of { type: 'step', d1, d2, dt } | { type: 'stampMoon' }
    autoRunning: false,
    dragMode: null, // 'inner' | 'outer' | 'paint'
    dragPrevAng: 0,
    dragLastPt: null,
    cssW: 540,
    cssH: 540,
    dpr: 1,
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);
  const elNcc = $('rdNcc');
  const elAng = $('rdAngles');
  const elRegime = $('rdRegime');
  const elStatus = $('rdStatus');
  const elGoal = $('trialGoal');
  const elDiffVal = $('valDiff');
  const slDiff = $('slDiff');
  const btnStampMoon = $('btnStampMoon');
  const btnAuto = $('btnAuto');
  const paintBar = $('paintPigments');

  function getDiffFromSlider(raw) {
    // 0 -> 0 (Pe Inf); 1..100 -> log scale 1e-6 .. 2e-3
    const v = Number(raw);
    if (v <= 0) return 0;
    const t = v / 100;
    return Math.pow(10, -6 + t * (Math.log10(2e-3) + 6));
  }

  function setSliderFromDiff(d) {
    if (!slDiff) return;
    if (d <= 1e-9) {
      slDiff.value = '0';
      return;
    }
    const t = (Math.log10(d) + 6) / (Math.log10(2e-3) + 6);
    slDiff.value = String(Math.round(Math.max(1, Math.min(100, t * 100))));
  }

  function formatPe(d) {
    if (d <= 1e-9) return 'Pe = Inf (D = 0)';
    const pe = Math.round(0.65 / d);
    return `Pe = ${pe.toLocaleString('en-US')}`;
  }

  function queueCrankArc(d1Total, d2Total, nSteps = 22, dtPerStep = 0.025) {
    for (let i = 0; i < nSteps; i++) {
      state.queue.push({ type: 'step', d1: d1Total / nSteps, d2: d2Total / nSteps, dt: dtPerStep });
    }
  }

  function queueCycle(dir) {
    if (sim.concentric) {
      queueCrankArc(dir * TWO_PI, 0, 26, 0.022);
      return;
    }
    if (dir > 0) {
      queueCrankArc(THETA1_CYC, 0, 18, 0.022);
      queueCrankArc(0, THETA2_CYC, 14, 0.022);
    } else {
      queueCrankArc(0, -THETA2_CYC, 14, 0.022);
      queueCrankArc(-THETA1_CYC, 0, 18, 0.022);
    }
  }

  function startAutoProtocol() {
    audio.unlock();
    state.queue.length = 0;
    state.autoRunning = true;
    const nearOrigin = Math.hypot(sim.theta1, sim.theta2) < 0.25;
    if (state.trialIdx === 5) {
      if (nearOrigin) {
        for (let c = 0; c < 2; c++) queueCycle(1);
        state.queue.push({ type: 'stampMoon' });
        for (let c = 0; c < 2; c++) queueCycle(1);
        for (let c = 0; c < 2; c++) queueCycle(-1);
        state.queue.push({ type: 'pause', frames: 28 });
        for (let c = 0; c < 2; c++) queueCycle(-1);
      } else {
        const remRev = sim.theta1 / THETA1_CYC;
        const nHalf = Math.max(1, Math.round(Math.abs(remRev) * 2));
        for (let k = 0; k < nHalf; k++) {
          const frac = Math.min(1, Math.abs(remRev) / nHalf);
          const sgn = remRev >= 0 ? -1 : 1;
          queueCrankArc(0, sgn * THETA2_CYC * frac, 10, 0.022);
          queueCrankArc(sgn * THETA1_CYC * frac, 0, 12, 0.022);
        }
      }
      updateUI();
      return;
    }

    const nCyc = sim.concentric ? 4 : 4;
    if (nearOrigin) {
      for (let c = 0; c < nCyc; c++) queueCycle(1);
      state.queue.push({ type: 'pause', frames: 18 });
      for (let c = 0; c < nCyc; c++) queueCycle(-1);
    } else {
      // Unwind smoothly back toward theta = 0
      const d1 = -sim.theta1;
      const d2 = -sim.theta2;
      if (sim.concentric) {
        queueCrankArc(d1, 0, 48, 0.022);
      } else {
        const cycApprox = Math.max(1, Math.round(Math.abs(d1) / THETA1_CYC));
        for (let c = 0; c < cycApprox; c++) {
          queueCrankArc(0, d2 / cycApprox, 12, 0.022);
          queueCrankArc(d1 / cycApprox, 0, 16, 0.022);
        }
      }
    }
    updateUI();
  }

  function applyTrial(n) {
    state.trialIdx = n;
    state.queue.length = 0;
    state.autoRunning = false;
    sim.setTrial(n);
    setSliderFromDiff(sim.diffusivity);
    try {
      localStorage.setItem('day73_trial', String(n));
    } catch {
      // ignore storage errors
    }
    state.dirtyRaster = true;
    recomputeNCC();
    updateUI();
  }

  function recomputeNCC() {
    if (state.trialIdx === 5) {
      state.nccSun = sim.computeNCC('sun');
      state.nccMoon = sim.moonStamped ? sim.computeNCC('moon') : 0;
      state.ncc = Math.max(state.nccSun, state.nccMoon);
    } else {
      const tgt = TRIAL_DEFS[state.trialIdx].target;
      state.ncc = sim.computeNCC(tgt);
      state.nccSun = state.ncc;
      state.nccMoon = 0;
    }
  }

  function updateUI() {
    const def = TRIAL_DEFS[state.trialIdx];
    for (let i = 1; i <= 5; i++) {
      const b = $('trial' + i);
      if (b) b.classList.toggle('active', state.trialIdx === i);
    }
    for (const k of ['glyc', 'oil', 'water']) {
      const b = $('fl_' + k);
      if (b) b.classList.toggle('active', sim.fluidKind === k);
    }
    const bCrank = $('toolCrank');
    const bPaint = $('toolPaint');
    if (bCrank) bCrank.classList.toggle('active', state.tool === 'crank');
    if (bPaint) bPaint.classList.toggle('active', state.tool === 'paint');
    if (paintBar) paintBar.style.display = state.tool === 'paint' ? 'flex' : 'none';
    for (let p = 0; p < 3; p++) {
      const b = $('pig' + p);
      if (b) b.classList.toggle('active', state.pigment === p);
    }
    const bSound = $('btnSound');
    if (bSound) {
      bSound.textContent = state.soundOn ? 'Sound: On' : 'Sound: Off';
      bSound.classList.toggle('active', state.soundOn);
    }
    if (elGoal) elGoal.textContent = def.goal;
    if (elDiffVal) elDiffVal.textContent = formatPe(sim.diffusivity);

    if (btnStampMoon) {
      btnStampMoon.style.display = state.trialIdx === 5 ? '' : 'none';
      btnStampMoon.disabled = sim.moonStamped;
      btnStampMoon.textContent = sim.moonStamped ? 'Moon Stamped' : 'Stamp Moon (Turn 2)';
    }

    if (btnAuto) {
      const nearOrigin = Math.hypot(sim.theta1, sim.theta2) < 0.25;
      btnAuto.textContent = state.queue.length > 0
        ? 'Stop Run'
        : nearOrigin
          ? (state.trialIdx === 5 ? 'Auto Run (Sun -> Moon -> Unmix)' : 'Auto Run (+4 / -4 Cycles)')
          : 'Unwind Back to 0';
    }

    // Telemetry updates
    const rev1 = sim.theta1 / TWO_PI;
    const rev2 = sim.theta2 / TWO_PI;
    if (elAng) {
      elAng.textContent = `${rev1 >= 0 ? '+' : ''}${rev1.toFixed(2)}r / ${rev2 >= 0 ? '+' : ''}${rev2.toFixed(2)}r`;
    }
    if (elRegime) {
      const reStr = sim.fluidKind === 'glyc' ? 'Re 0.01' : sim.fluidKind === 'oil' ? 'Re 40' : 'Re 300';
      const eccStr = sim.concentric ? 'e=0.00' : 'e=0.30';
      elRegime.textContent = `${reStr} | ${eccStr}`;
    }

    const nearOrigin = Math.hypot(sim.theta1, sim.theta2) < 0.35;
    if (elNcc) {
      if (state.trialIdx === 5) {
        elNcc.textContent = sim.moonStamped
          ? `Sun ${(state.nccSun * 100).toFixed(0)}% | Moon ${(state.nccMoon * 100).toFixed(0)}%`
          : `Sun ${(state.nccSun * 100).toFixed(1)}%`;
      } else {
        elNcc.textContent = `${(state.ncc * 100).toFixed(1)}% (${state.ncc.toFixed(3)})`;
      }
      elNcc.className = '';
      if (state.ncc >= 0.72) elNcc.style.color = 'var(--mint)';
      else if (nearOrigin && state.ncc < 0.35) elNcc.style.color = 'var(--red)';
      else elNcc.style.color = 'var(--amber)';
    }

    if (elStatus) {
      if (state.queue.length > 0) {
        elStatus.textContent = 'Cranking...';
        elStatus.style.color = 'var(--cyan)';
      } else if (state.trialIdx === 5) {
        if (!sim.moonStamped && rev1 > 1.8) {
          elStatus.textContent = 'Turn 2: Stamp Moon';
          elStatus.style.color = 'var(--amber)';
        } else if (sim.moonStamped && state.nccMoon > 0.65) {
          elStatus.textContent = 'Turn 2: Moon sharp';
          elStatus.style.color = 'var(--mint)';
        } else if (sim.moonStamped && nearOrigin && state.nccSun > 0.68) {
          elStatus.textContent = 'Turn 0: Sun sharp';
          elStatus.style.color = 'var(--mint)';
        } else if (state.ncc < 0.25) {
          elStatus.textContent = 'Both hidden in chaos';
          elStatus.style.color = 'var(--amber)';
        } else {
          elStatus.textContent = nearOrigin ? 'Turn 0: Sun ready' : 'Stirring palimpsest';
          elStatus.style.color = 'var(--fg)';
        }
      } else if (nearOrigin) {
        if (state.ncc > 0.90) {
          elStatus.textContent = 'Time reversed';
          elStatus.style.color = 'var(--mint)';
        } else if (state.ncc < 0.35) {
          elStatus.textContent = sim.diffusivity >= 1e-4 ? 'Batchelor diffusion loss' : `Re=${sim.fluidKind === 'water' ? 300 : 40} inertia loss`;
          elStatus.style.color = 'var(--red)';
        } else {
          elStatus.textContent = 'Ready at Turn 0';
          elStatus.style.color = 'var(--fg)';
        }
      } else {
        elStatus.textContent = state.ncc < 0.20 ? 'Chaotic filaments' : 'Stretching dye';
        elStatus.style.color = 'var(--amber)';
      }
    }
  }

  function paintRaster() {
    if (!state.dirtyRaster) return;
    state.dirtyRaster = false;
    const conc = sim.rasterize();
    const N = rasterRes;
    const data = offImg.data;
    const base = FLUID_BASE[sim.fluidKind] || FLUID_BASE.glyc;
    const e = sim.e;
    const r1Sq = sim.R1 * sim.R1;
    const r2Sq = sim.R2 * sim.R2;

    for (let j = 0; j < N; j++) {
      const y = 1.02 - (2.04 * (j + 0.5)) / N;
      for (let i = 0; i < N; i++) {
        const x = -1.02 + (2.04 * (i + 0.5)) / N;
        const pIdx = (j * N + i) * 3;
        const idx4 = (j * N + i) * 4;
        const d2 = x * x + y * y;
        const d1 = (x + e) * (x + e) + y * y;
        if (d2 > r2Sq || d1 < r1Sq) {
          data[idx4] = 8;
          data[idx4 + 1] = 12;
          data[idx4 + 2] = 20;
          data[idx4 + 3] = 0;
          continue;
        }
        const [r, g, b] = expDecayColor(conc[pIdx], conc[pIdx + 1], conc[pIdx + 2], base);
        data[idx4] = r;
        data[idx4 + 1] = g;
        data[idx4 + 2] = b;
        data[idx4 + 3] = 255;
      }
    }
    offCtx.putImageData(offImg, 0, 0);
  }

  function vatGeom() {
    const W = state.cssW;
    const H = state.cssH;
    const S = Math.min(W, H);
    const cx = W * 0.5;
    const cy = H * 0.5;
    const R = S * 0.405;
    return { W, H, S, cx, cy, R };
  }

  function render() {
    paintRaster();
    const { W, H, cx, cy, R } = vatGeom();
    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Subtle bench vignette
    const bgGrad = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.45);
    bgGrad.addColorStop(0, '#0f1623');
    bgGrad.addColorStop(1, '#06090f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Outer brass bezel shadow + body
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.11, 0, TWO_PI);
    ctx.fillStyle = '#090d14';
    ctx.fill();

    const brassGrad = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    brassGrad.addColorStop(0, '#9c7838');
    brassGrad.addColorStop(0.5, '#59421c');
    brassGrad.addColorStop(1, '#b88f46');
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.075, 0, TWO_PI);
    ctx.strokeStyle = brassGrad;
    ctx.lineWidth = Math.max(4, R * 0.052);
    ctx.stroke();

    // 44 outer detent tick marks rotating with theta2
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-sim.theta2);
    for (let k = 0; k < 44; k++) {
      const ang = (k / 44) * TWO_PI;
      const major = k % 11 === 0;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * R * 1.015, Math.sin(ang) * R * 1.015);
      ctx.lineTo(Math.cos(ang) * R * (major ? 1.105 : 1.065), Math.sin(ang) * R * (major ? 1.105 : 1.065));
      ctx.strokeStyle = major ? '#f3c669' : '#3a4659';
      ctx.lineWidth = major ? 2.2 : 1.1;
      ctx.stroke();
    }
    ctx.restore();

    // Fluid disc clipped cleanly to R2
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.998, 0, TWO_PI);
    ctx.clip();
    ctx.fillStyle = sim.fluidKind === 'water' ? '#e4eff7' : sim.fluidKind === 'oil' ? '#e9eff5' : '#f3ede0';
    ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    const drawSide = R * 2.04;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offCanvas, cx - drawSide * 0.5, cy - drawSide * 0.5, drawSide, drawSide);

    // Soft glass highlight sheen
    const sheen = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.35, R * 0.05, cx, cy, R);
    sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
    sheen.addColorStop(0.65, 'rgba(255,255,255,0.0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = sheen;
    ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    ctx.restore();

    // Borosilicate glass wall rim
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TWO_PI);
    ctx.strokeStyle = '#7bd4f5';
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Outer Crank Handle Peg (theta2)
    const oAng = -sim.theta2;
    const oPx = cx + Math.cos(oAng) * R * 1.13;
    const oPy = cy + Math.sin(oAng) * R * 1.13;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(oAng) * R * 1.03, cy + Math.sin(oAng) * R * 1.03);
    ctx.lineTo(oPx, oPy);
    ctx.strokeStyle = '#e8aa46';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(oPx, oPy, Math.max(7, R * 0.044), 0, TWO_PI);
    ctx.fillStyle = '#e8aa46';
    ctx.fill();
    ctx.strokeStyle = '#18130a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner eccentric steel-and-brass rotor at (-sim.e, 0)
    const ix = cx - sim.e * R;
    const iy = cy;
    const ir = sim.R1 * R;

    const rotorGrad = ctx.createRadialGradient(ix - ir * 0.25, iy - ir * 0.25, ir * 0.08, ix, iy, ir);
    rotorGrad.addColorStop(0, '#3a465c');
    rotorGrad.addColorStop(0.75, '#19212e');
    rotorGrad.addColorStop(1, '#0d121b');
    ctx.beginPath();
    ctx.arc(ix, iy, ir, 0, TWO_PI);
    ctx.fillStyle = rotorGrad;
    ctx.fill();
    ctx.strokeStyle = '#b8944c';
    ctx.lineWidth = Math.max(2.5, R * 0.02);
    ctx.stroke();

    // Inner rotor radial tick marks rotating with theta1
    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(-sim.theta1);
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * TWO_PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * ir * 0.72, Math.sin(ang) * ir * 0.72);
      ctx.lineTo(Math.cos(ang) * ir * 0.94, Math.sin(ang) * ir * 0.94);
      ctx.strokeStyle = k === 0 ? '#5cd6f5' : '#6c7c96';
      ctx.lineWidth = k === 0 ? 3 : 1.2;
      ctx.stroke();
    }
    // Inner crank arm & cyan grip knob
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ir * 0.68, 0);
    ctx.strokeStyle = '#5cd6f5';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ir * 0.68, 0, Math.max(6, ir * 0.14), 0, TWO_PI);
    ctx.fillStyle = '#5cd6f5';
    ctx.fill();
    ctx.strokeStyle = '#07131a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Subtle center shaft pin
    ctx.beginPath();
    ctx.arc(ix, iy, Math.max(4, ir * 0.1), 0, TWO_PI);
    ctx.fillStyle = '#d4aa5b';
    ctx.fill();

    ctx.restore();
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(200, Math.round(rect.width));
    const h = Math.max(200, Math.round(rect.height || rect.width));
    if (w !== state.cssW || h !== state.cssH || dpr !== state.dpr) {
      state.cssW = w;
      state.cssH = h;
      state.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
  }

  // Pointer interaction (crank inner / crank outer / paint dye)
  function canvasPt(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (ev) => {
    audio.unlock();
    if (state.queue.length > 0) {
      state.queue.length = 0;
      state.autoRunning = false;
    }
    const p = canvasPt(ev);
    const { cx, cy, R } = vatGeom();
    const ix = cx - sim.e * R;
    const iy = cy;
    const distInner = Math.hypot(p.x - ix, p.y - iy);
    const distOuter = Math.hypot(p.x - cx, p.y - cy);

    if (state.tool === 'paint' && distOuter <= R * 0.98 && distInner >= sim.R1 * R * 1.02) {
      state.dragMode = 'paint';
      state.dragLastPt = p;
      const xN = (p.x - cx) / R;
      const yN = -(p.y - cy) / R;
      sim.paintDye(xN, yN, state.pigment, 0.055);
      state.dirtyRaster = true;
      recomputeNCC();
      updateUI();
    } else if (distOuter >= R * 0.80) {
      state.dragMode = 'outer';
      state.dragPrevAng = Math.atan2(p.y - cy, p.x - cx);
    } else {
      state.dragMode = 'inner';
      state.dragPrevAng = Math.atan2(p.y - iy, p.x - ix);
    }
    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      // ignore synthetic events without active pointerId
    }
    ev.preventDefault();
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!state.dragMode) return;
    const p = canvasPt(ev);
    const { cx, cy, R } = vatGeom();
    if (state.dragMode === 'paint') {
      if (state.dragLastPt && Math.hypot(p.x - state.dragLastPt.x, p.y - state.dragLastPt.y) >= 3) {
        const xN = (p.x - cx) / R;
        const yN = -(p.y - cy) / R;
        sim.paintDye(xN, yN, state.pigment, 0.05);
        state.dragLastPt = p;
        state.dirtyRaster = true;
        recomputeNCC();
        updateUI();
      }
      return;
    }
    const refX = state.dragMode === 'inner' ? cx - sim.e * R : cx;
    const refY = cy;
    const ang = Math.atan2(p.y - refY, p.x - refX);
    let dScreen = ang - state.dragPrevAng;
    while (dScreen > Math.PI) dScreen -= TWO_PI;
    while (dScreen < -Math.PI) dScreen += TWO_PI;
    state.dragPrevAng = ang;
    const dTh = -dScreen;
    if (Math.abs(dTh) > 1e-5) {
      if (state.dragMode === 'inner') {
        sim.stepCrank(dTh, 0, 0.02);
        audio.tick(dTh, 0, sim.fluidKind);
      } else {
        sim.stepCrank(0, dTh, 0.02);
        audio.tick(0, dTh, sim.fluidKind);
      }
      state.dirtyRaster = true;
      recomputeNCC();
      updateUI();
    }
  });

  const endDrag = (ev) => {
    state.dragMode = null;
    state.dragLastPt = null;
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Wire buttons
  for (let i = 1; i <= 5; i++) {
    const b = $('trial' + i);
    if (b) b.addEventListener('click', () => { audio.unlock(); applyTrial(i); audio.chime(520 + i * 40); });
  }
  for (const k of ['glyc', 'oil', 'water']) {
    const b = $('fl_' + k);
    if (b) {
      b.addEventListener('click', () => {
        audio.unlock();
        sim.fluidKind = k;
        updateUI();
        state.dirtyRaster = true;
      });
    }
  }
  $('toolCrank')?.addEventListener('click', () => { audio.unlock(); state.tool = 'crank'; updateUI(); });
  $('toolPaint')?.addEventListener('click', () => { audio.unlock(); state.tool = 'paint'; updateUI(); });
  for (let p = 0; p < 3; p++) {
    $('pig' + p)?.addEventListener('click', () => { audio.unlock(); state.pigment = p; updateUI(); });
  }
  $('btnFwd1')?.addEventListener('click', () => { audio.unlock(); queueCycle(1); updateUI(); });
  $('btnRev1')?.addEventListener('click', () => { audio.unlock(); queueCycle(-1); updateUI(); });
  btnAuto?.addEventListener('click', () => {
    if (state.queue.length > 0) {
      state.queue.length = 0;
      state.autoRunning = false;
      updateUI();
    } else {
      startAutoProtocol();
    }
  });
  btnStampMoon?.addEventListener('click', () => {
    audio.unlock();
    sim.stampMoon();
    state.dirtyRaster = true;
    recomputeNCC();
    audio.chime(780);
    updateUI();
  });
  $('btnReset')?.addEventListener('click', () => { audio.unlock(); applyTrial(state.trialIdx); audio.chime(440); });
  $('btnSound')?.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    audio.enabled = state.soundOn;
    audio.unlock();
    updateUI();
  });
  slDiff?.addEventListener('input', () => {
    sim.diffusivity = getDiffFromSlider(slDiff.value);
    updateUI();
  });

  // Main animation loop
  let tickCount = 0;
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.005, (ts - lastTs) / 1000));
    lastTs = ts;
    resizeCanvas();

    let stepped = false;
    if (state.queue.length > 0) {
      const cmd = state.queue.shift();
      if (cmd.type === 'step') {
        sim.stepCrank(cmd.d1, cmd.d2, cmd.dt);
        audio.tick(cmd.d1, cmd.d2, sim.fluidKind);
        stepped = true;
      } else if (cmd.type === 'stampMoon') {
        sim.stampMoon();
        audio.chime(780);
        stepped = true;
      } else if (cmd.type === 'pause' && cmd.frames > 1) {
        state.queue.unshift({ type: 'pause', frames: cmd.frames - 1 });
      }
      if (state.queue.length === 0) state.autoRunning = false;
    } else if (!state.dragMode && sim.fluidKind !== 'glyc') {
      // Passive inertial drift when coasting in Oil / Water
      const moved = sim.coastStep(dt * 0.8);
      if (moved) stepped = true;
    }

    if (stepped) {
      state.dirtyRaster = true;
      tickCount++;
      if (tickCount % 3 === 0 || state.queue.length === 0) {
        recomputeNCC();
        updateUI();
      }
    }

    render();
    requestAnimationFrame(frame);
  }

  // Diagnostic & test harness handle
  window.__DAY73 = {
    getState: () => ({
      trialIdx: state.trialIdx,
      fluidKind: sim.fluidKind,
      diffusivity: sim.diffusivity,
      concentric: sim.concentric,
      theta1: sim.theta1,
      theta2: sim.theta2,
      moonStamped: sim.moonStamped,
      ncc: state.ncc,
      nccSun: state.nccSun,
      nccMoon: state.nccMoon,
      queueLen: state.queue.length,
    }),
    samplePixelStats: () => {
      render();
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let lumaSum = 0;
      const step = Math.max(4, ((d.length / 4000) | 0) * 4);
      for (let i = 0; i < d.length; i += step) {
        lumaSum += d[i] + d[i + 1] + d[i + 2];
      }
      return { width: canvas.width, height: canvas.height, lumaSum };
    },
    fastStepCycle: (dir = 1) => {
      for (let c = 0; c < 14; c++) {
        if (dir > 0) sim.stepCrank(THETA1_CYC / 14, 0, 0.02);
        else sim.stepCrank(0, -THETA2_CYC / 14, 0.02);
      }
      for (let c = 0; c < 14; c++) {
        if (dir > 0) sim.stepCrank(0, THETA2_CYC / 14, 0.02);
        else sim.stepCrank(-THETA1_CYC / 14, 0, 0.02);
      }
      state.dirtyRaster = true;
      recomputeNCC();
      updateUI();
      render();
    },
  };

  applyTrial(2);
  resizeCanvas();
  render();
  requestAnimationFrame(frame);
}
