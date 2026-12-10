// Shared studio raymarcher for Day 75: NO REST
// Compiles verbatim under both OpenGL 3.3 Core (Python RTX 4090) and WebGL2 GLSL ES 3.00 (browser).
// Expects preamble: `#version 330 core` or `#version 300 es\nprecision highp float;`

layout(location = 0) out vec4 fragColor;

uniform vec2 u_res;
uniform float u_fov;
uniform int u_baseMode;       // 0=RING, 1=DISC, 2=SPHERE
uniform int u_ssaa;           // 1 or 2
uniform vec3 u_camPos;
uniform vec3 u_camFwd;
uniform vec3 u_camRight;
uniform vec3 u_camUp;

uniform vec3 u_topPos;        // COM position in meters (ring top surface at z=0)
uniform vec3 u_topAxis;       // unit dipole / spin symmetry axis n (anti-parallel ~ (0,0,-1))
uniform float u_topSpin;      // integrated axial spin phase phi (rad)
uniform int u_washerCount;    // visible trimming washers stacked on spindle (0..12)

uniform float u_fieldAlpha;   // vertical potential/flux cutaway strength [0..1]
uniform float u_vecAlpha;     // spin/field vector pins opacity [0..1]
uniform int u_potentialMode;  // 0=adiabatic U_eff (|B|+mgz), 1=fixed-dipole U_fixed (Bz+mgz)

uniform sampler2D u_fieldTex; // RGBA32F or normalized float table: (Br, Bz, Ueff, Ufixed)

const float PI = 3.14159265359;
const float R_OUTER = 0.055;
const float R_INNER = 0.019;
const float H_RING = 0.020;
const float R_SPHERE = 0.025;
const float TABLE_Z = -0.020;

const float GRID_RHO_MAX = 0.095;
const float GRID_Z_MIN = 0.004;
const float GRID_Z_MAX = 0.130;

// Smooth union / box / cylinder SDF primitives
float sdBox(vec3 p, vec3 b) {
    vec3 q = abs(p) - b;
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdCylinderZ(vec3 p, float r, float hHalf, float bevel) {
    vec2 d = abs(vec2(length(p.xy), p.z)) - vec2(r - bevel, hHalf - bevel);
    return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - bevel;
}

float sdRing(vec3 p, float ro, float ri, float hHalf, float bevel) {
    float rho = length(p.xy);
    float radDist = max(rho - ro, ri - rho);
    vec2 d = vec2(radDist + bevel, abs(p.z) - hHalf + bevel);
    return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - bevel;
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h) - r;
}

mat3 buildTopBasis(vec3 axis, float spin) {
    vec3 n = normalize(axis);
    vec3 ref = (abs(n.z) < 0.92) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(ref, n));
    vec3 t2 = cross(n, t1);
    float cs = cos(spin);
    float sn = sin(spin);
    vec3 bx = cs * t1 + sn * t2;
    vec3 by = -sn * t1 + cs * t2;
    return mat3(bx, by, n);
}

// Evaluate field table manually with clamped bilinear interpolation (safe on WebGL2 even without float linear filtering)
vec4 sampleFieldTable(float rho, float z) {
    float u = clamp(rho / GRID_RHO_MAX, 0.0, 1.0);
    float v = clamp((z - GRID_Z_MIN) / (GRID_Z_MAX - GRID_Z_MIN), 0.0, 1.0);
    vec2 dims = vec2(128.0, 160.0);
    vec2 fc = vec2(u * (dims.x - 1.0), v * (dims.y - 1.0));
    ivec2 i0 = ivec2(floor(fc));
    ivec2 i1 = min(i0 + ivec2(1, 1), ivec2(127, 159));
    vec2 f = fract(fc);
    vec4 s00 = texelFetch(u_fieldTex, i0, 0);
    vec4 s10 = texelFetch(u_fieldTex, ivec2(i1.x, i0.y), 0);
    vec4 s01 = texelFetch(u_fieldTex, ivec2(i0.x, i1.y), 0);
    vec4 s11 = texelFetch(u_fieldTex, i1, 0);
    return mix(mix(s00, s10, f.x), mix(s01, s11, f.x), f.y);
}

