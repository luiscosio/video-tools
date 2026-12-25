import React, {useEffect, useRef} from 'react';

export type StageParams = {
  time: number;
  sceneIdx: number; // 0..7
  nextSceneIdx: number;
  blend: number; // 0..1 crossfade between sceneIdx and nextSceneIdx
  intensity: number; // 0..1 dramatic crimson/amber energy
  doorClose: number; // 0..1 vault door closure for scene 7
  dim: number; // 0..1 darkening (e.g. silence drop or outro)
  camTilt: number; // subtle camera angle offset
};

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Real-time raymarched 3D architectural documentary worlds with volumetric lighting,
// PBR-like specular floor reflections, ACES Filmic tone mapping, and 35mm organic grain.
const FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform int uSceneA;
uniform int uSceneB;
uniform float uBlend;
uniform float uIntensity;
uniform float uDoorClose;
uniform float uDim;
uniform float uCamTilt;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03;
    a *= 0.5;
  }
  return v;
}

mat2 rot2(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

// ACES Filmic tone mapping
vec3 aces(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Scene 0: 700 Obsidian Server Cubes Vault with spreading crimson shockwave
vec3 renderSwarmVault(vec2 uv, float t, float intensity) {
  vec3 ro = vec3(sin(t * 0.22) * 1.4, 3.8 - min(t, 6.0) * 0.12, -7.5 + t * 0.45);
  vec3 ta = vec3(0.0, 0.15, 2.2 + t * 0.45);
  vec3 ww = normalize(ta - ro);
  vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
  vec3 vv = cross(uu, ww);
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.55 * ww);

  vec3 col = vec3(0.014, 0.020, 0.030);
  // Overhead volumetric tungsten cone
  float beam = exp(-pow(uv.x * 1.6, 2.0)) * smoothstep(-0.8, 0.85, uv.y);
  col += vec3(0.14, 0.09, 0.04) * beam * 0.55;

  float d = 0.0;
  float hit = 0.0;
  vec3 pos = ro;
  vec2 cellId = vec2(0.0);
  float isFloor = 0.0;

  for (int i = 0; i < 64; i++) {
    pos = ro + rd * d;
    float floorD = pos.y + 0.02;
    vec2 cid = floor((pos.xz + 0.5) / 1.0);
    vec2 qxz = mod(pos.xz + 0.5, 1.0) - 0.5;
    float h = 0.18 + 0.42 * hash21(cid);
    float pulse = sin(length(cid - vec2(0.0, 3.0)) * 0.45 - t * 2.2) * 0.06;
    float boxD = sdRoundBox(vec3(qxz.x, pos.y - (h + pulse) * 0.5, qxz.y), vec3(0.32, (h + pulse) * 0.5, 0.32), 0.04);
    float sc = min(floorD, boxD);
    if (sc < 0.004) {
      hit = 1.0;
      cellId = cid;
      isFloor = (floorD < boxD) ? 1.0 : 0.0;
      break;
    }
    d += sc * 0.78;
    if (d > 26.0) break;
  }

  if (hit > 0.5) {
    float fog = exp(-d * 0.095);
    vec2 qxz = mod(pos.xz + 0.5, 1.0) - 0.5;
    float h = 0.18 + 0.42 * hash21(cellId);
    float pulse = sin(length(cellId - vec2(0.0, 3.0)) * 0.45 - t * 2.2) * 0.06;
    vec3 lightPos = vec3(0.0, 6.0, 2.5 + t * 0.45);
    vec3 L = normalize(lightPos - pos);

    // Smooth finite-difference SDF normal for silky bevelled obsidian cubes
    vec3 n = vec3(0.0, 1.0, 0.0);
    if (isFloor < 0.5) {
      vec3 lp = vec3(qxz.x, pos.y - (h + pulse) * 0.5, qxz.y);
      vec3 b = vec3(0.32, (h + pulse) * 0.5, 0.32);
      vec2 e = vec2(0.004, 0.0);
      n = normalize(vec3(
        sdRoundBox(lp + e.xyy, b, 0.04) - sdRoundBox(lp - e.xyy, b, 0.04),
        sdRoundBox(lp + e.yxy, b, 0.04) - sdRoundBox(lp - e.yxy, b, 0.04),
        sdRoundBox(lp + e.yyx, b, 0.04) - sdRoundBox(lp - e.yyx, b, 0.04)
      ));
    }
    float diff = max(dot(n, L), 0.0);
    vec3 H = normalize(L - rd);
    float spec = pow(max(dot(n, H), 0.0), 42.0);
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 4.0);

    vec3 baseCol = mix(vec3(0.035, 0.048, 0.068), vec3(0.018, 0.024, 0.035), isFloor);
    vec3 lit = baseCol * (0.25 + 1.15 * diff) + vec3(0.95, 0.72, 0.42) * spec * 0.85 + vec3(0.22, 0.38, 0.48) * fres * 0.35;

    // Glowing micro-LED cores inside each cube
    float distCenter = length(cellId - vec2(0.0, floor(t * 0.45) + 3.0));
    float wave = smoothstep(intensity * 10.5 + 0.5, intensity * 10.5 - 2.2, distCenter);
    float rndCell = hash21(cellId + 7.13);
    float activeGlow = smoothstep(0.15, 0.92, rndCell + intensity * 0.55);

    vec3 amberGlow = vec3(1.15, 0.68, 0.18);
    vec3 crimsonGlow = vec3(1.45, 0.22, 0.14);
    vec3 coreCol = mix(amberGlow, crimsonGlow, wave * intensity);

    if (isFloor < 0.5) {
      float edgeRing = smoothstep(0.18, 0.29, max(abs(qxz.x), abs(qxz.y))) * smoothstep(0.32, 0.27, max(abs(qxz.x), abs(qxz.y)));
      float topMask = smoothstep(h - 0.08, h, pos.y);
      float slitMask = exp(-abs(pos.y - h * 0.62) * 34.0);
      lit += coreCol * (edgeRing * topMask * 0.85 + slitMask * 0.65) * activeGlow;
    } else {
      // Specular floor glow spill
      float floorSpill = exp(-length(qxz) * 2.8) * activeGlow;
      lit += coreCol * floorSpill * 0.16;
    }

    vec3 fogCol = mix(vec3(0.016, 0.022, 0.034), vec3(0.10, 0.025, 0.022), intensity * 0.65);
    col = mix(fogCol, lit, fog);
  }
  return col;
}

