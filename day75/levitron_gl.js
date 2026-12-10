// WebGL2 wrapper compiling shared day75/shaders/levitron_studio.glsl for Day 75: NO REST.

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
    gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`;

export class LevitronGL {
  constructor(canvas, shaderCoreSrc, fieldTable) {
    this.canvas = canvas;
    this.ft = fieldTable;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 unavailable');
    }
    this.gl = gl;

    const fragSrc = '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n' + shaderCoreSrc;
    this.prog = this._buildProgram(VERT_SRC, fragSrc);

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    // Upload all 3 field tables as core WebGL2 RGBA32F with NEAREST (texelFetch bilinear in shader)
    this.fieldTex = {};
    for (const mode of [0, 1, 2]) {
      const m = fieldTable.modes[mode];
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RGBA32F,
        fieldTable.nr, fieldTable.nz, 0,
        gl.RGBA, gl.FLOAT, m.raw
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.fieldTex[mode] = tex;
    }

    const uniformNames = [
      'u_res', 'u_fov', 'u_baseMode', 'u_ssaa',
      'u_camPos', 'u_camFwd', 'u_camRight', 'u_camUp',
      'u_topPos', 'u_topAxis', 'u_topSpin', 'u_washerCount',
      'u_fieldAlpha', 'u_vecAlpha', 'u_potentialMode', 'u_fieldTex',
    ];
    this.locs = {};
    for (const nm of uniformNames) {
      this.locs[nm] = gl.getUniformLocation(this.prog, nm);
    }
  }

  _compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile failed: ' + log);
    }
    return sh;
  }

  _buildProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const vs = this._compile(gl.VERTEX_SHADER, vsSrc);
    const fs = this._compile(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog);
      throw new Error('Program link failed: ' + log);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
  }

  static lookAt(camPos, target) {
    let fx = target[0] - camPos[0], fy = target[1] - camPos[1], fz = target[2] - camPos[2];
    const fn = Math.hypot(fx, fy, fz) || 1;
    fx /= fn; fy /= fn; fz /= fn;
    // right = normalize(cross(fwd, [0, 0, 1]))
    let rx = fy * 1 - fz * 0;
    let ry = fz * 0 - fx * 1;
    let rz = fx * 0 - fy * 0;
    let rn = Math.hypot(rx, ry, rz);
    if (rn < 1e-6) {
      rx = 1; ry = 0; rz = 0; rn = 1;
    } else {
      rx /= rn; ry /= rn; rz /= rn;
    }
    // up = cross(right, fwd)
    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;
    return { fwd: [fx, fy, fz], right: [rx, ry, rz], up: [ux, uy, uz] };
  }

  render(opts) {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    const { fwd, right, up } = LevitronGL.lookAt(opts.camPos, opts.target);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex[opts.baseMode]);
    gl.uniform1i(this.locs.u_fieldTex, 0);

    gl.uniform2f(this.locs.u_res, w, h);
    gl.uniform1f(this.locs.u_fov, opts.fov ?? 33.0);
    gl.uniform1i(this.locs.u_baseMode, opts.baseMode ?? 0);
    gl.uniform1i(this.locs.u_ssaa, opts.ssaa ?? 1);
    gl.uniform3fv(this.locs.u_camPos, opts.camPos);
    gl.uniform3fv(this.locs.u_camFwd, fwd);
    gl.uniform3fv(this.locs.u_camRight, right);
    gl.uniform3fv(this.locs.u_camUp, up);

    gl.uniform3fv(this.locs.u_topPos, opts.topPos);
    gl.uniform3fv(this.locs.u_topAxis, opts.topAxis);
    gl.uniform1f(this.locs.u_topSpin, opts.topSpin ?? 0.0);
    gl.uniform1i(this.locs.u_washerCount, opts.washerCount ?? 8);
    gl.uniform1f(this.locs.u_fieldAlpha, opts.fieldAlpha ?? 0.45);
    gl.uniform1f(this.locs.u_vecAlpha, opts.vecAlpha ?? 0.55);
    gl.uniform1i(this.locs.u_potentialMode, opts.potentialMode ?? 0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