// Material IDs:
// 1: Bench top (honed walnut/slate)
// 2: Ceramic C8 Ferrite base magnet
// 3: Brass polarity trim ring on base
// 4: Brass top body (flywheel & spindle)
// 5: Ceramic core insert inside top
// 6: Cobalt/ivory spin-phase index stripe on top rim
// 7: Trimming washers (copper/brass & ivory nylon)
// 8: Ivory spindle tip
// 9: Spin/field vector pins

struct Hit {
    float d;
    int mat;
    vec3 localPos;
};

Hit mapScene(vec3 p, mat3 topBasis) {
    Hit res;
    res.d = 1e5;
    res.mat = 0;
    res.localPos = p;

    // 1. Studio bench at z = -0.020 m
    float dBench = p.z - TABLE_Z;
    if (dBench < res.d) {
        res.d = dBench;
        res.mat = 1;
        res.localPos = p;
    }

    // 2. Base magnet (RING=0, DISC=1, SPHERE=2)
    float dBase = 1e5;
    if (u_baseMode == 0) {
        dBase = sdRing(p - vec3(0.0, 0.0, -0.5 * H_RING), R_OUTER, R_INNER, 0.5 * H_RING, 0.0012);
        // Brass inner/outer collar ring embedded flush on top bevel
        float dTrim = sdRing(p - vec3(0.0, 0.0, -0.0005), R_OUTER - 0.0015, R_OUTER - 0.0040, 0.0008, 0.0002);
        if (dTrim < res.d) {
            res.d = dTrim;
            res.mat = 3;
            res.localPos = p;
        }
    } else if (u_baseMode == 1) {
        dBase = sdCylinderZ(p - vec3(0.0, 0.0, -0.5 * H_RING), R_OUTER, 0.5 * H_RING, 0.0012);
        float dTrim = sdRing(p - vec3(0.0, 0.0, -0.0005), R_OUTER - 0.0015, R_OUTER - 0.0040, 0.0008, 0.0002);
        if (dTrim < res.d) {
            res.d = dTrim;
            res.mat = 3;
            res.localPos = p;
        }
    } else {
        // Sphere centered at z = -R_SPHERE + 0.005 so it rests in a brass cradle on bench
        dBase = length(p - vec3(0.0, 0.0, -R_SPHERE + 0.005)) - R_SPHERE;
        float dCradle = sdRing(p - vec3(0.0, 0.0, TABLE_Z + 0.003), 0.023, 0.015, 0.003, 0.0006);
        if (dCradle < res.d) {
            res.d = dCradle;
            res.mat = 3;
            res.localPos = p;
        }
    }
    if (dBase < res.d) {
        res.d = dBase;
        res.mat = 2;
        res.localPos = p;
    }

    // 3. Spinning Brass Top in local coordinates: transpose(topBasis) * (p - u_topPos)
    vec3 q = transpose(topBasis) * (p - u_topPos);
    float qRho = length(q.xy);

    // Note q.z runs along n (n points DOWNWARD at equilibrium: q.z > 0 is bottom tip, q.z < 0 is handle stem!)
    // Brass flywheel disc: radius 15.0 mm, z in [-0.0045, +0.0015]
    float dFly = sdCylinderZ(q - vec3(0.0, 0.0, -0.0015), 0.0150, 0.0030, 0.0009);
    // Tapered collar below flywheel
    float dCollar = sdCylinderZ(q - vec3(0.0, 0.0, 0.0032), 0.0062, 0.0020, 0.0006);
    // Spindle stem (bottom tip at +0.011, upper handle grip at -0.014)
    float dStem = sdCapsule(q, vec3(0.0, 0.0, -0.013), vec3(0.0, 0.0, 0.009), 0.0022);
    // Upper knurled thumb crown
    float dCrown = sdCylinderZ(q - vec3(0.0, 0.0, -0.0135), 0.0036, 0.0014, 0.0005);
    float dTopBrass = min(min(dFly, dCollar), min(dStem, dCrown));

    // Check cobalt/ivory meridian index wedge on outer flywheel rim (qRho > 0.012)
    float ang = atan(q.y, q.x);
    float stripeMask = abs(ang) < 0.34 ? 0.0 : (abs(abs(ang) - PI) < 0.22 ? 0.0 : 1.0);
    if (dFly < res.d) {
        res.d = dFly;
        res.mat = (stripeMask < 0.5 && qRho > 0.0082) ? 6 : 4;
        res.localPos = q;
    }
    float dOtherBrass = min(dCollar, min(dStem, dCrown));
    if (dOtherBrass < res.d) {
        res.d = dOtherBrass;
        res.mat = 4;
        res.localPos = q;
    }

    // Embedded dark ceramic ferrite ring inset on top face of flywheel
    float dTopFerrite = sdRing(q - vec3(0.0, 0.0, -0.0044), 0.0115, 0.0042, 0.00045, 0.00015);
    if (dTopFerrite < res.d) {
        res.d = dTopFerrite;
        res.mat = 5;
        res.localPos = q;
    }

    // Ivory bottom tip point at q.z in [0.0085, 0.0112]
    float dTip = sdCapsule(q, vec3(0.0, 0.0, 0.0086), vec3(0.0, 0.0, 0.0102), 0.0017);
    if (dTip < res.d) {
        res.d = dTip;
        res.mat = 8;
        res.localPos = q;
    }

    // Stacked calibration washers sitting around upper spindle stem q.z in [-0.0052, -0.0115]
    if (u_washerCount > 0) {
        float wH = 0.00062;
        float stackBot = -0.0050;
        float totalH = float(u_washerCount) * wH;
        float dStack = sdRing(
            q - vec3(0.0, 0.0, stackBot - 0.5 * totalH),
            0.0050, 0.00225, 0.5 * totalH, 0.00012
        );
        if (dStack < res.d) {
            res.d = dStack;
            res.mat = 7;
            res.localPos = q;
        }
    }

    // 4. Optional 3D vector indicators extending cleanly above COM when u_vecAlpha > 0.05
    if (u_vecAlpha > 0.05) {
        // Sleek amber pin along -n (upward spin axis)
        vec3 pSpinStart = u_topPos - u_topAxis * 0.0155;
        vec3 pSpinEnd = u_topPos - u_topAxis * 0.029;
        float dSpinPin = sdCapsule(p, pSpinStart, pSpinEnd, 0.00050);
        // Sleek cyan pin along +B_hat (local anti-field reference)
        float rhoT = length(u_topPos.xy);
        vec4 fTop = sampleFieldTable(rhoT, u_topPos.z);
        vec2 rDir = (rhoT > 1e-5) ? (u_topPos.xy / rhoT) : vec2(1.0, 0.0);
        vec3 Btop = normalize(vec3(fTop.x * rDir.x, fTop.x * rDir.y, fTop.y));
        vec3 pFieldStart = u_topPos + Btop * 0.0155;
        vec3 pFieldEnd = u_topPos + Btop * 0.033;
        float dFieldPin = sdCapsule(p, pFieldStart, pFieldEnd, 0.00038);
        if (dSpinPin < res.d) {
            res.d = dSpinPin;
            res.mat = 9;
            res.localPos = vec3(0.0, 0.0, 0.0); // 0 = amber spin
        }
        if (dFieldPin < res.d) {
            res.d = dFieldPin;
            res.mat = 9;
            res.localPos = vec3(1.0, 0.0, 0.0); // 1 = cyan B-field
        }
    }

    return res;
}