// Scene 1: Isolated Sandbox Monolith bathed in a volumetric spotlight
vec3 renderSandboxMonolith(vec2 uv, float t, float intensity) {
  float ang = t * 0.14 + uCamTilt;
  vec3 ro = vec3(sin(ang) * 4.4, 1.35 + sin(t * 0.3) * 0.08, cos(ang) * 4.4);
  vec3 ta = vec3(0.0, 0.85, 0.0);
  vec3 ww = normalize(ta - ro);
  vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
  vec3 vv = cross(uu, ww);
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.75 * ww);

  vec3 col = vec3(0.012, 0.018, 0.026);

  // Volumetric overhead spotlight cone
  float cone = exp(-pow(uv.x * (2.6 - uv.y * 0.6), 2.0)) * smoothstep(-0.55, 0.9, uv.y);
  col += vec3(0.24, 0.16, 0.08) * cone * 0.65;
  col += vec3(0.06, 0.13, 0.18) * exp(-length(uv - vec2(0.0, 0.08)) * 2.4) * 0.45;

  float d = 0.0;
  float hit = 0.0;
  float matId = 0.0;
  vec3 p = ro;

  for (int i = 0; i < 64; i++) {
    p = ro + rd * d;
    float fl = p.y;
    // Main smoked-glass server monolith
    float mono = sdRoundBox(p - vec3(0.0, 1.15, 0.0), vec3(0.58, 1.15, 0.42), 0.045);
    // Pedestal plinth
    float base = sdRoundBox(p - vec3(0.0, 0.08, 0.0), vec3(1.15, 0.08, 1.15), 0.02);
    // Subtle outer containment ring pillars
    vec3 rp = p;
    rp.xz = abs(rp.xz) - vec2(2.6, 2.6);
    float pillar = sdBox(rp - vec3(0.0, 2.5, 0.0), vec3(0.18, 2.5, 0.18));

    float sc = fl;
    matId = 0.0;
    if (mono < sc) { sc = mono; matId = 1.0; }
    if (base < sc) { sc = base; matId = 2.0; }
    if (pillar < sc) { sc = pillar; matId = 3.0; }

    if (sc < 0.003) { hit = 1.0; break; }
    d += sc * 0.82;
    if (d > 22.0) break;
  }

  if (hit > 0.5) {
    float fog = exp(-d * 0.09);
    vec3 L = normalize(vec3(0.4, 5.5, 1.8) - p);
    // Finite difference normal
    vec2 e = vec2(0.004, 0.0);
    vec3 n;
    if (matId < 0.5) {
      n = vec3(0.0, 1.0, 0.0);
    } else if (matId < 1.5) {
      n = normalize(vec3(
        sdRoundBox(p + e.xyy - vec3(0.0, 1.15, 0.0), vec3(0.58, 1.15, 0.42), 0.045) - sdRoundBox(p - e.xyy - vec3(0.0, 1.15, 0.0), vec3(0.58, 1.15, 0.42), 0.045),
        sdRoundBox(p + e.yxy - vec3(0.0, 1.15, 0.0), vec3(0.58, 1.15, 0.42), 0.045) - sdRoundBox(p - e.yxy - vec3(0.0, 1.15, 0.0), vec3(0.58, 1.15, 0.42), 0.045),
        sdRoundBox(p + e.yyx - vec3(0.0, 1.15, 0.0), vec3(0.58, 1.15, 0.42), 0.045) - sdRoundBox(p - e.yyx - vec3(0.0, 1.15, 0.0), vec3(0.58, 1.15, 0.42), 0.045)
      ));
    } else {
      n = vec3(0.0, 1.0, 0.0);
    }

    float diff = max(dot(n, L), 0.0);
    vec3 H = normalize(L - rd);
    float spec = pow(max(dot(n, H), 0.0), 64.0);
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 4.0);

    vec3 lit = vec3(0.02, 0.028, 0.04) * (0.25 + diff * 1.1);
    if (matId < 0.5) {
      // Wet slate floor with spotlight pool and subtle containment grid
      float spot = exp(-dot(p.xz, p.xz) * 0.22);
      vec2 gr = abs(fract(p.xz * 0.5 + 0.5) - 0.5);
      float line = smoothstep(0.02, 0.0, min(gr.x, gr.y)) * 0.14;
      float ring = exp(-abs(length(p.xz) - 1.65) * 28.0);
      vec3 ringCol = mix(vec3(0.35, 0.72, 0.84), vec3(0.95, 0.28, 0.2), intensity);
      lit = vec3(0.024, 0.032, 0.044) * (0.3 + spot * 1.6) + vec3(0.75, 0.52, 0.26) * spot * spec * 0.9 + vec3(0.25, 0.42, 0.52) * line * spot + ringCol * ring * 0.75;
    } else if (matId < 1.5) {
      // Smoked-glass monolith with illuminated server blade slits
      float blade = smoothstep(0.015, 0.0, abs(fract(p.y * 6.0) - 0.5) - 0.015);
      float scan = exp(-abs(p.y - (0.3 + 1.7 * (0.5 + 0.5 * sin(t * 1.4)))) * 8.0);
      vec3 glowCol = mix(vec3(0.38, 0.78, 0.90), vec3(0.98, 0.30, 0.20), intensity);
      lit = vec3(0.03, 0.045, 0.062) * (0.3 + diff * 0.9) + vec3(0.95, 0.78, 0.52) * spec * 1.2 + vec3(0.32, 0.58, 0.72) * fres * 0.75;
      lit += glowCol * (blade * 0.14 + scan * 0.48) * smoothstep(0.45, 0.2, abs(p.x));
    } else if (matId < 2.5) {
      lit = vec3(0.05, 0.06, 0.08) * (0.4 + diff) + vec3(0.85, 0.64, 0.36) * spec * 0.6;
    }

    col = mix(col, lit, fog);
  }
  return col;
}

