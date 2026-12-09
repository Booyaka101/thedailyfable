// Interactive controller for Day 74: FIFTH CORNER (Shared by site/day74 and itch build)
import {
  NIL_TAU,
  createWalker,
  expectedCorners,
  expectedHolonomyDeg,
  getCameraBasis,
  homeDistance,
  moveWalker,
  s3AngularDiamDeg,
  turnWalker90Left,
  walkOneCornerRule,
} from './manifolds.js';
import { GeodesicWebGL2 } from './geodesic_gl.js';
import { GeodesicAudio } from './audio_live.js';

const MANIFOLD_NAMES = ['E^3 Flat {4,3,4}', 'S^3 Hypersphere {4,3,3}', 'H^3 Hyperbolic {4,3,5}', 'Nil Heisenberg'];

export function initFifthCornerApp({ isItch = false } = {}) {
  const cv = document.getElementById('glCanvas');
  const compassCv = document.getElementById('compassCanvas');
  const glHost = new GeodesicWebGL2(cv);
  const audio = new GeodesicAudio();

  let walker = createWalker(1); // Start on S3 or Trial 1
  let sceneMode = 0;            // 0 = Cloister, 2 = Nil Mirage Shaft
  let lampOffset = 0.0;         // Nil mirage offset d in [0..0.65]
  let anim = null;              // active step animation
  let needsRender = true;
  let fovDeg = 86.0;
  let dirtySize = true;

  // UI refs
  const rdManifold = document.getElementById('rdManifold');
  const rdTurns = document.getElementById('rdTurns');
  const rdHome = document.getElementById('rdHome');
  const rdHolonomy = document.getElementById('rdHolonomy');
  const rdTrialGoal = document.getElementById('trialGoal');
  const mirageCtrl = document.getElementById('miragePanel');
  const rngLamp = document.getElementById('rngLampOffset');
  const lblLamp = document.getElementById('lblLampOffset');
  const btnLookUp = document.getElementById('btnLookUp');

  function syncCanvasSize() {
    const rect = cv.getBoundingClientRect();
    const dpr = Math.min(2.0, window.devicePixelRatio || 1);
    const scale = isItch ? Math.min(1.5, dpr) : Math.min(1.5, dpr);
    const w = Math.max(320, Math.round(rect.width * scale));
    const h = Math.max(240, Math.round(rect.height * scale));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    dirtySize = false;
  }

  function updateReadouts() {
    const hd = homeDistance(walker);
    if (rdManifold) rdManifold.textContent = MANIFOLD_NAMES[walker.manifold];
    if (rdTurns) rdTurns.textContent = `${walker.turns} / ${expectedCorners(walker.manifold)}`;
    if (rdHome) {
      if (walker.manifold === 3) {
        rdHome.textContent = `xy=${hd.xyDist.toFixed(3)}, z=${walker.pos[2].toFixed(3)}`;
      } else {
        rdHome.textContent = hd.dist.toFixed(4) + (hd.xyDist < 1e-3 ? ' (HOME)' : '');
      }
    }
    if (rdHolonomy) {
      const hol = expectedHolonomyDeg(walker.manifold, walker.turns);
      rdHolonomy.textContent = walker.manifold === 3
        ? `floor ${walker.pos[2] >= 0 ? '+' : ''}${walker.pos[2].toFixed(2)} | slope 0.00`
        : `${hol >= 0 ? '+' : ''}${hol.toFixed(0)} deg`;
    }
    if (rdTrialGoal) {
      if (sceneMode === 2) {
        rdTrialGoal.textContent = lampOffset < 0.02
          ? 'd = 0.00: Helical rays refocus into concentric Einstein rings.'
          : `d = ${lampOffset.toFixed(2)}: Broken symmetry splits rings into 5 to 7 discrete mirages.`;
      } else if (walker.manifold === 0) {
        rdTrialGoal.textContent = 'Flat E^3: 4 turns around the pillar return home at 0 deg holonomy.';
      } else if (walker.manifold === 1) {
        rdTrialGoal.textContent = 'Spherical S^3: Only 3 rooms meet here. Turn 3 returns home (+90 deg rotated).';
      } else if (walker.manifold === 2) {
        rdTrialGoal.textContent = 'Hyperbolic H^3: 4 turns leave you lost one doorway away. Walk the 5th corner.';
      } else {
        rdTrialGoal.textContent = 'Nil space: Walk 4 level 90-deg turns (slope 0) and climb onto Floor +1.';
      }
    }
    drawCompass();
  }

  function drawCompass() {
    if (!compassCv) return;
    const dpr = window.devicePixelRatio || 1;
    const sz = Math.round(compassCv.clientWidth * dpr) || 96;
    if (compassCv.width !== sz || compassCv.height !== sz) {
      compassCv.width = sz;
      compassCv.height = sz;
    }
    const ctx = compassCv.getContext('2d');
    const r = sz * 0.5;
    ctx.clearRect(0, 0, sz, sz);
    ctx.fillStyle = '#0d121b';
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 195, 90, 0.45)';
    ctx.lineWidth = Math.max(1.5, dpr);
    ctx.stroke();

    // Draw topological holonomy polygon
    let pts = [];
    if (walker.manifold === 1) {
      const tri = [[-0.55, -0.45], [0.55, -0.45], [0.0, 0.58], [-0.55, -0.45]];
      pts = tri.slice(0, Math.min(4, walker.turns + 1));
    } else if (walker.manifold === 2) {
      const pent = Array.from({ length: 6 }, (_, k) => {
        const a = ((-126 + 72 * k) * Math.PI) / 180;
        return [0.62 * Math.cos(a), 0.62 * Math.sin(a)];
      });
      pts = pent.slice(0, Math.min(6, walker.turns + 1));
    } else {
      pts = walker.trail2D.map(([x, y]) => [(x - 0.5) * 0.85, (y - 0.5) * 0.85]);
    }
    if (pts.length >= 2) {
      ctx.strokeStyle = '#3cd4c0';
      ctx.lineWidth = Math.max(2, dpr * 1.6);
      ctx.beginPath();
      ctx.moveTo(r + pts[0][0] * r * 0.72, r - pts[0][1] * r * 0.72);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(r + pts[i][0] * r * 0.72, r - pts[i][1] * r * 0.72);
      }
      ctx.stroke();
    }
    const last = pts[pts.length - 1] || [0, 0];
    ctx.fillStyle = '#f5c451';
    ctx.beginPath();
    ctx.arc(r + last[0] * r * 0.72, r - last[1] * r * 0.72, 3.6 * dpr, 0, Math.PI * 2);
    ctx.fill();
  }

  function selectTrial(trialNum) {
    sceneMode = 0;
    lampOffset = 0.0;
    if (trialNum === 1) walker = createWalker(0);      // E3
    else if (trialNum === 2) walker = createWalker(1); // S3
    else if (trialNum === 3) walker = createWalker(2); // H3
    else if (trialNum === 4) walker = createWalker(3); // Nil
    else if (trialNum === 5) {
      walker = createWalker(3);
      sceneMode = 2;
    }
    if (mirageCtrl) mirageCtrl.hidden = (walker.manifold !== 3);
    if (rngLamp) {
      rngLamp.value = String(lampOffset);
      rngLamp.style.setProperty('--control-value', rngLamp.value);
    }
    if (lblLamp) lblLamp.textContent = lampOffset.toFixed(2);
    for (let i = 1; i <= 5; i++) {
      const b = document.getElementById(`trial${i}`);
      if (b) b.classList.toggle('active', i === trialNum);
    }
    fovDeg = sceneMode === 2 ? 118.0 : (walker.manifold === 2 ? 90.0 : 86.0);
    anim = null;
    needsRender = true;
    updateReadouts();
  }

  function stepCornerAnimated(instant = false) {
    if (sceneMode === 2) {
      sceneMode = 0;
      fovDeg = 86.0;
    }
    if (instant) {
      walkOneCornerRule(walker);
      updateReadouts();
      needsRender = true;
      return;
    }
    audio.playStepChime(walker.manifold, walker.turns);
    walkOneCornerRule(walker);
    if (walker.manifold === 3 && walker.turns === 4) {
      // Slightly pitch downward on Turn 4 so Floor 0 glows cleanly through Floor +1 oculus
      walker.pitch = -0.34;
    }
    updateReadouts();
    needsRender = true;
  }

  // Bind trial buttons
  for (let i = 1; i <= 5; i++) {
    const b = document.getElementById(`trial${i}`);
    if (b) b.addEventListener('click', () => {
      audio.ensure();
      selectTrial(i);
    });
  }

  const btnStep = document.getElementById('btnStepCorner');
  if (btnStep) btnStep.addEventListener('click', () => stepCornerAnimated(false));

  const btnReset = document.getElementById('btnReset');
  if (btnReset) btnReset.addEventListener('click', () => {
    const active = [1, 2, 3, 4, 5].find(i => document.getElementById(`trial${i}`)?.classList.contains('active')) || 2;
    selectTrial(active);
  });

  if (btnLookUp) btnLookUp.addEventListener('click', () => {
    walker = createWalker(3);
    sceneMode = sceneMode === 2 ? 0 : 2;
    fovDeg = sceneMode === 2 ? 118.0 : 86.0;
    needsRender = true;
    updateReadouts();
  });

  const btnMute = document.getElementById('btnMute');
  if (btnMute) btnMute.addEventListener('click', () => {
    audio.muted = !audio.muted;
    btnMute.textContent = audio.muted ? 'Sound: Off' : 'Sound: On';
    btnMute.setAttribute('aria-pressed', String(!audio.muted));
  });

  if (rngLamp) {
    const syncSlider = () => {
      rngLamp.style.setProperty('--attr-min', rngLamp.min || '0');
      rngLamp.style.setProperty('--attr-max', rngLamp.max || '0.65');
      rngLamp.style.setProperty('--control-value', rngLamp.value);
      lampOffset = parseFloat(rngLamp.value) || 0.0;
      if (lblLamp) lblLamp.textContent = lampOffset.toFixed(2);
      if (walker.manifold === 3) sceneMode = 2;
      fovDeg = 118.0;
      needsRender = true;
      updateReadouts();
    };
    rngLamp.addEventListener('input', syncSlider);
  }

  // Drag-to-look on canvas (respecting touch-action: pan-y until drag starts)
  let dragging = false;
  let lastX = 0, lastY = 0;
  cv.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    cv.style.touchAction = 'none';
    try { cv.setPointerCapture(e.pointerId); } catch {}
    audio.ensure();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    walker.yaw -= dx * 0.0045;
    walker.pitch = Math.max(-1.25, Math.min(1.25, walker.pitch - dy * 0.0045));
    needsRender = true;
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    cv.style.touchAction = 'pan-y';
    try { cv.releasePointerCapture(e.pointerId); } catch {}
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  // Keyboard navigation
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'w' || e.key === 'ArrowUp') { moveWalker(walker, 0.14); needsRender = true; updateReadouts(); }
    else if (e.key === 's' || e.key === 'ArrowDown') { moveWalker(walker, -0.14); needsRender = true; updateReadouts(); }
    else if (e.key === 'a') { moveWalker(walker, 0.0, -0.12); needsRender = true; updateReadouts(); }
    else if (e.key === 'd') { moveWalker(walker, 0.0, 0.12); needsRender = true; updateReadouts(); }
    else if (e.key === ' ') { e.preventDefault(); stepCornerAnimated(false); }
  });

  // On-screen compact step buttons for touch
  const bindMove = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', () => { fn(); needsRender = true; updateReadouts(); });
  };
  bindMove('btnFwd', () => moveWalker(walker, 0.25));
  bindMove('btnBack', () => moveWalker(walker, -0.25));
  bindMove('btnTurnL', () => turnWalker90Left(walker));

  function renderFrame() {
    if (dirtySize) syncCanvasSize();
    if (needsRender) {
      needsRender = false;
      if (sceneMode === 2) {
        glHost.render({
          manifold: 3,
          sceneMode: 2,
          fovDeg: 118.0,
          ssaa: 1,
          pos: [0, 0, 0, NIL_TAU],
          fwd: [0, 0, 1, 0],
          right: [1, 0, 0, 0],
          up: [0, 1, 0, 0],
          param: [lampOffset, 27.5, 4.2, NIL_TAU],
        });
      } else {
        const cam = getCameraBasis(walker);
        glHost.render({
          manifold: walker.manifold,
          sceneMode: 0,
          fovDeg,
          ssaa: 1,
          pos: cam.pos,
          fwd: cam.fwd,
          right: cam.right,
          up: cam.up,
          param: [walker.manifold === 1 ? 9.5 : 8.2, 1.0, 0.0, 1.0],
        });
      }
    }
    requestAnimationFrame(renderFrame);
  }

  window.addEventListener('resize', () => { dirtySize = true; needsRender = true; });
  window.addEventListener('orientationchange', () => { dirtySize = true; needsRender = true; });

  // Deterministic probe API for automated Playwright gates
  window.__DAY74 = {
    selectTrial: (n) => selectTrial(n),
    stepCorner: () => stepCornerAnimated(true),
    setLampOffset: (d) => {
      walker = createWalker(3);
      sceneMode = 2;
      lampOffset = d;
      if (rngLamp) rngLamp.value = String(d);
      if (lblLamp) lblLamp.textContent = d.toFixed(2);
      needsRender = true;
      updateReadouts();
      renderFrameSync();
    },
    getState: () => {
      const hd = homeDistance(walker);
      return {
        manifold: walker.manifold,
        manifoldName: MANIFOLD_NAMES[walker.manifold],
        sceneMode,
        turns: walker.turns,
        pos: [...walker.pos],
        homeDist: hd.dist,
        xyDist: hd.xyDist,
        zOffset: hd.zOffset,
        lampOffset,
      };
    },
    samplePixelStats: () => {
      renderFrameSync();
      const ctx2 = document.createElement('canvas');
      ctx2.width = 64; ctx2.height = 36;
      const g2 = ctx2.getContext('2d');
      g2.drawImage(cv, 0, 0, 64, 36);
      const data = g2.getImageData(0, 0, 64, 36).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        sum += data[i] + data[i + 1] + data[i + 2];
      }
      return { width: cv.width, height: cv.height, lumaSum: sum };
    },
  };

  function renderFrameSync() {
    dirtySize = true;
    needsRender = true;
    syncCanvasSize();
    if (sceneMode === 2) {
      glHost.render({
        manifold: 3, sceneMode: 2, fovDeg: 118.0, ssaa: 1,
        pos: [0, 0, 0, NIL_TAU], fwd: [0, 0, 1, 0], right: [1, 0, 0, 0], up: [0, 1, 0, 0],
        param: [lampOffset, 27.5, 4.2, NIL_TAU],
      });
    } else {
      const cam = getCameraBasis(walker);
      glHost.render({
        manifold: walker.manifold, sceneMode: 0, fovDeg, ssaa: 1,
        pos: cam.pos, fwd: cam.fwd, right: cam.right, up: cam.up,
        param: [walker.manifold === 1 ? 9.5 : 8.2, 1.0, 0.0, 1.0],
      });
    }
    needsRender = false;
  }

  selectTrial(2); // Start directly on S^3 {4,3,3}
  requestAnimationFrame(renderFrame);
}