vec3 calcNormal(vec3 p, mat3 topBasis) {
    const float e = 0.00014;
    vec2 h = vec2(e, -e);
    return normalize(
        h.xyy * mapScene(p + h.xyy, topBasis).d +
        h.yyx * mapScene(p + h.yyx, topBasis).d +
        h.yxy * mapScene(p + h.yxy, topBasis).d +
        h.xxx * mapScene(p + h.xxx, topBasis).d
    );
}

float softShadow(vec3 ro, vec3 rd, mat3 topBasis, float mint, float maxt, float k) {
    float res = 1.0;
    float t = mint;
    for (int i = 0; i < 28; i++) {
        float h = mapScene(ro + rd * t, topBasis).d;
        if (h < 0.0002) return 0.0;
        res = min(res, k * h / t);
        t += clamp(h, 0.0015, 0.025);
        if (t > maxt) break;
    }
    return clamp(res, 0.0, 1.0);
}

float calcAO(vec3 pos, vec3 nor, mat3 topBasis) {
    float occ = 0.0;
    float sca = 1.0;
    for (int i = 0; i < 4; i++) {
        float h = 0.002 + 0.006 * float(i);
        float d = mapScene(pos + h * nor, topBasis).d;
        occ += (h - d) * sca;
        sca *= 0.72;
    }
    return clamp(1.0 - 14.0 * occ, 0.0, 1.0);
}