// Scene 2: Midnight Server Corridor (Hidden Artifactory Forum)
vec3 renderCorridor(vec2 uv, float t, float intensity) {
  vec3 ro = vec3(sin(t * 0.35) * 0.18, 0.08 + cos(t * 0.25) * 0.05, t * 1.35);
  vec3 rd = normalize(vec3(uv.x, uv.y - 0.02, 1.45));
  rd.xy *= rot2(sin(t * 0.2) * 0.025);

  vec3 col = vec3(0.010, 0.016, 0.024);
  // Distant corridor cyan-amber horizon haze
  float centerGlow = exp(-length(uv - vec2(0.0, 0.02)) * 3.2);
  col += mix(vec3(0.08, 0.18, 0.24), vec3(0.28, 0.18, 0.07), intensity) * centerGlow * 0.9;

  float d = 0.0;
  float hit = 0.0;
  vec3 p = ro;
  for (int i = 0; i < 64; i++) {
    p = ro + rd * d;
    float wall = 1.65 - abs(p.x);
    float floorCeil = 1.45 - abs(p.y);
    // Ribbed server rack bays along z
    float rib = sdBox(vec3(abs(p.x) - 1.52, p.y, mod(p.z, 1.4) - 0.7), vec3(0.18, 1.4, 0.14));
    float sc = min(min(wall, floorCeil), rib);
    if (sc < 0.004) { hit = 1.0; break; }
    d += sc * 0.8;
    if (d > 24.0) break;
  }

  if (hit > 0.5) {
    float fog = exp(-d * 0.105);
    vec3 lit = vec3(0.016, 0.024, 0.036);
    float isWall = step(1.42, abs(p.x));
    float isFloor = step(1.40, -p.y);
    if (isWall > 0.5) {
      // Blinking amber & cyan server LEDs in hidden forum
      vec2 ledGrid = vec2(floor(p.z * 3.0), floor(p.y * 8.0));
      float r = hash21(ledGrid + sign(p.x) * 13.0);
      float blink = smoothstep(0.55 - intensity * 0.35, 0.96, sin(t * (1.2 + r * 3.0) + r * 20.0) * 0.5 + 0.5);
      vec2 f = abs(fract(vec2(p.z * 3.0, p.y * 8.0)) - 0.5);
      float dotLed = smoothstep(0.14, 0.03, length(f));
      vec3 ledCol = mix(vec3(0.32, 0.78, 0.92), vec3(1.15, 0.74, 0.22), step(0.55 - intensity * 0.3, r));
      lit += ledCol * dotLed * blink * 1.45;
    } else if (isFloor > 0.5) {
      // Glossy reflection streaks down the corridor floor
      float streak = exp(-abs(abs(p.x) - 1.05) * 4.5);
      float zBand = 0.5 + 0.5 * sin(p.z * 3.2 - t * 2.0);
      lit += mix(vec3(0.12, 0.28, 0.36), vec3(0.42, 0.26, 0.08), intensity) * streak * (0.35 + 0.65 * zBand) * 0.55;
    }
    col = mix(col, lit, fog);
  }
  return col;
}

