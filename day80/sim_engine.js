// Shared WebGL2 + Rust WASM Optical Engine & Maritime Sound Synth for Day 80 (FATA MORGANA).
// Identical module powers both site/day80/index.html and day80/itch/index.html.

export const TRIAL_PRESETS = {
  inferior: {
    id: 'inferior',
    label: '1. Inferior Shimmer',
    sub: 'D=3.5 km | 2 images [-1,+1]',
    mode: 'ship',
    hObs: 2.2,
    dTarget: 3500.0,
    hProbe: 6.0,
    tSurf: 12.0,
    gamma: 0.0065,
    dt1: 0.0,
    h1: 20.0,
    w1: 2.5,
    dt2: 0.0,
    h2: 32.0,
    w2: 2.0,
    dtSurfExp: -1.6,
    hSurfExp: 0.4,
    alphaMin: -3.2,
    alphaMax: +1.8,
    panMrad: 0.0,
    note: 'Sun-warmed surface water bends grazing rays upward into a shimmering 2-image [-1, +1] inferior mirage (parity sum = 0).',
  },
  standard: {
    id: 'standard',
    label: '2. Buried Horizon',
    sub: 'D=40 km | Hidden -59.0 m',
    mode: 'ship',
    hObs: 6.0,
    dTarget: 40000.0,
    hProbe: 12.0,
    tSurf: 2.0,
    gamma: 0.0065,
    dt1: 0.0,
    h1: 15.0,
    w1: 2.5,
    dt2: 0.0,
    h2: 27.5,
    w2: 2.8,
    dtSurfExp: 0.0,
    hSurfExp: 0.4,
    alphaMin: -2.3,
    alphaMax: +2.6,
    panMrad: 0.0,
    note: 'Standard US76 polar air: at 40 km beyond the 8.74 km horizon, the lowest ray clears 58.97 m above sea level. HMS Aurora vanishes completely.',
  },
  superior: {
    id: 'superior',
    label: '3. Superior 3-Image',
    sub: 'D=40 km | 3 images [+1,-1,+1]',
    mode: 'ship',
    hObs: 6.0,
    dTarget: 40000.0,
    hProbe: 12.0,
    tSurf: 2.0,
    gamma: 0.0065,
    dt1: 6.5,
    h1: 15.0,
    w1: 2.5,
    dt2: 0.0,
    h2: 27.5,
    w2: 2.8,
    dtSurfExp: 0.0,
    hSurfExp: 0.4,
    alphaMin: -2.2,
    alphaMax: +3.2,
    panMrad: 0.0,
    note: 'Single +6.5 K marine thermocline at 15 m folds rays across an S-curve tangent, spawning 3 alternating images [1, -1, 1] summing to +1.',
  },
  ross: {
    id: 'ross',
    label: '4. Ross 5-Fold Cliffs',
    sub: '1818 Croker Walls | 5x [+1,-1,+1,-1,+1]',
    mode: 'ship',
    hObs: 6.0,
    dTarget: 40000.0,
    hProbe: 12.0,
    tSurf: 2.0,
    gamma: 0.0065,
    dt1: 3.0,
    h1: 17.0,
    w1: 2.8,
    dt2: 2.8,
    h2: 30.5,
    w2: 3.0,
    dtSurfExp: 0.0,
    hSurfExp: 0.4,
    alphaMin: -2.2,
    alphaMax: +3.2,
    panMrad: 0.0,
    note: '1818 Baffin Bay reconstruction: twin thermoclines (17.0 m & 30.5 m) produce 5 alternating images [1, -1, 1, -1, 1] summing to +1.',
  },
  flash: {
    id: 'flash',
    label: '5. Emerald Flash',
    sub: '33-lambda | 534.7 nm Ozone',
    mode: 'flash',
    hObs: 6.0,
    dTarget: 40000.0,
    hProbe: 12.0,
    tSurf: 4.0,
    gamma: 0.0065,
    dt1: 0.0,
    h1: 20.0,
    w1: 2.5,
    dt2: 0.0,
    h2: 32.0,
    w2: 2.0,
    dtSurfExp: 9.2,
    hSurfExp: 3.1,
    sunElDeg: -0.75848,
    rayleighOn: true,
    ozoneDu: 320.0,
    alphaMin: -4.9,
    alphaMax: +1.5,
    panMrad: 0.0,
    note: '320 DU stratospheric Chappuis ozone removes 45% of 600 nm amber flux while Rayleigh scattering strips blue, isolating the 534.7 nm Emerald Flash.',
  },
};