// Render translucent vertical potential / flux cutaway slice on plane facing camera horizontally
vec3 sampleFieldCutaway(vec3 p) {
    float rho = length(p.xy);
    if (rho > GRID_RHO_MAX || p.z < GRID_Z_MIN || p.z > GRID_Z_MAX) return vec3(0.0);
    vec4 f = sampleFieldTable(rho, p.z);
    // f = (Br, Bz, Ueff_equiv_T, Ufixed_equiv_T)
    float U = (u_potentialMode == 0) ? f.z : f.w;
    // Reference U at nominal ring trap center (z=53mm: U_eff = 0.03164 T)
    float uRef = (u_baseMode == 1) ? 0.0667 : 0.03164;
    float dU = (U - uRef) * 1000.0; // mT-equivalent depth

    // Thin, crisp fwidth-antialiased potential iso-contours (zero moire near bore)
    float ph = dU * 2.5;
    float fw = max(fwidth(ph), 0.045);
    float distToLine = abs(fract(ph) - 0.5);
    float line = 1.0 - smoothstep(0.0, min(0.42, fw * 1.35), distToLine);
    // Damp super-dense zero-crossing contours near z < 22 mm to keep focus on the trap
    float boreFade = smoothstep(0.012, 0.026, p.z);
    // Highlight the closed Berry trap bowl near z in [44..62] mm, rho < 22 mm
    float inTrapZone = exp(-pow((p.z - 0.053) / 0.016, 2.0) - pow(rho / 0.025, 2.0));
    float trapRim = exp(-abs(dU) * 3.8) * inTrapZone;

    vec3 col = mix(vec3(0.12, 0.68, 0.98), vec3(0.98, 0.68, 0.20), clamp((dU + 1.2) / 4.2, 0.0, 1.0));
    if (u_potentialMode == 1 && u_baseMode == 0) {
        // Fixed-dipole saddle: highlight radial instability slope in warm coral
        col = mix(vec3(0.96, 0.36, 0.24), vec3(0.24, 0.72, 0.98), clamp((dU + 2.5) / 6.5, 0.0, 1.0));
    }

    // Elliptical studio vignette so cutaway floats organically without sharp rectangle borders
    float radV = exp(-pow(rho / 0.058, 2.6)) *
                 smoothstep(GRID_Z_MIN + 0.002, GRID_Z_MIN + 0.014, p.z) *
                 smoothstep(GRID_Z_MAX - 0.004, GRID_Z_MAX - 0.028, p.z);
    return (col * (0.42 * line * mix(0.35, 1.0, boreFade) + 0.62 * trapRim)) * radV;
}