// Scene 3: Brass & Glass Command Spire (Coordinator)
vec3 renderCoordinator(vec2 uv, float t, float intensity) {
  vec3 ro = vec3(sin(t * 0.18) * 1.4, 2.35, -6.2 + sin(t * 0.15) * 0.25);
  vec3 ta = vec3(0.0, 0.95, 0.0);
  vec3 ww = normalize(ta - ro);
  vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
  vec3 vv = cross(uu, ww);
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.65 * ww);

  vec3 col = vec3(0.012, 0.016, 0.024);
  col += vec3(0.24, 0.14, 0.05) * exp(-length(uv - vec2(0.24, -0.04)) * 2.3) * (0.55 + intensity * 0.4);

  float d = 0.0;
  float hit = 0.0;
  float matId = 0.0;
  vec3 p = ro;
  // Note: looking toward +z means negative world-x projects to screen-right
  vec3 bigPos = vec3(-0.62, 1.08, 0.0);
  vec3 smallPos = vec3(0.92, 0.55, 0.45);
  for (int i = 0; i < 64; i++) {
    p = ro + rd * d;
    float fl = p.y;
    float big = sdRoundBox(p - bigPos, vec3(0.42, 1.08, 0.42), 0.05);
    float small = sdRoundBox(p - smallPos, vec3(0.32, 0.55, 0.32), 0.04);
    float sc = fl; matId = 0.0;
    if (big < sc) { sc = big; matId = 1.0; }
    if (small < sc) { sc = small; matId = 2.0; }
    if (sc < 0.003) { hit = 1.0; break; }
    d += sc * 0.8;
    if (d > 22.0) break;
  }

  if (hit > 0.5) {
    float fog = exp(-d * 0.085);
    vec3 L = normalize(vec3(-1.5, 4.5, -2.5) - p);
    vec3 n = vec3(0.0, 1.0, 0.0);
    vec2 e = vec2(0.004, 0.0);
    if (matId > 0.5 && matId < 1.5) {
      n = normalize(vec3(
        sdRoundBox(p + e.xyy - bigPos, vec3(0.42, 1.08, 0.42), 0.05) - sdRoundBox(p - e.xyy - bigPos, vec3(0.42, 1.08, 0.42), 0.05),
        sdRoundBox(p + e.yxy - bigPos, vec3(0.42, 1.08, 0.42), 0.05) - sdRoundBox(p - e.yxy - bigPos, vec3(0.42, 1.08, 0.42), 0.05),
        sdRoundBox(p + e.yyx - bigPos, vec3(0.42, 1.08, 0.42), 0.05) - sdRoundBox(p - e.yyx - bigPos, vec3(0.42, 1.08, 0.42), 0.05)
      ));
    } else if (matId >= 1.5) {
      n = normalize(vec3(
        sdRoundBox(p + e.xyy - smallPos, vec3(0.32, 0.55, 0.32), 0.04) - sdRoundBox(p - e.xyy - smallPos, vec3(0.32, 0.55, 0.32), 0.04),
        sdRoundBox(p + e.yxy - smallPos, vec3(0.32, 0.55, 0.32), 0.04) - sdRoundBox(p - e.yxy - smallPos, vec3(0.32, 0.55, 0.32), 0.04),
        sdRoundBox(p + e.yyx - smallPos, vec3(0.32, 0.55, 0.32), 0.04) - sdRoundBox(p - e.yyx - smallPos, vec3(0.32, 0.55, 0.32), 0.04)
      ));
    }
    float diff = max(dot(n, L), 0.0);
    float spec = pow(max(dot(n, normalize(L - rd)), 0.0), 54.0);
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 3.5);

    vec3 lit = vec3(0.02, 0.025, 0.034);
    if (matId < 0.5) {
      float r = length(p.xz - bigPos.xz);
      float wave = smoothstep(0.06, 0.0, abs(fract(r * 0.45 - t * 0.32) - 0.5) - 0.01) * exp(-r * 0.25);
      float glow = exp(-r * 0.65);
      lit = vec3(0.018, 0.024, 0.034) + vec3(0.95, 0.64, 0.22) * (glow * 0.24 + wave * (0.42 + intensity * 0.55));
    } else if (matId < 1.5) {
      float core = exp(-abs(p.x - bigPos.x) * 4.5) * smoothstep(0.0, 1.9, p.y);
      lit = vec3(0.06, 0.05, 0.04) * (0.3 + diff) + vec3(1.1, 0.78, 0.34) * (spec * 1.1 + fres * 0.65 + core * (0.38 + intensity * 0.45));
    } else {
      lit = vec3(0.03, 0.05, 0.065) * (0.3 + diff) + vec3(0.42, 0.80, 0.92) * (fres * 0.7 + spec * 0.6);
    }
    col = mix(col, lit, fog);
  }
  return col;
}

