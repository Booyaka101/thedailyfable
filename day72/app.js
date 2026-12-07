/**
 * HANGING STONE — Shared Interactive Dry-Stone Studio Controller
 * Drives both site/index.html and itch/index.html with zero logic duplication.
 */
import {
  buildCircularArch,
  buildCatenaryArch,
  buildGothicArch,
  solveThrustLineJS,
  MasonryWorld,
  TRIALS,
} from './masonry_sim.js';

// Safe third-party iframe storage helpers
function safeRead(key, fallback) {
  try {
    const v = window.localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function safeWrite(key, val) {
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Blocked in third-party iframe; degrade silently
  }
}

class StoneAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastClickTime = 0;
  }
  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
  clack(strength = 0.5, panX = 0) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastClickTime < 0.016) return;
    this.lastClickTime = now;

    const vol = Math.max(0.03, Math.min(0.32, strength * 0.28));
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = Math.max(-0.8, Math.min(0.8, panX / 3.5));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    const baseF = 340 + ((Math.abs(panX * 97) % 1) * 280);
    osc1.frequency.setValueAtTime(baseF, now);
    osc1.frequency.exponentialRampToValueAtTime(baseF * 0.72, now + 0.06);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseF * 2.75, now);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.45, now);
    g2.gain.exponentialRampToValueAtTime(0.01, now + 0.03);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    if (panner) {
      gain.connect(panner);
      panner.connect(this.ctx.destination);
    } else {
      gain.connect(this.ctx.destination);
    }
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.08);
    osc2.stop(now + 0.08);
  }
}