vec3 shadePixel(vec2 fragCoord, mat3 topBasis) {
    vec2 uv = (fragCoord - 0.5 * u_res) / u_res.y;
    float fl = 0.5 / tan(0.5 * radians(u_fov));
    vec3 rd = normalize(u_camFwd * fl + u_camRight * uv.x + u_camUp * uv.y);
    vec3 ro = u_camPos;

    // Background dark studio sweep gradient
    float bgGrad = clamp(0.5 + 0.75 * rd.z, 0.0, 1.0);
    vec3 col = mix(vec3(0.025, 0.030, 0.042), vec3(0.070, 0.088, 0.118), bgGrad);

    // Raymarch scene
    float t = 0.005;
    float tMax = 1.35;
    Hit hit;
    hit.mat = 0;
    hit.d = 1e5;
    for (int i = 0; i < 112; i++) {
        vec3 p = ro + rd * t;
        hit = mapScene(p, topBasis);
        if (hit.d < 0.00014) break;
        t += max(hit.d * 0.90, 0.00035);
        if (t > tMax) {
            hit.mat = 0;
            break;
        }
    }

    if (hit.mat > 0) {
        vec3 p = ro + rd * t;
        vec3 nor = calcNormal(p, topBasis);
        vec3 ref = reflect(rd, nor);

        vec3 albedo = vec3(0.5);
        float rough = 0.4;
        float metal = 0.0;

        if (hit.mat == 1) {
            // Honed dark slate workbench with distance-attenuated grain & crisp radial scale rings
            float r2 = length(p.xy);
            float microFade = exp(-length(p.xy) * 4.5);
            float grain = sin(p.x * 110.0 + sin(p.y * 28.0) * 1.1) * 0.5 + 0.5;
            albedo = mix(vec3(0.032, 0.037, 0.048), vec3(0.048, 0.055, 0.068), grain * 0.35 * microFade);
            // Calibrated millimeter rings etched around magnet
            float ringMark = smoothstep(0.0007, 0.0001, abs(r2 - 0.070)) + smoothstep(0.0005, 0.0001, abs(r2 - 0.088));
            albedo = mix(albedo, vec3(0.22, 0.27, 0.34), ringMark * 0.50);
            rough = 0.24;
            metal = 0.08;
        } else if (hit.mat == 2) {
            // Ceramic C8 Ferrite: smooth matte charcoal mineral with ultra-fine micro-speckle
            float speck = fract(sin(dot(floor(hit.localPos * 2600.0), vec3(12.9898, 78.233, 45.164))) * 43758.5453);
            albedo = mix(vec3(0.085, 0.095, 0.112), vec3(0.115, 0.128, 0.148), speck * 0.18);
            rough = 0.54;
            metal = 0.08;
        } else if (hit.mat == 3) {
            // Brushed brass trim ring
            albedo = vec3(0.84, 0.65, 0.28);
            rough = 0.26;
            metal = 0.92;
        } else if (hit.mat == 4) {
            // Turned brass flywheel & spindle with subtle concentric lathe sheen
            float lathe = sin(length(hit.localPos.xy) * 2800.0) * 0.5 + 0.5;
            albedo = mix(vec3(0.86, 0.66, 0.26), vec3(0.95, 0.77, 0.36), lathe * 0.3);
            rough = 0.19;
            metal = 0.94;
        } else if (hit.mat == 5) {
            // Top's embedded dark ferrite core
            albedo = vec3(0.09, 0.10, 0.12);
            rough = 0.50;
            metal = 0.12;
        } else if (hit.mat == 6) {
            // Cobalt & ivory spin-phase index stripe (makes spin/wobble crystal clear!)
            float a = abs(atan(hit.localPos.y, hit.localPos.x));
            albedo = (a < 0.34) ? vec3(0.14, 0.54, 0.96) : vec3(0.95, 0.94, 0.88);
            rough = 0.22;
            metal = 0.05;
        } else if (hit.mat == 7) {
            // Alternating cream-nylon & copper calibration washers along spindle
            float slot = floor(((-0.0050 - hit.localPos.z) / 0.00062));
            bool copper = mod(slot, 2.0) < 0.5;
            albedo = copper ? vec3(0.85, 0.48, 0.28) : vec3(0.92, 0.89, 0.82);
            rough = copper ? 0.24 : 0.38;
            metal = copper ? 0.88 : 0.0;
        } else if (hit.mat == 8) {
            // Ivory contact point
            albedo = vec3(0.94, 0.91, 0.84);
            rough = 0.28;
            metal = 0.0;
        } else if (hit.mat == 9) {
            // Self-illuminated spin (amber) or magnetic B-field (cyan) axis pin
            bool isField = hit.localPos.x > 0.5;
            albedo = isField ? vec3(0.20, 0.86, 1.00) : vec3(1.00, 0.68, 0.18);
            rough = 0.25;
            metal = 0.1;
        }

        // Key light (warm overhead studio softbox) + cool rim + subtle fill
        vec3 lKey = normalize(vec3(0.45, -0.55, 0.82));
        vec3 lRim = normalize(vec3(-0.75, 0.65, 0.45));
        float sh = (hit.mat == 9) ? 1.0 : softShadow(p + nor * 0.0003, lKey, topBasis, 0.002, 0.25, 16.0);
        float ao = calcAO(p, nor, topBasis);

        float ndl1 = max(dot(nor, lKey), 0.0);
        float ndl2 = max(dot(nor, lRim), 0.0);
        float ndv = max(dot(nor, -rd), 0.0);

        vec3 h1 = normalize(lKey - rd);
        float specPow = mix(140.0, 14.0, rough);
        float spec1 = pow(max(dot(nor, h1), 0.0), specPow) * mix(0.25, 1.4, 1.0 - rough);
        float fresnel = pow(1.0 - ndv, 4.0);

        // Soft studio skybox reflection
        vec3 envRef = mix(vec3(0.05, 0.06, 0.08), vec3(0.32, 0.38, 0.48), clamp(ref.z * 0.6 + 0.4, 0.0, 1.0));
        float softbox = smoothstep(0.75, 0.94, dot(ref, lKey));
        envRef += vec3(1.15, 1.08, 0.95) * softbox * (1.0 - rough * 0.7);

        vec3 diffCol = albedo * (1.0 - 0.85 * metal);
        vec3 specTint = mix(vec3(0.04), albedo, metal);

        col = diffCol * (
            vec3(1.25, 1.18, 1.05) * ndl1 * sh +
            vec3(0.28, 0.42, 0.62) * ndl2 * ao +
            vec3(0.14, 0.16, 0.20) * ao
        );
        col += specTint * (envRef * (0.45 + 0.55 * fresnel) + vec3(1.2, 1.1, 0.95) * spec1 * sh);
        if (hit.mat == 9) {
            col += albedo * 0.55;
        }

        // Subtle bench distance fade into studio backdrop
        if (hit.mat == 1) {
            float dFade = smoothstep(0.18, 0.62, length(p.xy));
            col = mix(col, vec3(0.032, 0.038, 0.052), dFade);
        }
    }

    // Optional cutaway plane through origin facing camera horizontally
    if (u_fieldAlpha > 0.01) {
        vec3 planeN = normalize(vec3(u_camFwd.x, u_camFwd.y, 0.0));
        float denom = dot(rd, planeN);
        if (abs(denom) > 1e-4) {
            float tp = -dot(ro, planeN) / denom;
            if (tp > 0.01 && tp < t) {
                vec3 pSlice = ro + rd * tp;
                vec3 sliceCol = sampleFieldCutaway(pSlice);
                col = mix(col, col + sliceCol * 1.15, u_fieldAlpha * 0.82);
            }
        }
    }

    // ACES Filmic tone mapping + sRGB gamma
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    return col;
}

void main() {
    mat3 topBasis = buildTopBasis(u_topAxis, u_topSpin);
    vec3 accum = vec3(0.0);
    if (u_ssaa <= 1) {
        accum = shadePixel(gl_FragCoord.xy, topBasis);
    } else {
        vec2 offs[4] = vec2[4](
            vec2(-0.25, -0.25),
            vec2( 0.25, -0.25),
            vec2(-0.25,  0.25),
            vec2( 0.25,  0.25)
        );
        for (int k = 0; k < 4; k++) {
            accum += shadePixel(gl_FragCoord.xy + offs[k], topBasis);
        }
        accum *= 0.25;
    }
    fragColor = vec4(accum, 1.0);
}
