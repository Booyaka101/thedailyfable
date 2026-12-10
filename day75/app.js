// Main UI & animation controller for Day 75: NO REST (site + itch compatible).
import { FieldTable } from './field_table.js';
import { LevitronSim } from './levitron_physics.js';
import { LevitronGL } from './levitron_gl.js';
import { LevitronAudio } from './audio_live.js';

function loadSafe(k, fallback) {
  try {
    const v = localStorage.getItem(k);
    return v !== null ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function saveSafe(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}

export async function initBench(opts = {}) {
  const assetPrefix = opts.assetPrefix || './';
  const [ftResp, pmResp, shResp] = await Promise.all([
    fetch(assetPrefix + 'field_table.json'),
    fetch(assetPrefix + 'phase_map.json'),
    fetch(assetPrefix + 'levitron_studio.glsl'),
  ]);
  const [fieldJson, phaseMap, shaderSrc] = await Promise.all([
    ftResp.json(),
    pmResp.json(),
    shResp.text(),
  ]);

  const ft = new FieldTable(fieldJson);
  const sim = new LevitronSim(ft);
  const canvas = document.getElementById('glCanvas');
  const glEng = new LevitronGL(canvas, shaderSrc, ft);
  const audio = new LevitronAudio();

  const radarCanvas = document.getElementById('radarCanvas');
  const radarCtx = radarCanvas.getContext('2d');

  // Pre-decode phase map heatmap onto an offscreen canvas for fast redraw
  const masses = phaseMap.masses_g;
  const rpms = phaseMap.rpms;
  const Nm = masses.length, Nr = rpms.length;
  const outBytes = Uint8Array.from(atob(phaseMap.outcome_b64), c => c.charCodeAt(0));
  const tSurvU8 = Uint8Array.from(atob(phaseMap.t_surv_u8_b64), c => c.charCodeAt(0));

  const heatmapOff = document.createElement('canvas');
  heatmapOff.width = Nr;
  heatmapOff.height = Nm;
  const hCtx = heatmapOff.getContext('2d');
  const imgData = hCtx.createImageData(Nr, Nm);
  for (let im = 0; im < Nm; im++) {
    for (let ir = 0; ir < Nr; ir++) {
      const code = outBytes[im * Nr + ir];
      const f = tSurvU8[im * Nr + ir] / 255.0;
      // Top row = high mass (Nm - 1)
      const py = (Nm - 1 - im);
      const idx = (py * Nr + ir) * 4;
      if (code === 0) {
        imgData.data[idx] = 245; imgData.data[idx + 1] = 178; imgData.data[idx + 2] = 56; imgData.data[idx + 3] = 230;
      } else if (code === 1) {
        imgData.data[idx] = Math.round(52 + 80 * f);
        imgData.data[idx + 1] = Math.round(26 + 20 * f);
        imgData.data[idx + 2] = Math.round(38 + 20 * f);
        imgData.data[idx + 3] = 200;
      } else {
        imgData.data[idx] = Math.round(18 + 24 * f);
        imgData.data[idx + 1] = Math.round(34 + 54 * f);
        imgData.data[idx + 2] = Math.round(62 + 80 * f);
        imgData.data[idx + 3] = 200;
      }
    }
  }
  hCtx.putImageData(imgData, 0, 0);

  // Interactive bench parameters
  const state = {
    massG: 20.720,
    rpm: 1650,
    baseMode: 0,
    airDrag: false,
    fieldSlice: true,
    vecPins: true,
    camAz: -42.0 * Math.PI / 180.0,
    camEl: 17.5 * Math.PI / 180.0,
    camDist: 0.246,
    attempts: loadSafe('day75_attempts', []),
    presetName: 'island',
  };

  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width * dpr));
    const h = Math.max(220, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const rr = radarCanvas.getBoundingClientRect();
    const rw = Math.max(220, Math.round(rr.width * dpr));
    const rh = Math.max(140, Math.round(rr.height * dpr));
    if (radarCanvas.width !== rw || radarCanvas.height !== rh) {
      radarCanvas.width = rw;
      radarCanvas.height = rh;
    }
  }

  function recordAttempt(massG, rpm, outcome) {
    state.attempts.push({ m: Number(massG.toFixed(3)), r: Math.round(rpm), o: outcome });
    if (state.attempts.length > 24) state.attempts.shift();
    saveSafe('day75_attempts', state.attempts);
  }

  function launch(massG, rpm, baseMode = state.baseMode, airDrag = state.airDrag, presetName = 'custom') {
    state.massG = Number(massG.toFixed(3));
    state.rpm = Math.round(rpm);
    state.baseMode = baseMode;
    state.airDrag = airDrag;
    state.presetName = presetName;
    sim.reset(state.massG, state.rpm, state.baseMode, state.airDrag);
    syncControls();
  }

  function syncControls() {
    const rpmSlider = document.getElementById('rpmSlider');
    const rpmVal = document.getElementById('rpmVal');
    const massVal = document.getElementById('massVal');
    if (rpmSlider) rpmSlider.value = String(state.rpm);
    if (rpmVal) rpmVal.textContent = `${state.rpm} RPM`;
    if (massVal) massVal.textContent = `${state.massG.toFixed(2)} g`;

    document.querySelectorAll('[data-preset]').forEach(b => {
      b.classList.toggle('active', b.dataset.preset === state.presetName);
    });
    document.querySelectorAll('[data-mode]').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.mode) === state.baseMode);
    });
    const btnDrag = document.getElementById('btnDrag');
    if (btnDrag) btnDrag.classList.toggle('active', state.airDrag);
    const btnField = document.getElementById('btnField');
    if (btnField) btnField.classList.toggle('active', state.fieldSlice);
  }

  function drawRadar(simState) {
    const ctx = radarCtx;
    const w = radarCanvas.width, h = radarCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#07090f';
    ctx.fillRect(0, 0, w, h);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pl = 38 * dpr, pr = 10 * dpr, pt = 18 * dpr, pb = 22 * dpr;
    const pw = w - pl - pr, ph = h - pt - pb;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(heatmapOff, pl, pt, pw, ph);
    ctx.imageSmoothingEnabled = true;

    const mMin = masses[0], mMax = masses[Nm - 1];
    const rMin = rpms[0], rMax = rpms[Nr - 1];
    const toX = r => pl + ((r - rMin) / (rMax - rMin)) * pw;
    const toY = m => pt + (1.0 - (m - mMin) / (mMax - mMin)) * ph;

    // Exact analytical quartic boundary overlay
    const curves = phaseMap.boundary_curves;
    if (curves && curves.length) {
      ctx.beginPath();
      ctx.moveTo(toX(curves[0].rpm_min), toY(curves[0].mass_g));
      for (const c of curves) ctx.lineTo(toX(c.rpm_min), toY(c.mass_g));
      for (let i = curves.length - 1; i >= 0; i--) {
        ctx.lineTo(toX(curves[i].rpm_max), toY(curves[i].mass_g));
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(155, 238, 255, 0.9)';
      ctx.lineWidth = 1.4 * dpr;
      ctx.stroke();
    }

    // Recent launch breadcrumbs
    for (const a of state.attempts) {
      const x = Math.max(pl, Math.min(pl + pw, toX(a.r)));
      const y = Math.max(pt, Math.min(pt + ph, toY(a.m)));
      ctx.fillStyle = a.o === 'HOVER' ? '#5dd39e' : '#ff6b6b';
      ctx.beginPath();
      ctx.arc(x, y, 2.6 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live crosshair (moves downward during air drag!)
    if (state.baseMode === 0) {
      const cx = Math.max(pl, Math.min(pl + pw, toX(simState.rpm)));
      const cy = Math.max(pt, Math.min(pt + ph, toY(simState.massG)));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6 * dpr;
      ctx.beginPath();
      ctx.arc(cx, cy, 5 * dpr, 0, Math.PI * 2);
      ctx.moveTo(cx - 9 * dpr, cy); ctx.lineTo(cx + 9 * dpr, cy);
      ctx.moveTo(cx, cy - 9 * dpr); ctx.lineTo(cx, cy + 9 * dpr);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(7, 9, 15, 0.72)';
      ctx.fillRect(pl, pt, pw, ph);
      ctx.fillStyle = '#d6dbe6';
      ctx.font = `${Math.round(11 * dpr)}px Cascadia Code, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(state.baseMode === 2 ? 'SPHERE: ZERO STABILITY ISLAND' : 'DISC: TRAPPED LOW AT 22.4 MM', pl + pw / 2, pt + ph / 2);
      ctx.textAlign = 'left';
    }

    // Labels
    ctx.fillStyle = '#aeb9cc';
    ctx.font = `${Math.round(9.5 * dpr)}px Cascadia Code, Consolas, monospace`;
    ctx.fillText('RING ISLAND (m x RPM)', pl, 13 * dpr);
    ctx.fillText('200', pl, h - 6 * dpr);
    ctx.fillText('1650', pl + pw * 0.42, h - 6 * dpr);
    ctx.fillText('3400', pl + pw - 26 * dpr, h - 6 * dpr);
    ctx.fillText('21.4g', 2 * dpr, pt + 10 * dpr);
    ctx.fillText('20.7g', 2 * dpr, pt + ph * 0.52);
    ctx.fillText('19.8g', 2 * dpr, pt + ph);
  }

  function updateDomReadouts(st) {
    const rdState = document.getElementById('rdState');
    const rdMass = document.getElementById('rdMass');
    const rdRpm = document.getElementById('rdRpm');
    const rdHeight = document.getElementById('rdHeight');
    const rdOutcome = document.getElementById('rdOutcome');

    if (rdState) rdState.textContent = st.impacted ? `FAILED (${st.outcome})` : 'LEVITATING';
    if (rdMass) rdMass.textContent = `${st.massG.toFixed(2)} g`;
    if (rdRpm) rdRpm.textContent = `${Math.round(st.rpm)} RPM`;
    if (rdHeight) rdHeight.textContent = `${st.zMm.toFixed(1)} mm (tilt ${st.tiltDeg.toFixed(1)} deg)`;
    if (rdOutcome) rdOutcome.textContent = st.outcome;
  }

  // Wire controls
  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === 'zero') launch(20.720, 0, 0, false, 'zero');
      else if (p === 'slow') launch(20.720, 650, 0, false, 'slow');
      else if (p === 'island') launch(20.720, 1650, 0, false, 'island');
      else if (p === 'fast') launch(20.720, 2800, 0, false, 'fast');
      else if (p === 'spindown') launch(20.720, 1140, 0, true, 'spindown');
    });
  });

  document.querySelectorAll('[data-dm]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dm = Number(btn.dataset.dm);
      const nextM = Math.max(19.50, Math.min(22.00, state.massG + dm));
      launch(nextM, state.rpm, state.baseMode, state.airDrag, 'custom');
    });
  });

  document.querySelectorAll('[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.mode);
      const targetMass = m === 1 ? 67.400 : 20.720;
      const targetRpm = m === 1 ? 2400 : state.rpm;
      launch(targetMass, targetRpm, m, state.airDrag, 'custom');
    });
  });

  const rpmSlider = document.getElementById('rpmSlider');
  if (rpmSlider) {
    rpmSlider.addEventListener('input', () => {
      launch(state.massG, Number(rpmSlider.value), state.baseMode, state.airDrag, 'custom');
    });
  }

  document.getElementById('btnLaunch')?.addEventListener('click', () => {
    launch(state.massG, state.rpm, state.baseMode, state.airDrag, state.presetName);
  });

  document.getElementById('btnPoke')?.addEventListener('click', () => {
    if (sim.poke(0.012, 0.004)) audio.playTap();
  });

  document.getElementById('btnDrag')?.addEventListener('click', () => {
    state.airDrag = !state.airDrag;
    sim.setAirDrag(state.airDrag);
    syncControls();
  });

  document.getElementById('btnField')?.addEventListener('click', () => {
    state.fieldSlice = !state.fieldSlice;
    state.vecPins = state.fieldSlice;
    syncControls();
  });

  const btnSound = document.getElementById('btnSound');
  if (btnSound) {
    btnSound.addEventListener('click', () => {
      const on = audio.toggle();
      btnSound.classList.toggle('active', on);
      btnSound.textContent = on ? 'Sound ON' : 'Sound OFF';
    });
  }

  // Touch/mouse orbit on 3D canvas with safe touch-action switching
  let dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener('pointerdown', e => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.style.touchAction = 'none';
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    state.camAz -= dx * 0.008;
    state.camEl = Math.max(0.08, Math.min(1.25, state.camEl + dy * 0.006));
  });
  const endDrag = () => {
    dragging = false;
    canvas.style.touchAction = 'pan-y';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Adaptive device phrasing
  const isTouch = window.matchMedia?.('(pointer: coarse)')?.matches;
  const hint = document.getElementById('touchHint');
  if (hint) {
    hint.textContent = isTouch
      ? 'Drag across the brass top to orbit, tap presets or washers to test stability limits.'
      : 'Drag across the brass top to orbit, click presets or adjust spin and washers.';
  }

  // Expose deterministic test API on window (used by Playwright site_gate.py; ignored by isolated itch probe)
  let lastLoggedOutcome = 'HOVER';
  let lastImpactRecorded = false;

  function renderFrame(dtStep = 1.0 / 60.0) {
    resizeCanvases();
    sim.step(dtStep);
    if (sim.pendingClack) {
      audio.playClack(1.0);
      sim.pendingClack = false;
    }
    const st = sim.getState();
    if (st.impacted && !lastImpactRecorded) {
      recordAttempt(st.massG, state.rpm, st.outcome);
      lastImpactRecorded = true;
    } else if (!st.impacted) {
      lastImpactRecorded = false;
    }
    audio.update(st.rpm, st.tiltDeg, st.impacted);

    const tgt = [0, 0, state.baseMode === 1 ? 0.016 : 0.025];
    const ce = Math.cos(state.camEl);
    const camPos = [
      tgt[0] + state.camDist * ce * Math.cos(state.camAz),
      tgt[1] + state.camDist * ce * Math.sin(state.camAz),
      tgt[2] + state.camDist * Math.sin(state.camEl),
    ];

    const wCount = Math.max(0, Math.min(12, Math.round((st.massG - ft.constants.mass_base_g) / 0.125)));
    glEng.render({
      baseMode: state.baseMode,
      camPos,
      target: tgt,
      topPos: [st.x, st.y, st.z],
      topAxis: [st.nx, st.ny, st.nz],
      topSpin: st.phi,
      washerCount: wCount,
      fov: 33.0,
      fieldAlpha: state.fieldSlice ? 0.68 : 0.0,
      vecAlpha: state.vecPins ? 0.72 : 0.0,
      potentialMode: state.rpm < 50 ? 1 : 0,
      ssaa: 1,
    });

    drawRadar(st);
    updateDomReadouts(st);
    return st;
  }

  window.__DAY75 = {
    launch,
    poke: () => sim.poke(0.012, 0.004),
    stepSeconds: (sec) => {
      const steps = Math.max(1, Math.round(sec * 60));
      for (let i = 0; i < steps - 1; i++) sim.step(1.0 / 60.0);
      return renderFrame(1.0 / 60.0);
    },
    getState: () => sim.getState(),
    samplePixelStats: () => {
      const gl = glEng.gl;
      const w = canvas.width, h = canvas.height;
      const buf = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      let luma = 0;
      for (let i = 0; i < buf.length; i += 16) {
        luma += buf[i] + buf[i + 1] + buf[i + 2];
      }
      return { width: w, height: h, lumaSum: luma };
    },
  };

  window.addEventListener('resize', resizeCanvases);
  window.addEventListener('orientationchange', resizeCanvases);

  syncControls();
  const useTick = new URLSearchParams(window.location.search).get('tick') === '1';
  if (useTick) {
    setInterval(() => renderFrame(1.0 / 60.0), 16);
  } else {
    const loop = () => {
      renderFrame(1.0 / 60.0);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