export class AdmiraltyAudio {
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

  playBell(freq = 587.33, gainScale = 0.16) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const [m, a, tau] of [[1.0, 1.0, 1.3], [1.004, 0.42, 1.4], [2.0, 0.38, 0.8], [2.41, 0.22, 0.5]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * m, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainScale * a, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + tau);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + tau + 0.04);
    }
  }

  playCausticPing(imgCount = 3) {
    const f = imgCount >= 5 ? 880.0 : imgCount >= 3 ? 740.0 : 523.25;
    this.playBell(f, 0.11);
  }
}

export class MorganaWasm {
  constructor(instance) {
    this.ex = instance.exports;
    this.mem = instance.exports.memory;
    this.sunsetCachedKey = '';
  }

  static async load(url = './morgana_core.wasm') {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Failed loading WASM ${url}: ${resp.status}`);
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    return new MorganaWasm(instance);
  }

  applyAtmosphere(cfg) {
    this.ex.init_atmosphere(
      cfg.tSurf,
      cfg.gamma,
      cfg.dt1,
      cfg.h1,
      cfg.w1,
      cfg.dt2,
      cfg.h2,
      cfg.w2,
      cfg.dtSurfExp,
      cfg.hSurfExp,
      101325.0,
      0,
    );
  }

  solveShip(cfg, nRays = 901) {
    this.applyAtmosphere(cfg);
    this.ex.compute_ship_lut(
      cfg.hObs,
      cfg.dTarget,
      cfg.alphaMin,
      cfg.alphaMax,
      nRays,
      550.0,
      cfg.hProbe,
    );
    const status = new Uint8Array(this.mem.buffer, this.ex.get_lut_status_ptr(), nRays).slice();
    const hEnd = new Float64Array(this.mem.buffer, this.ex.get_lut_h_end_ptr(), nRays).slice();
    const magV = new Float64Array(this.mem.buffer, this.ex.get_lut_mag_v_ptr(), nRays).slice();
    const sum = new Float64Array(this.mem.buffer, this.ex.get_lut_summary_ptr(), 22).slice();

    const nFan = 11;
    const nPts = 64;
    this.ex.compute_ray_fan(cfg.hObs, cfg.dTarget, nFan, -1.35, +2.35, 550.0, nPts);
    const fanD = new Float64Array(this.mem.buffer, this.ex.get_fan_d_ptr(), nFan * nPts).slice();
    const fanH = new Float64Array(this.mem.buffer, this.ex.get_fan_h_ptr(), nFan * nPts).slice();
    const fanLen = new Int32Array(this.mem.buffer, this.ex.get_fan_len_ptr(), nFan).slice();

    const nProf = 96;
    this.ex.sample_profile_curve(nProf, 48.0);
    const profH = new Float64Array(this.mem.buffer, this.ex.get_prof_h_ptr(), nProf).slice();
    const profT = new Float64Array(this.mem.buffer, this.ex.get_prof_t_ptr(), nProf).slice();

    const roots = [];
    const parities = [];
    const count = Math.round(sum[1]);
    for (let i = 0; i < Math.min(count, 8); i++) {
      roots.push(sum[6 + i]);
      parities.push(Math.round(sum[14 + i]));
    }
    // True foreground sea horizon is the FIRST non-sea ray walking upward from alphaMin!
    let firstSkyIdx = 0;
    while (firstSkyIdx < nRays - 1 && status[firstSkyIdx] === 2) firstSkyIdx++;
    const trueHorMrad = cfg.alphaMin + (firstSkyIdx / Math.max(1, nRays - 1)) * (cfg.alphaMax - cfg.alphaMin);

    return {
      nRays,
      status,
      hEnd,
      magV,
      horAlphaMrad: trueHorMrad,
      nImages: count,
      paritySum: Math.round(sum[2]),
      peakMagV: sum[3],
      minShipH: sum[4],
      maxShipH: sum[5],
      roots,
      parities,
      nFan,
      nPts,
      fanD,
      fanH,
      fanLen,
      nProf,
      profH,
      profT,
    };
  }

  solveSunset(cfg, nAlpha = 351) {
    const key = `${cfg.hObs}|${cfg.dtSurfExp}|${cfg.tSurf}`;
    if (this.sunsetCachedKey !== key) {
      this.applyAtmosphere(cfg);
      this.ex.compute_sunset_lut(cfg.hObs, -5.0, 1.5, nAlpha);
      this.sunsetCachedKey = key;
    }
    this.ex.eval_sunset_slice(
      cfg.sunElDeg,
      cfg.rayleighOn ? 1 : 0,
      cfg.ozoneDu,
      0.022,
    );
    const sunRgb = new Float32Array(this.mem.buffer, this.ex.get_sun_rgb_ptr(), nAlpha * 3).slice();
    const meta = new Float64Array(this.mem.buffer, this.ex.get_sun_meta_ptr(), 6).slice();
    const nProf = 96;
    this.ex.sample_profile_curve(nProf, 48.0);
    const profH = new Float64Array(this.mem.buffer, this.ex.get_prof_h_ptr(), nProf).slice();
    const profT = new Float64Array(this.mem.buffer, this.ex.get_prof_t_ptr(), nProf).slice();
    return {
      nAlpha,
      sunRgb,
      spanArcsec: meta[0],
      domLamNm: meta[1],
      totY: meta[2],
      peakY: meta[3],
      visible: meta[4] > 0.5,
      nProf,
      profH,
      profT,
    };
  }
}

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform int u_mode; // 0 = telephoto ship mirage, 1 = 33-lambda green flash sunset
uniform sampler2D u_lutTex;
uniform sampler2D u_shipTex;
uniform vec2 u_res;
uniform float u_time;
uniform float u_alphaMin;
uniform float u_alphaMax;
uniform float u_horMrad;
uniform float u_xPanM;
uniform float u_xSpanM;
uniform float u_shimmer;
uniform float u_scopeMask; // 1.0 = circular brass spyglass aperture, 0.0 = full viewport
uniform float u_sunsetEl;
uniform float u_rayleighOn;

vec3 acTone(vec3 x) {
  x = clamp(x, 0.0, 8.0);
  vec3 m = x / (1.0 + 0.16 * x);
  return pow(clamp(m, 0.0, 1.0), vec3(1.0 / 2.2));
}

void main() {
  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y); // top=0, bottom=1
  float alphaMrad = mix(u_alphaMax, u_alphaMin, uv.y);
  float uLut = clamp((alphaMrad - u_alphaMin) / max(u_alphaMax - u_alphaMin, 0.001), 0.0, 1.0);
  vec4 lut = texture(u_lutTex, vec2(uLut, 0.5));

  vec3 col = vec3(0.0);

  if (u_mode == 0) {
    // Reconstruct 16-bit millimeter precision target height [0..45 m] from R,G
    float hNorm = lut.r + lut.g / 255.0;
    float hM = hNorm * 45.0;
    bool isSea = lut.b > 0.45;
    float magV = lut.a * 16.0;

    float skyT = clamp((alphaMrad - u_horMrad) / max(u_alphaMax - u_horMrad, 0.5), 0.0, 1.0);
    vec3 zenCol = vec3(0.045, 0.115, 0.215);
    vec3 horCol = vec3(0.44, 0.49, 0.52);
    col = mix(horCol, zenCol, pow(skyT, 0.55));

    // Sub-Arctic clouds
    float wx = u_xPanM + (uv.x - 0.5) * u_xSpanM;
    float cl = 0.042 * sin(wx * 0.06 + u_time * 0.08 + cos(skyT * 9.0)) * exp(-pow((skyT - 0.42) / 0.28, 2.0));
    col = clamp(col + cl, 0.0, 1.4);

    if (isSea || alphaMrad < u_horMrad) {
      float seaD = clamp((u_horMrad - alphaMrad) / max(u_horMrad - u_alphaMin, 0.25), 0.0, 1.0);
      bool isDuctSea = alphaMrad >= u_horMrad;
      float invD = 1.0 / (0.06 + seaD);
      float waveX = wx * (0.04 + 0.09 * seaD);
      float waveY = isDuctSea ? (10.0 * sin(uLut * 4.0) + seaD * 4.0) : invD * 2.1;
      float phase = 0.65 * sin(waveX * 0.25 + u_time * 0.4) + 0.45 * cos(waveX * 0.42 - 0.6);
      float wSlope = 0.42 * sin(waveY * 1.9 + 0.5 * waveX + phase - u_time * 1.4)
                   + 0.28 * cos(waveY * 3.2 - 0.7 * waveX - 0.5 * phase - u_time * 0.95)
                   + 0.16 * sin(waveY * 6.0 + 0.9 * waveX + u_time * 1.8);
      vec3 deep = vec3(0.008, 0.025, 0.045);
      float fresFg = 0.68 * exp(-seaD * 3.0) + 0.14 * wSlope * clamp(seaD * 4.0, 0.15, 1.0);
      float fresDuct = 0.28 + 0.10 * wSlope;
      float fres = clamp(isDuctSea ? fresDuct : fresFg, 0.03, 0.88);
      vec3 seaCol = mix(deep, isDuctSea ? vec3(0.16, 0.24, 0.34) : horCol * 0.82, fres);
      float glint = clamp((wSlope - 0.40) * 2.2, 0.0, 1.0) * exp(-pow(wx / (u_xSpanM * 0.45), 2.0)) * (isDuctSea ? 0.18 : exp(-seaD * 1.5));
      seaCol += horCol * (0.28 * glint);
      float ice = exp(-pow((alphaMrad - u_horMrad) / 0.028, 2.0)) * (0.20 + 0.08 * sin(wx * 0.15));
      seaCol += vec3(0.74, 0.82, 0.88) * ice;
      col = seaCol;
    } else if (lut.b < 0.18 && hM >= 0.0 && hM <= 32.5) {
      float shear = u_shimmer * sin(hM * 0.95 + u_time * 0.7) * clamp((magV - 2.0) / 8.0, 0.0, 1.0);
      float xs = wx + shear;
      float su = 0.5 + xs / 54.0;
      float sv = 1.0 - (hM + 3.0) / 36.0;
      if (su >= 0.0 && su <= 1.0 && sv >= 0.0 && sv <= 1.0) {
        vec4 sTex = texture(u_shipTex, vec2(su, sv));
        float mist = clamp(0.16 + 0.12 * exp(-max(alphaMrad - u_horMrad, 0.0) * 1.4), 0.10, 0.36);
        vec3 shipShaded = mix(sTex.rgb, horCol * 0.92, mist);
        col = mix(col, shipShaded, sTex.a);
      }
    }
    col = acTone(col);
  } else {
    // 2D Green Flash Sunset mode backed by WASM 33-lambda spectral RGB LUT
    float alphaArc = mix(u_alphaMax, u_alphaMin, uv.y) * 206.2648; // mrad -> arcsec
    float uSun = clamp((alphaMrad - u_alphaMin) / max(u_alphaMax - u_alphaMin, 0.001), 0.0, 1.0);
    vec3 specSun = texture(u_lutTex, vec2(uSun, 0.5)).rgb;

    float aspect = u_res.x / max(u_res.y, 1.0);
    float azArc = (uv.x - 0.5) * (u_alphaMax - u_alphaMin) * 206.2648 * aspect;

    // Horizon line near -860", optical mock caustic pinch around -88"
    float horArc = -860.0;
    float causticArc = -88.0;
    float skyU = clamp((alphaArc - causticArc) / max(u_alphaMax * 206.2648 - causticArc, 60.0), 0.0, 1.0);
    vec3 sZen = vec3(0.010, 0.024, 0.068);
    vec3 sHor = (u_rayleighOn > 0.5) ? vec3(0.14, 0.072, 0.028) : vec3(0.06, 0.095, 0.17);
    vec3 bg = mix(sHor, sZen, pow(skyU, 0.52));

    // Horizontal solar disc chord modulation (smooth solar rim aligned around WASM peak band)
    float discHalfW = 460.0;
    float xN = azArc / discHalfW;
    float chordMask = smoothstep(1.04, 0.88, abs(xN));
    float limb = 0.55 + 0.45 * sqrt(max(0.0, 1.0 - clamp(xN * xN, 0.0, 1.0)));
    vec3 sunPx = specSun * (chordMask * limb * 1.45);

    if (alphaArc <= causticArc && alphaArc >= horArc) {
      float sv = clamp((causticArc - alphaArc) / 772.0, 0.0, 1.0);
      float wy = (1.0 / (0.048 + 0.34 * sv)) * 2.1;
      float wave = 0.55 * sin(wy * 2.1 + azArc * 0.0022 - u_time * 1.5) + 0.30 * cos(wy * 4.4 - azArc * 0.003 + u_time * 1.1);
      float glit = clamp((wave - 0.04) * 2.3, 0.0, 1.0) * exp(-pow(azArc / 340.0, 2.0)) * (0.45 + 0.55 * exp(-sv * 1.8));
      vec3 midGlaze = vec3(0.008, 0.016, 0.030) + sHor * (0.38 * exp(-sv * 1.6));
      vec3 glitCol = (length(specSun) > 0.02 ? specSun * 1.2 : sHor * 0.65);
      col = midGlaze + glitCol * (0.45 * glit);
      col += vec3(0.36, 0.24, 0.10) * exp(-pow((alphaArc - causticArc) / 16.0, 2.0)) * exp(-pow(azArc / 560.0, 2.0)) * 0.18;
    } else if (alphaArc < horArc) {
      float sd = clamp((horArc - alphaArc) / 260.0, 0.0, 1.0);
      float wy = (1.0 / (0.045 + sd)) * 2.2;
      float wave = 0.55 * sin(wy * 2.1 + azArc * 0.002 - u_time * 1.5);
      float glit = clamp((wave - 0.08) * 2.4, 0.0, 1.0) * exp(-pow(azArc / 360.0, 2.0)) * exp(-sd * 1.2);
      col = vec3(0.005, 0.013, 0.026) + sHor * (0.14 * exp(-sd * 2.0)) + sHor * (0.55 * glit);
    } else {
      float halo = exp(-(pow(azArc / 480.0, 2.0) + pow((alphaArc - causticArc) / 135.0, 2.0)) * 1.4) * 0.14;
      col = bg + sHor * halo + sunPx;
    }
    col = acTone(col);
  }

  // Optional authentic Dolland Brass Spyglass vignette & reticle hairs
  if (u_scopeMask > 0.5) {
    vec2 p = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);
    float r = length(p);
    float ring = smoothstep(0.485, 0.455, r);
    float brassBezel = exp(-pow((r - 0.468) / 0.012, 2.0));
    col = mix(vec3(0.028, 0.032, 0.042), col, ring);
    col += vec3(0.68, 0.50, 0.20) * (brassBezel * 0.65);
    // Thin horizon crosshair + stadia ticks
    if (r < 0.455) {
      float pxY = abs(uv.y - 0.5) * u_res.y;
      float pxX = abs(uv.x - 0.5) * u_res.x;
      if ((pxY < 0.8 && pxX > 18.0 && pxX < 180.0) || (pxX < 0.8 && pxY > 18.0 && pxY < 130.0)) {
        col = mix(col, vec3(0.92, 0.82, 0.56), 0.35);
      }
    }
  }
  outColor = vec4(col, 1.0);
}`;

export class MorganaWebGL2 {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unsupported');
    this.gl = gl;

    this.prog = this._compileProgram(VERT_SRC, FRAG_SRC);
    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.lutTex = this._makeTex(gl.CLAMP_TO_EDGE);
    this.shipTex = this._makeTex(gl.CLAMP_TO_EDGE);
    // Init 1x1 dummy textures before barque loads
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 255, 255]));
    gl.bindTexture(gl.TEXTURE_2D, this.shipTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));

    this.loc = {
      mode: gl.getUniformLocation(this.prog, 'u_mode'),
      lutTex: gl.getUniformLocation(this.prog, 'u_lutTex'),
      shipTex: gl.getUniformLocation(this.prog, 'u_shipTex'),
      res: gl.getUniformLocation(this.prog, 'u_res'),
      time: gl.getUniformLocation(this.prog, 'u_time'),
      alphaMin: gl.getUniformLocation(this.prog, 'u_alphaMin'),
      alphaMax: gl.getUniformLocation(this.prog, 'u_alphaMax'),
      horMrad: gl.getUniformLocation(this.prog, 'u_horMrad'),
      xPanM: gl.getUniformLocation(this.prog, 'u_xPanM'),
      xSpanM: gl.getUniformLocation(this.prog, 'u_xSpanM'),
      shimmer: gl.getUniformLocation(this.prog, 'u_shimmer'),
      scopeMask: gl.getUniformLocation(this.prog, 'u_scopeMask'),
      sunsetEl: gl.getUniformLocation(this.prog, 'u_sunsetEl'),
      rayleighOn: gl.getUniformLocation(this.prog, 'u_rayleighOn'),
    };
  }

  _compileProgram(vs, fs) {
    const gl = this.gl;
    const mk = (t, s) => {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  _makeTex(wrap) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  }

  async loadBarqueTexture(url = './barque_plate_web.png') {
    const img = new Image();
    img.src = url;
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = () => rej(new Error(`Failed loading ${url}`));
    });
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.shipTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  }

  uploadShipLut(data) {
    const n = data.nRays;
    const buf = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const st = data.status[i];
      const hNorm = st === 1 ? Math.max(0, Math.min(1, data.hEnd[i] / 45.0)) : 0;
      const hi = Math.floor(hNorm * 255.0);
      const lo = Math.round((hNorm * 255.0 - hi) * 255.0);
      const stByte = st === 2 ? 255 : st === 1 ? 0 : 128;
      const magB = Math.round(Math.max(0, Math.min(1, data.magV[i] / 16.0)) * 255);
      buf[i * 4] = hi;
      buf[i * 4 + 1] = lo;
      buf[i * 4 + 2] = stByte;
      buf[i * 4 + 3] = magB;
    }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  }

  uploadSunsetLut(data) {
    const n = data.nAlpha;
    const buf = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      buf[i * 4] = Math.round(Math.max(0, Math.min(1, data.sunRgb[i * 3])) * 255);
      buf[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, data.sunRgb[i * 3 + 1])) * 255);
      buf[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, data.sunRgb[i * 3 + 2])) * 255);
      buf[i * 4 + 3] = 255;
    }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  }

  render(cfg, wasmData, timeSec, scopeMask = true) {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.uniform1i(this.loc.lutTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shipTex);
    gl.uniform1i(this.loc.shipTex, 1);

    const isFlash = cfg.mode === 'flash';
    gl.uniform1i(this.loc.mode, isFlash ? 1 : 0);
    gl.uniform2f(this.loc.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.loc.time, timeSec);
    gl.uniform1f(this.loc.alphaMin, isFlash ? -5.0 : cfg.alphaMin);
    gl.uniform1f(this.loc.alphaMax, isFlash ? 1.5 : cfg.alphaMax);
    gl.uniform1f(this.loc.horMrad, isFlash ? -4.17 : wasmData.horAlphaMrad);
    gl.uniform1f(this.loc.xPanM, cfg.panMrad * 22.0);
    gl.uniform1f(this.loc.xSpanM, cfg.dTarget < 10000 ? 18.0 : 62.0);
    gl.uniform1f(this.loc.shimmer, cfg.dt2 > 0.5 ? 0.55 : 0.14);
    gl.uniform1f(this.loc.scopeMask, scopeMask ? 1.0 : 0.0);
    gl.uniform1f(this.loc.sunsetEl, cfg.sunElDeg || -0.75848);
    gl.uniform1f(this.loc.rayleighOn, cfg.rayleighOn !== false ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

export function drawOpticsGraphs(canvas, cfg, wasmData) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(200, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(120, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0a0f16';
  ctx.fillRect(0, 0, w, h);

  // Split left: Sounding T(h) vs Right: Odd-Number S-Fold or Curved-Earth 40km Ray Fan!
  const midX = Math.round(w * 0.34);
  ctx.strokeStyle = '#253142';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(midX, 8);
  ctx.lineTo(midX, h - 8);
  ctx.stroke();

  // 1. Left: Sounding T(h) [h in 0..48 m]
  const p0x = 12 * dpr, p0w = midX - 20 * dpr, py0 = 18 * dpr, ph = h - 28 * dpr;
  let tMin = 999, tMax = -999;
  for (let i = 0; i < wasmData.nProf; i++) {
    tMin = Math.min(tMin, wasmData.profT[i]);
    tMax = Math.max(tMax, wasmData.profT[i]);
  }
  if (tMax - tMin < 2.0) { tMin -= 1.0; tMax += 1.0; }
  ctx.font = `${Math.round(9.5 * dpr)}px Consolas, monospace`;
  ctx.fillStyle = '#9aa8ba';
  ctx.fillText('T(h) Sounding', p0x, 12 * dpr);
  ctx.strokeStyle = '#53b8d9';
  ctx.lineWidth = 2 * dpr;
  ctx.beginPath();
  for (let i = 0; i < wasmData.nProf; i++) {
    const gx = p0x + ((wasmData.profT[i] - tMin) / (tMax - tMin)) * p0w;
    const gy = py0 + (1.0 - wasmData.profH[i] / 48.0) * ph;
    if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
  }
  ctx.stroke();

  // 2. Right: Curved-Earth Ray Fan OR S-Fold h(alpha)
  const rx0 = midX + 12 * dpr, rw = w - rx0 - 12 * dpr;
  ctx.fillStyle = '#e8b354';
  if (cfg.mode === 'flash') {
    ctx.fillText('Solar Rim Spectral Luminance', rx0, 12 * dpr);
    ctx.beginPath();
    ctx.strokeStyle = '#40e070';
    ctx.lineWidth = 2 * dpr;
    for (let i = 0; i < wasmData.nAlpha; i++) {
      const gx = rx0 + (i / (wasmData.nAlpha - 1)) * rw;
      const lum = 0.25 * wasmData.sunRgb[i * 3] + 0.65 * wasmData.sunRgb[i * 3 + 1] + 0.1 * wasmData.sunRgb[i * 3 + 2];
      const gy = py0 + (1.0 - Math.min(1.0, lum)) * ph;
      if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
    }
    ctx.stroke();
  } else {
    ctx.fillText(`S-Fold h(alpha) & Caustics (${wasmData.nImages}x)`, rx0, 12 * dpr);
    // Probe target height dashed line
    const px = rx0 + (cfg.hProbe / 48.0) * rw;
    ctx.strokeStyle = 'rgba(79,184,155,0.55)';
    ctx.setLineDash([4 * dpr, 3 * dpr]);
    ctx.beginPath();
    ctx.moveTo(px, py0);
    ctx.lineTo(px, py0 + ph);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#e8b354';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < wasmData.nRays; i += 2) {
      if (wasmData.status[i] !== 1 || wasmData.hEnd[i] < 0 || wasmData.hEnd[i] > 48) {
        pen = false;
        continue;
      }
      const uA = i / (wasmData.nRays - 1);
      const gx = rx0 + (wasmData.hEnd[i] / 48.0) * rw;
      const gy = py0 + (1.0 - uA) * ph;
      if (!pen) { ctx.moveTo(gx, gy); pen = true; } else ctx.lineTo(gx, gy);
    }
    ctx.stroke();

    // Mark root crossing dots
    for (let k = 0; k < wasmData.roots.length; k++) {
      const uR = (wasmData.roots[k] - cfg.alphaMin) / Math.max(cfg.alphaMax - cfg.alphaMin, 0.1);
      const gy = py0 + (1.0 - uR) * ph;
      ctx.fillStyle = wasmData.parities[k] > 0 ? '#40e070' : '#ff6b5b';
      ctx.beginPath();
      ctx.arc(px, gy, 3.2 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