export function initStudio() {
  const cv = document.getElementById('dryStoneCanvas');
  const ctx = cv.getContext('2d');
  const audio = new StoneAudio();

  const isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const verbEl = document.getElementById('actionVerb');
  if (verbEl) verbEl.textContent = isCoarse ? 'Tap' : 'Click';

  const state = {
    mode: 'lab',          // 'lab' | 'trials'
    preset: 'circular',   // 'circular' | 'catenary' | 'gothic' | 'chain'
    tOverR: 0.140,
    loadRatio: 0.0,       // 0.0 .. 1.60
    loadBlockNorm: 0.30,  // 0.15 .. 0.85 along span (default ~0.30 -> idx 6/7 quarter-span)
    tiltDeg: 0.0,         // 0 .. 25
    showThrust: true,
    trialIdx: 0,
    trialsSolved: safeRead('day72_trials_solved', []),
    trialHoldSec: 0,
    trialPassedNow: false,
    invertAnim: 0,        // 0..1 when flipping hanging chain into arch
    inverting: false,
    chainSway: 0,
    draggingWeight: false,
    arch: null,
    sim: null,
    thrust: null,
    worldToScreen: null,
    screenToWorld: null,
    lastFrameTime: performance.now(),
  };

  // DOM handles
  const el = {
    modeLab: document.getElementById('modeLab'),
    modeTrials: document.getElementById('modeTrials'),
    labCtrls: document.getElementById('labCtrls'),
    trialCtrls: document.getElementById('trialCtrls'),
    trialGoal: document.getElementById('trialGoal'),
    trialTimer: document.getElementById('trialTimer'),
    presetBtns: {
      circular: document.getElementById('preCircular'),
      catenary: document.getElementById('preCatenary'),
      gothic: document.getElementById('preGothic'),
      chain: document.getElementById('preChain'),
    },
    trialBtns: TRIALS.map((_, i) => document.getElementById(`trial${i}`)),
    slThick: document.getElementById('slThick'),
    valThick: document.getElementById('valThick'),
    slLoad: document.getElementById('slLoad'),
    valLoad: document.getElementById('valLoad'),
    slTilt: document.getElementById('slTilt'),
    valTilt: document.getElementById('valTilt'),
    btnStrike: document.getElementById('btnStrike'),
    btnReset: document.getElementById('btnReset'),
    btnInvert: document.getElementById('btnInvert'),
    btnThrust: document.getElementById('btnThrust'),
    btnSound: document.getElementById('btnSound'),
    rdState: document.getElementById('rdState'),
    rdMargin: document.getElementById('rdMargin'),
    rdDisp: document.getElementById('rdDisp'),
  };

  function getLoadIndex(nBlocks) {
    const idx = Math.round(state.loadBlockNorm * (nBlocks - 1));
    return Math.max(2, Math.min(nBlocks - 3, idx));
  }

  function rebuildArch(keepCentering = true) {
    state.trialHoldSec = 0;
    state.trialPassedNow = false;
    const t = state.tOverR;
    const lr = state.loadRatio;

    if (state.preset === 'circular') {
      const idx = lr > 0.05 ? getLoadIndex(21) : null;
      state.arch = buildCircularArch({ R: 3.0, tOverR: t, nBlocks: 21, loadBlockIdx: idx, loadMassRatio: lr });
    } else if (state.preset === 'catenary' || state.preset === 'chain') {
      const idx = lr > 0.05 ? Math.max(2, Math.min(18, Math.round(state.loadBlockNorm * 20))) : null;
      state.arch = buildCatenaryArch({ span: 6.0, rise: 3.0, tOverR: t, nBlocks: 21, loadBlockIdx: idx, loadMassRatio: lr });
    } else if (state.preset === 'gothic') {
      state.arch = buildGothicArch({ span: 6.0, rise: 4.0, tOverR: t, nBlocks: 20 });
    }

    state.sim = new MasonryWorld(state.arch, { mu: 0.85, tiltDeg: state.tiltDeg, includeLoad: lr > 0.05 });
    if (!keepCentering) state.sim.strikeCentering();
    state.thrust = solveThrustLineJS(state.arch, state.tiltDeg, 0.85, lr > 0.05);
    syncControlsUI();
  }

  function syncControlsUI() {
    el.modeLab.classList.toggle('active', state.mode === 'lab');
    el.modeTrials.classList.toggle('active', state.mode === 'trials');
    if (el.labCtrls) el.labCtrls.style.display = state.mode === 'lab' ? '' : 'none';
    if (el.trialCtrls) el.trialCtrls.style.display = state.mode === 'trials' ? '' : 'none';

    for (const [k, b] of Object.entries(el.presetBtns)) {
      if (b) b.classList.toggle('active', state.preset === k);
    }

    const trial = state.mode === 'trials' ? TRIALS[state.trialIdx] : null;
    if (el.slThick) {
      el.slThick.value = state.tOverR.toFixed(3);
      el.slThick.disabled = false;
    }
    if (el.valThick) el.valThick.textContent = `${state.tOverR.toFixed(3)} t/R`;
    if (el.slLoad) {
      el.slLoad.value = state.loadRatio.toFixed(2);
      el.slLoad.disabled = !!(trial && trial.lockLoad);
    }
    if (el.valLoad) el.valLoad.textContent = `${state.loadRatio.toFixed(2)}x`;
    if (el.slTilt) {
      el.slTilt.value = state.tiltDeg.toFixed(1);
      el.slTilt.disabled = !!(trial && trial.lockTilt);
    }
    if (el.valTilt) el.valTilt.textContent = `${state.tiltDeg.toFixed(1)} deg`;

    if (el.btnInvert) {
      el.btnInvert.style.display = (state.preset === 'chain') ? '' : 'none';
    }
    if (el.btnStrike) {
      el.btnStrike.style.display = (state.preset === 'chain' && !state.inverting && state.invertAnim < 1) ? 'none' : '';
      el.btnStrike.textContent = state.sim && !state.sim.centeringActive ? 'Centering Dropped' : 'Strike Centering';
      el.btnStrike.disabled = !!(state.sim && (!state.sim.centeringActive || state.sim.centeringDropping));
    }
    if (el.btnThrust) el.btnThrust.classList.toggle('active', state.showThrust);
    if (el.btnSound) el.btnSound.textContent = audio.enabled ? 'Sound: On' : 'Sound: Off';

    // Update trial buttons & goal banner
    el.trialBtns.forEach((b, i) => {
      if (!b) return;
      b.classList.toggle('active', state.mode === 'trials' && state.trialIdx === i);
      b.classList.toggle('solved', state.trialsSolved.includes(TRIALS[i].id));
    });
    if (trial && el.trialGoal) {
      el.trialGoal.textContent = trial.goal;
    }
  }

  function loadTrial(idx) {
    state.mode = 'trials';
    state.trialIdx = idx;
    const tr = TRIALS[idx];
    state.preset = tr.preset;
    state.tOverR = tr.defaults.tOverR;
    state.loadRatio = tr.defaults.loadRatio;
    state.loadBlockNorm = 0.30;
    state.tiltDeg = tr.defaults.tiltDeg;
    state.invertAnim = 1;
    state.inverting = false;
    rebuildArch(true);
  }

  function startInvertChain() {
    if (state.preset !== 'chain') return;
    state.inverting = true;
    state.invertAnim = 0;
    syncControlsUI();
  }

  // Bind UI events
  if (el.modeLab) el.modeLab.addEventListener('click', () => {
    audio.unlock();
    state.mode = 'lab';
    if (state.preset === 'chain') state.invertAnim = 0;
    rebuildArch(true);
  });
  if (el.modeTrials) el.modeTrials.addEventListener('click', () => {
    audio.unlock();
    loadTrial(state.trialIdx);
  });

  for (const [k, btn] of Object.entries(el.presetBtns)) {
    if (!btn) continue;
    btn.addEventListener('click', () => {
      audio.unlock();
      if (state.mode === 'trials' && TRIALS[state.trialIdx].lockPreset) return;
      state.preset = k;
      if (k === 'catenary') state.tOverR = 0.060;
      else if (k === 'circular') state.tOverR = 0.140;
      else if (k === 'gothic') state.tOverR = 0.110;
      else if (k === 'chain') {
        state.tOverR = 0.075;
        state.invertAnim = 0;
        state.inverting = false;
        if (state.loadRatio < 0.01) state.loadRatio = 0.80;
      }
      rebuildArch(true);
    });
  }

  el.trialBtns.forEach((btn, i) => {
    if (btn) btn.addEventListener('click', () => { audio.unlock(); loadTrial(i); });
  });

  if (el.slThick) el.slThick.addEventListener('input', (e) => {
    state.tOverR = parseFloat(e.target.value);
    rebuildArch(true);
  });
  if (el.slLoad) el.slLoad.addEventListener('input', (e) => {
    state.loadRatio = parseFloat(e.target.value);
    rebuildArch(true);
  });
  if (el.slTilt) el.slTilt.addEventListener('input', (e) => {
    state.tiltDeg = parseFloat(e.target.value);
    if (state.sim) state.sim.tiltDeg = state.tiltDeg;
    state.thrust = solveThrustLineJS(state.arch, state.tiltDeg, 0.85, state.loadRatio > 0.05);
    syncControlsUI();
  });

  if (el.btnStrike) el.btnStrike.addEventListener('click', () => {
    audio.unlock();
    if (state.sim) state.sim.strikeCentering();
    syncControlsUI();
  });
  if (el.btnReset) el.btnReset.addEventListener('click', () => {
    audio.unlock();
    if (state.preset === 'chain') {
      state.invertAnim = 0;
      state.inverting = false;
    }
    rebuildArch(true);
  });
  if (el.btnInvert) el.btnInvert.addEventListener('click', () => {
    audio.unlock();
    startInvertChain();
  });
  if (el.btnThrust) el.btnThrust.addEventListener('click', () => {
    state.showThrust = !state.showThrust;
    syncControlsUI();
  });
  if (el.btnSound) el.btnSound.addEventListener('click', () => {
    audio.enabled = !audio.enabled;
    if (audio.enabled) audio.unlock();
    syncControlsUI();
  });

  // Canvas pointer handling: drag weight in Hang Chain mode, or tap stone to knock out when standing!
  function pointInPoly(px, pz, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1];
      const xj = poly[j][0], zj = poly[j][1];
      const intersect = ((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function canvasClientToWorld(clientX, clientY) {
    if (!state.screenToWorld) return [0, 0];
    const r = cv.getBoundingClientRect();
    const sx = clientX - r.left;
    const sy = clientY - r.top;
    return state.screenToWorld(sx, sy);
  }

  cv.addEventListener('pointerdown', (e) => {
    audio.unlock();
    const [wx, wz] = canvasClientToWorld(e.clientX, e.clientY);
    if (state.preset === 'chain' && state.invertAnim === 0 && !state.inverting) {
      state.draggingWeight = true;
      cv.style.touchAction = 'none';
      if (cv.setPointerCapture) try { cv.setPointerCapture(e.pointerId); } catch {}
      state.loadBlockNorm = Math.max(0.15, Math.min(0.85, (wx + 3.0) / 6.0));
      state.loadRatio = Math.max(0.2, Math.min(1.6, (3.2 - wz) / 2.2));
      rebuildArch(true);
      return;
    }
    // Tap stone while standing (after centering dropped) to knock out!
    if (state.sim && !state.sim.centeringActive) {
      for (const b of state.sim.bodies) {
        if (b.kind === 'stone' && !b.removed && pointInPoly(wx, wz, b.worldVerts)) {
          state.sim.removeStone(b.id);
          audio.clack(0.85, b.x);
          break;
        }
      }
    }
  });

  cv.addEventListener('pointermove', (e) => {
    if (!state.draggingWeight) return;
    const [wx, wz] = canvasClientToWorld(e.clientX, e.clientY);
    state.loadBlockNorm = Math.max(0.15, Math.min(0.85, (wx + 3.0) / 6.0));
    state.loadRatio = Math.max(0.0, Math.min(1.6, (3.2 - wz) / 2.2));
    state.chainSway = 0.08;
    rebuildArch(true);
  });

  function endDrag() {
    if (state.draggingWeight) {
      state.draggingWeight = false;
      cv.style.touchAction = 'pan-y';
    }
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  function resizeCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = cv.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
  }
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', resizeCanvas);

  function renderFrame() {
    resizeCanvas();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.width / dpr;
    const H = cv.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, W, H);

    // Coordinate mapping: show x in [-4.5, +4.5], z in [-1.15, +4.45]
    const spanW = 9.0;
    const spanH = 5.6;
    const scale = Math.min(W / spanW, H / spanH);
    const cx = W * 0.5;
    const cy = H * 0.72; // ground z=0 sits at 72% down!

    const tiltRad = (state.tiltDeg * Math.PI) / 180;
    const ct = Math.cos(tiltRad), st = Math.sin(tiltRad);
    // Rotate visual workshop by +tiltRad around (0, 0) so downward screen gravity matches rotated physics gravity!
    function w2s(wx, wz) {
      const rx = wx * ct + wz * st;
      const rz = -wx * st + wz * ct;
      return [cx + rx * scale, cy - rz * scale];
    }
    function s2w(sx, sy) {
      const rx = (sx - cx) / scale;
      const rz = (cy - sy) / scale;
      return [rx * ct - rz * st, rx * st + rz * ct];
    }
    state.worldToScreen = w2s;
    state.screenToWorld = s2w;

    // Subtle 1m architectural grid
    ctx.strokeStyle = 'rgba(120, 145, 180, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = -4; gx <= 4; gx++) {
      const [x0, y0] = w2s(gx, -1.0);
      const [x1, y1] = w2s(gx, 4.3);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    for (let gz = 0; gz <= 4; gz++) {
      const [x0, y0] = w2s(-4.2, gz);
      const [x1, y1] = w2s(4.2, gz);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // Workshop floor line at z = -0.75
    const [fx0, fy0] = w2s(-5.0, -0.75);
    const [fx1, fy1] = w2s(5.0, -0.75);
    ctx.strokeStyle = '#2b364a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx0, fy0); ctx.lineTo(fx1, fy1); ctx.stroke();

    const isChainOnly = (state.preset === 'chain' && state.invertAnim < 1);
    if (isChainOnly && state.arch && state.arch.chainNodes) {
      // Draw hanging brass chain flipping up smoothly by invertAnim * pi!
      const nodes = state.arch.chainNodes;
      const rot = state.invertAnim * Math.PI;
      const cr = Math.cos(rot);
      const zPiv = 1.60;

      // Top mounting rail when hanging
      if (state.invertAnim < 0.8) {
        ctx.strokeStyle = '#334056';
        ctx.lineWidth = 3;
        const [pL0, pL1] = w2s(-3.2, 3.20);
        const [pR0, pR1] = w2s(3.2, 3.20);
        ctx.beginPath(); ctx.moveTo(pL0, pL1); ctx.lineTo(pR0, pR1); ctx.stroke();
      }

      ctx.strokeStyle = '#e5a93c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < nodes.length; i++) {
        const zHang = 3.20 - nodes[i][1];
        const nz = zPiv + (zHang - zPiv) * cr;
        const [sx, sy] = w2s(nodes[i][0], nz);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      for (let i = 0; i < nodes.length; i++) {
        const zHang = 3.20 - nodes[i][1];
        const nz = zPiv + (zHang - zPiv) * cr;
        const [sx, sy] = w2s(nodes[i][0], nz);
        ctx.fillStyle = '#f6c862';
        ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); ctx.fill();
      }

      // Draw draggable bronze weight medallion attached to load node
      if (state.loadRatio > 0.05 && state.arch.saddleLoad) {
        const li = state.arch.saddleLoad.blockIdx + 1;
        const zHang = 3.20 - nodes[li][1];
        const nz = zPiv + (zHang - zPiv) * cr;
        const [wx, wy] = w2s(nodes[li][0], nz);
        const rPx = 10 + state.loadRatio * 10;
        ctx.fillStyle = '#a86f36';
        ctx.strokeStyle = '#ffd076';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(wx, wy + rPx + 6, rPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx, wy + 6); ctx.stroke();
        ctx.fillStyle = '#fff3d6';
        ctx.font = '600 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${state.loadRatio.toFixed(1)}x`, wx, wy + rPx + 10);
      }

      ctx.fillStyle = '#a4b2c8';
      ctx.font = '12px Consolas, monospace';
      ctx.textAlign = 'center';
      const [hx, hy] = w2s(0, 3.75);
      ctx.fillText(isCoarse ? 'Drag weight along chain, then tap Invert to Stone' : 'Drag weight along chain, then click Invert to Stone', hx, hy);
    } else if (state.sim) {
      // Draw static granite plinths
      for (const sb of state.sim.staticBodies) {
        if (sb.kind !== 'plinth') continue;
        ctx.fillStyle = '#333b49';
        ctx.strokeStyle = '#536078';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        sb.worldVerts.forEach((v, idx) => {
          const [sx, sy] = w2s(v[0], v[1]);
          if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      // Draw timber centering scaffold if active
      if (state.sim.centeringActive && state.sim.centeringDrop < 1.3) {
        ctx.fillStyle = 'rgba(130, 82, 42, 0.85)';
        ctx.strokeStyle = 'rgba(184, 122, 68, 0.9)';
        ctx.lineWidth = 1;
        for (const p of state.sim.centeringPads) {
          ctx.beginPath();
          p.worldVerts.forEach((v, idx) => {
            const [sx, sy] = w2s(v[0], v[1]);
            if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          });
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }

      // Draw dry-stone voussoirs + optional bronze load
      for (const b of state.sim.bodies) {
        if (b.removed) continue;
        const isLoad = b.kind === 'load';
        const shade = isLoad ? '#7a542d' : (b.id % 2 === 0 ? '#dcd4c4' : '#cfc6b5');
        ctx.fillStyle = shade;
        ctx.strokeStyle = isLoad ? '#f0b865' : '#585247';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        b.worldVerts.forEach((v, idx) => {
          const [sx, sy] = w2s(v[0], v[1]);
          if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      // Draw real-time LP thrust line (while centering hasn't collapsed arch)
      if (state.showThrust && state.thrust && state.thrust.points.length > 1 && !state.sim.metrics().collapsed && state.sim.removedIndices.size === 0) {
        ctx.strokeStyle = state.thrust.feasible ? '#ffc44d' : '#f25c54';
        ctx.lineWidth = 2.6;
        ctx.setLineDash(state.thrust.feasible ? [] : [6, 4]);
        ctx.beginPath();
        state.thrust.points.forEach((p, idx) => {
          const [sx, sy] = w2s(p[0], p[1]);
          if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    ctx.restore();
  }

  function updateReadouts() {
    if (!state.sim) return;
    const m = state.sim.metrics();
    const isChain = (state.preset === 'chain' && state.invertAnim < 1);

    if (el.rdDisp) {
      el.rdDisp.textContent = isChain ? 'Hanging' : `${(m.maxDisp * 1000).toFixed(1)} mm`;
    }
    if (el.rdMargin && state.thrust) {
      el.rdMargin.textContent = state.thrust.feasible
        ? `${(state.thrust.margin * 100).toFixed(1)}% core`
        : 'Escaped';
      el.rdMargin.style.color = state.thrust.feasible ? '#5dd39e' : '#f25c54';
    }
    if (el.rdState) {
      if (isChain) {
        el.rdState.textContent = 'Flexible Chain';
        el.rdState.style.color = '#ffc45c';
      } else if (state.sim.centeringActive) {
        el.rdState.textContent = state.sim.centeringDropping ? 'Dropping Wood...' : 'On Centering';
        el.rdState.style.color = '#5cd6f5';
      } else if (m.collapsed) {
        el.rdState.textContent = 'COLLAPSED';
        el.rdState.style.color = '#f25c54';
      } else {
        el.rdState.textContent = 'STANDING FREE';
        el.rdState.style.color = '#5dd39e';
      }
    }

    if (state.mode === 'trials' && el.trialTimer) {
      const tr = TRIALS[state.trialIdx];
      if (state.trialPassedNow) {
        el.trialTimer.textContent = 'TRIAL SOLVED';
        el.trialTimer.style.color = '#5dd39e';
      } else if (tr.checkWin(state.sim, state.arch)) {
        el.trialTimer.textContent = tr.id === 'keystone'
          ? 'COLLAPSE TRIGGERED'
          : `HOLDING: ${state.trialHoldSec.toFixed(1)} / 3.0 s`;
        el.trialTimer.style.color = '#ffc45c';
      } else {
        el.trialTimer.textContent = state.sim.centeringActive ? 'Strike centering to test' : 'Condition not met';
        el.trialTimer.style.color = '#8c98ad';
      }
    }
  }

  function stepOnce(dt = 1 / 60) {
    if (state.inverting) {
      state.invertAnim = Math.min(1, state.invertAnim + dt / 0.85);
      if (state.invertAnim >= 1) {
        state.inverting = false;
        syncControlsUI();
      }
    }
    const isChainOnly = (state.preset === 'chain' && state.invertAnim < 1);
    if (!isChainOnly && state.sim) {
      state.sim.step(dt, 4, 55);
      if (state.sim.impactEvents.length) {
        for (const ev of state.sim.impactEvents) audio.clack(ev.strength, ev.x);
        state.sim.impactEvents.length = 0;
      }
      if (state.mode === 'trials' && !state.trialPassedNow) {
        const tr = TRIALS[state.trialIdx];
        if (tr.checkWin(state.sim, state.arch)) {
          if (tr.id === 'keystone') {
            state.trialHoldSec = 3.0;
          } else {
            state.trialHoldSec += dt;
          }
          if (state.trialHoldSec >= 3.0) {
            state.trialPassedNow = true;
            if (!state.trialsSolved.includes(tr.id)) {
              state.trialsSolved.push(tr.id);
              safeWrite('day72_trials_solved', state.trialsSolved);
            }
            syncControlsUI();
          }
        } else {
          state.trialHoldSec = 0;
        }
      }
    }
    renderFrame();
    updateReadouts();
  }

  function loop(now) {
    const dt = Math.min(0.033, Math.max(0.005, (now - state.lastFrameTime) / 1000));
    state.lastFrameTime = now;
    stepOnce(1 / 60);
    requestAnimationFrame(loop);
  }

  // Deterministic diagnostic hook for Playwright / itch cross-origin testing
  window.__DAY72 = {
    getState: () => {
      const m = state.sim ? state.sim.metrics() : {};
      return {
        mode: state.mode,
        preset: state.preset,
        tOverR: state.tOverR,
        loadRatio: state.loadRatio,
        tiltDeg: state.tiltDeg,
        centeringActive: state.sim ? state.sim.centeringActive : true,
        maxDisp: m.maxDisp || 0,
        crownDrop: m.crownDrop || 0,
        collapsed: !!m.collapsed,
        lpFeasible: state.thrust ? state.thrust.feasible : false,
        lpMargin: state.thrust ? state.thrust.margin : 0,
        trialIdx: state.trialIdx,
        trialsSolved: state.trialsSolved,
        removedCount: state.sim ? state.sim.removedIndices.size : 0,
      };
    },
    stepTicks: (n) => {
      for (let i = 0; i < n; i++) stepOnce(1 / 60);
      return window.__DAY72.getState();
    },
    samplePixelStats: () => {
      const img = ctx.getImageData(0, 0, Math.min(200, cv.width), Math.min(200, cv.height)).data;
      let sum = 0;
      for (let i = 0; i < img.length; i += 4) sum += img[i] + img[i + 1] + img[i + 2];
      return { bytes: img.length, lumaSum: sum };
    },
  };

  rebuildArch(true);
  renderFrame();
  requestAnimationFrame(loop);
}