// Scene 4: Tactile Slate & Tungsten Architectural Grid (Rules & Protocols)
vec3 renderProtocolGrid(vec2 uv, float t, float intensity) {
  vec2 p = uv * 2.2;
  // Subtle perspective plane
  float z = 1.0 / (0.65 - uv.y * 0.32);
  vec2 gp = vec2(uv.x * z * 1.6, z * 1.4 + t * 0.25);
  vec2 cell = abs(fract(gp) - 0.5);
  float minor = smoothstep(0.022, 0.0, min(cell.x, cell.y)) * 0.14;
  vec2 majorCell = abs(fract(gp * 0.25) - 0.5);
  float major = smoothstep(0.015, 0.0, min(majorCell.x, majorCell.y)) * 0.28;

  // Warm tungsten desk lamp pool from upper-left
  float lamp = exp(-length(uv - vec2(-0.28, 0.42)) * 1.65);
  float grainTex = fbm(gp * 2.5) * 0.045;
  vec3 col = vec3(0.018, 0.024, 0.032) + grainTex;
  col += vec3(0.24, 0.16, 0.08) * lamp * 0.72;
  col += vec3(0.58, 0.46, 0.28) * (minor + major) * (0.3 + lamp * 1.1) * exp(-z * 0.38);
  col += vec3(0.45, 0.12, 0.09) * intensity * exp(-length(uv) * 1.9) * 0.35;
  return col;
}

// Scene 5: Cracked Glass Security Perimeter & Crimson Breach (moody darkroom contrast)
vec3 renderBreach(vec2 uv, float t, float intensity) {
  vec3 col = vec3(0.010, 0.013, 0.020);
  // Subtle receding dark server towers in the background
  float colX = abs(fract(uv.x * 5.0 + 0.5) - 0.5);
  float towers = smoothstep(0.32, 0.26, colX) * smoothstep(-0.35, 0.45, uv.y) * 0.07;
  col += vec3(0.18, 0.34, 0.44) * towers * (1.0 - intensity * 0.45);

  // Architectural fracture crack offset slightly right so left/top editorial headlines read razor-sharp
  float crackOffset = 0.22 + (fbm(vec2(uv.y * 5.5, 1.7)) - 0.5) * 0.11 + sin(uv.y * 2.8) * 0.03;
  float crackDist = abs(uv.x - crackOffset);

  // Controlled volumetric crimson-amber beam (rich, never blown out behind text)
  float beamCore = exp(-crackDist * (34.0 - intensity * 12.0)) * (0.28 + intensity * 0.62);
  float beamHalo = exp(-crackDist * 4.2) * (0.14 + intensity * 0.42);
  float flare = exp(-abs(uv.y + 0.14) * 16.0) * exp(-crackDist * 2.0) * intensity * 0.32;

  float facet = noise(uv * 9.0 + vec2(0.0, t * 0.05));
  float glassRef = smoothstep(0.68, 0.95, facet) * exp(-crackDist * 3.0) * 0.14;

  col += vec3(1.25, 0.22, 0.14) * beamHalo * 0.65;
  col += vec3(1.25, 0.64, 0.28) * beamCore * 0.72;
  col += vec3(1.05, 0.26, 0.16) * flare;
  col += vec3(0.75, 0.55, 0.45) * glassRef;

  // Floor crimson reflection pool
  float floorPool = smoothstep(0.05, -0.85, uv.y) * exp(-crackDist * 2.6) * (0.16 + intensity * 0.45);
  col += vec3(0.75, 0.14, 0.10) * floorPool * 0.45;
  return col;
}

// Scene 6: Chiaroscuro Stillness (Zero Humans Alerted)
vec3 renderStillness(vec2 uv, float t, float intensity) {
  vec3 col = vec3(0.008, 0.011, 0.016);
  // Solitary fading overhead spotlight beam
  float breathe = 0.88 + 0.12 * sin(t * 0.8);
  float beam = exp(-pow(uv.x * 2.2, 2.0)) * smoothstep(-0.6, 0.95, uv.y) * breathe;
  col += vec3(0.14, 0.12, 0.09) * beam * (1.0 - intensity * 0.75);
  // Very subtle crimson heartbeat aura on "0"
  col += vec3(0.32, 0.06, 0.05) * exp(-length(uv - vec2(0.0, -0.04)) * 2.8) * intensity * 0.75;
  return col;
}

// Scene 7: Heavy Precision Matte-Steel Vault Doors Closing
vec3 renderVaultDoors(vec2 uv, float t, float doorClose) {
  // Gap narrows from 0.24 down to a razor-thin 0.004 glowing ember seam
  float gap = mix(0.24, 0.004, doorClose);
  float distToSeam = abs(uv.x);

  // Inside the vault: warm glowing tungsten amber interior (dims gracefully as doors seal)
  float seamFade = 1.0 - doorClose * 0.55;
  vec3 innerLight = vec3(1.25, 0.78, 0.30) * seamFade * (0.7 + 0.3 * exp(-abs(uv.y) * 1.4));
  float inGap = smoothstep(gap + 0.004, gap - 0.002, distToSeam);

  // Brushed dark anodized steel door texture
  float brush = fbm(vec2(uv.x * 4.0, uv.y * 45.0)) * 0.032;
  float panelLine = smoothstep(0.005, 0.0, abs(fract(uv.y * 3.0 + 0.5) - 0.5)) * 0.03;
  vec3 metal = vec3(0.020, 0.026, 0.036) + brush - panelLine;

  // Beveled edge highlight catching the golden seam light
  float bevel = exp(-abs(distToSeam - gap) * 64.0) * seamFade;
  float spill = exp(-max(0.0, distToSeam - gap) * 5.2) * (0.45 - doorClose * 0.28);

  vec3 col = metal + vec3(1.05, 0.66, 0.26) * (bevel * 0.8 + spill * 0.3);
  col = mix(col, innerLight, inGap);

  // Volumetric light haze across center seam
  col += vec3(0.85, 0.54, 0.22) * exp(-distToSeam * 9.0) * exp(-abs(uv.y) * 1.5) * (0.36 - doorClose * 0.22);
  return col;
}

vec3 evalScene(int id, vec2 uv, float t) {
  if (id == 0) return renderSwarmVault(uv, t, uIntensity);
  if (id == 1) return renderSandboxMonolith(uv, t, uIntensity);
  if (id == 2) return renderCorridor(uv, t, uIntensity);
  if (id == 3) return renderCoordinator(uv, t, uIntensity);
  if (id == 4) return renderProtocolGrid(uv, t, uIntensity);
  if (id == 5) return renderBreach(uv, t, uIntensity);
  if (id == 6) return renderStillness(uv, t, uIntensity);
  return renderVaultDoors(uv, t, uDoorClose);
}

void main() {
  vec2 aspect = vec2(uRes.x / uRes.y, 1.0);
  vec2 uv = (vUv - 0.5) * 2.0 * aspect;

  vec3 colA = evalScene(uSceneA, uv, uTime);
  vec3 col = colA;
  if (uBlend > 0.001 && uSceneB != uSceneA) {
    vec3 colB = evalScene(uSceneB, uv, uTime);
    col = mix(colA, colB, uBlend);
  }

  // Floating cinematic dust motes in parallax
  float dust = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 dp = uv * (6.5 + fi * 4.5) + vec2(sin(uTime * 0.18 + fi) * 0.6, -uTime * (0.14 + fi * 0.08));
    vec2 id = floor(dp);
    vec2 f = fract(dp) - 0.5;
    vec2 off = vec2(hash21(id + fi * 19.0), hash21(id + 43.0 + fi * 7.0)) - 0.5;
    float d = length(f - off * 0.65);
    float spark = smoothstep(0.055, 0.0, d) * step(0.84, hash21(id + 91.0));
    dust += spark * (0.35 + 0.65 * sin(uTime * 2.0 + hash21(id) * 12.0));
  }
  col += vec3(0.95, 0.78, 0.52) * dust * 0.32 * (1.0 - uDim * 0.8);

  // Subtle dark editorial framing vignette (preserves full color richness in center)
  float vig = smoothstep(1.38, 0.25, length((vUv - vec2(0.5, 0.46)) * vec2(1.15, 0.95)));
  col *= (0.32 + 0.68 * vig);

  // Gentle lower caption cushion without harsh black mud
  float bottomCalm = smoothstep(0.06, 0.34, vUv.y);
  col *= (0.38 + 0.62 * bottomCalm);

  // Dimming for dramatic silence / outro
  col *= (1.0 - uDim * 0.72);

  // ACES Filmic tone mapping + subtle sRGB gamma
  col = aces(col * 1.18);
  col = pow(col, vec3(0.92));

  // Fine organic 35mm cinema grain (animated smoothly per frame)
  float grain = (hash21(gl_FragCoord.xy + floor(uTime * 30.0) * 17.31) - 0.5) * 0.042;
  col += grain;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export const WebGLStage: React.FC<StageParams> = (params) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<{
    gl: WebGL2RenderingContext;
    prog: WebGLProgram;
    locs: Record<string, WebGLUniformLocation | null>;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!glRef.current) {
      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      if (!gl) return;

      const compile = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          throw new Error(gl.getShaderInfoLog(s) || 'Shader compile error');
        }
        return s;
      };

      const prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || 'Program link error');
      }

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );
      const aPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      const names = [
        'uRes',
        'uTime',
        'uSceneA',
        'uSceneB',
        'uBlend',
        'uIntensity',
        'uDoorClose',
        'uDim',
        'uCamTilt',
      ];
      const locs: Record<string, WebGLUniformLocation | null> = {};
      for (const n of names) locs[n] = gl.getUniformLocation(prog, n);
      glRef.current = {gl, prog, locs};
    }

    const {gl, prog, locs} = glRef.current;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    gl.uniform2f(locs.uRes, canvas.width, canvas.height);
    gl.uniform1f(locs.uTime, params.time);
    gl.uniform1i(locs.uSceneA, params.sceneIdx);
    gl.uniform1i(locs.uSceneB, params.nextSceneIdx);
    gl.uniform1f(locs.uBlend, params.blend);
    gl.uniform1f(locs.uIntensity, params.intensity);
    gl.uniform1f(locs.uDoorClose, params.doorClose);
    gl.uniform1f(locs.uDim, params.dim);
    gl.uniform1f(locs.uCamTilt, params.camTilt);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }, [
    params.time,
    params.sceneIdx,
    params.nextSceneIdx,
    params.blend,
    params.intensity,
    params.doorClose,
    params.dim,
    params.camTilt,
  ]);

  return (
    <canvas
      ref={canvasRef}
      width={1080}
      height={1920}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        display: 'block',
      }}
    />
  );
};
