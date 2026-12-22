/**
 * The look: a screen-printed city. Few inks, flat colour, shadows laid down as
 * a second violet ink whose edges break into halftone dots, thin ink key-lines,
 * and paper everywhere. Dots are anchored to the world, never to the screen, so
 * the print does not swim as the camera moves.
 */
import * as THREE from 'three';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';

// three rotates its shadow filter by per-pixel noise, which prints as fur that crawls with the screen.
// A fixed rosette plus shadowShift, which lets a material read the shadow at the middle of its halftone dot:
// every dot gets one value, so it prints perfectly round, sits still in the world and only changes size.
// The first five taps settle nearly every pixel: all in or all out needs no more. Asked for by level, or Direct3D would take all nine regardless.
const ROSETTE = [[0.62, -0.1], [0.36, 0.56], [-0.66, -0.12], [0.42, -0.58], [-0.19, 0.12], [0.18, 0.1], [0.02, -0.24], [-0.4, 0.6], [-0.22, -0.68]], FIRST = 5;
{
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, a = src.indexOf('float phi = interleavedGradientNoise'), b = src.indexOf(') * 0.2;', a);
  const taps = (l: number[][]): string => l.map(([x, y]) => `textureLod( shadowMap, vec3( shadowCoord.xy + vec2( ${x.toFixed(2)}, ${y.toFixed(2)} ) * radius, shadowCoord.z ), 0.0 )`).join(' +\n    ');
  if (a > 0 && b > a) THREE.ShaderChunk.shadowmap_pars_fragment = `vec3 shadowShift = vec3(0.0); float shadowEdge = 0.0; bool shadowSkip = false;\n${src.slice(0, a)}shadowCoord.xyz += shadowShift;
  if (!shadowSkip) {
    shadow = ${taps(ROSETTE.slice(0, FIRST))};
    if (shadow > 0.001 && shadow < ${FIRST - 0.001}) shadow = (shadow + ${taps(ROSETTE.slice(FIRST))}) * ${(1 / ROSETTE.length).toFixed(6)}; else shadow *= ${1 / FIRST};
  }
  shadowEdge = step(0.001, shadow) * step(shadow, 0.999);${src.slice(b + 8)}`;
}

/** Uniforms shared by every print material. main.ts updates them once a frame. */
export const PRINT = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uCamPos: { value: new THREE.Vector3(0, 50, 30) },
  /** multiplied over a colour where the shadow ink is laid */
  uShade: { value: new THREE.Color(0.47, 0.36, 0.72) },
  uLit: { value: new THREE.Color(1.0, 0.985, 0.95) },
  /** the shadow ink the next heat level prints with, and the front it arrives behind: x, z, radius */
  uShadeB: { value: new THREE.Color(0.47, 0.36, 0.72) },
  uWave: { value: new THREE.Vector3(0, 0, 0) },
  /** 0 dry, 1 pouring. Looks only: grip never changes. */
  uWet: { value: 0 },
  uDot: { value: 0.4 },
  uCut: { value: 1 },
  /** 0 evening, 1 night */
  uNight: { value: 0 },
  /** an impact frame: x, z of the contact and how far round it things count as part of it. 0 is off */
  uBlowBy: { value: new THREE.Vector3(0, 0, 0) },
  /** street-lamp pools, one texel per metre, and the box they cover: west, north, 1 / width, 1 / depth */
  uLampBox: { value: new THREE.Vector4(-160, -160, 1 / 320, 1 / 320) },
  uLamps: { value: null as THREE.Texture | null },
  /** moving lights: x, z, heading, kind (0 off, 1 headlight cone, 2 blue beacon, 3 red beacon) */
  uLights: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
  /** sine and cosine of each light's heading */
  uBeams: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) },
  /** random numbers on a grid of whole steps, so soft noise is one filtered lookup instead of four hashes */
  uGrain: { value: grainMap() },
};

function grainMap(): THREE.DataTexture {
  const N = 512, data = new Uint8Array(N * N), f = Math.fround, fr = (v: number) => f(v - Math.floor(v));
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const a = fr(f((x - N / 2) * f(123.34))), b = fr(f((z - N / 2) * f(456.21))), d = f(f(a * f(a + f(45.32))) + f(b * f(b + f(45.32))));
    data[z * N + x] = 255 * fr(f(f(a + d) * f(b + d)));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}

/** Direction from the ground toward the sun. Low and from the north-west, so shadows fall down-right toward the viewer. */
export const SUN_DIR = new THREE.Vector3(-0.72, 0.66, -0.34).normalize();

export interface PrintOpts {
  /** world: dots pinned to the ground and walls (static things). none: flat two-tone (things that move). */
  dots?: 'world' | 'none';
  /** punch a halftone hole where this surface hides the player. Buildings, trees, bridges. */
  cutout?: boolean;
  color?: THREE.ColorRepresentation;
  vertexColors?: boolean;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  map?: THREE.Texture;
}

const cache = new Map<string, THREE.MeshLambertMaterial>();

/** Lambert under the hood, so shadows, instancing and vertex colours all work. Identical options share one material. */
export function printMaterial(o: PrintOpts = {}): THREE.MeshLambertMaterial {
  const key = JSON.stringify({ ...o, color: o.color === undefined ? 0 : new THREE.Color(o.color).getHex(), map: o.map?.uuid });
  const found = cache.get(key);
  if (found) return found;
  const m = new THREE.MeshLambertMaterial({
    vertexColors: o.vertexColors ?? true, color: o.color ?? 0xffffff, side: o.side ?? THREE.FrontSide,
    transparent: o.transparent ?? false, opacity: o.opacity ?? 1, map: o.map ?? null,
  });
  applyPrint(m, o);
  cache.set(key, m);
  return m;
}

/** Adds the print shading to any Lambert material. Chain extra onBeforeCompile work after it if needed. */
export function applyPrint(m: THREE.MeshLambertMaterial, o: PrintOpts = {}): void {
  const dots = (o.dots ?? 'world') === 'world', cut = !!o.cutout;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, PRINT);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPw;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 pw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          pw = instanceMatrix * pw;
        #endif
        vPw = (modelMatrix * pw).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPw;
        uniform vec3 uShade, uShadeB, uWave, uLit, uPlayer, uCamPos, uBlowBy; uniform float uDot, uCut, uTime, uNight, uWet;
        uniform sampler2D uLamps, uGrain; uniform vec4 uLampBox; uniform vec4 uLights[8]; uniform vec2 uBeams[8];
        const mat2 DOT_TURN = mat2(0.866, -0.5, 0.5, 0.866);
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
        #endif
        float dotField(vec2 p, float pitch) {
          p = DOT_TURN * p / pitch;
          vec2 q = fract(p) - 0.5;
          return length(q) * 1.4142;
        }
        float grain(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return textureLod(uGrain, (i + f + 256.5) / 512.0, 0.0).r; }
        // Asked for by level: a plain lookup needs screen derivatives, and one of those inside a branch makes Direct3D run the branch always.
        float lampAt(vec2 p) { return textureLod(uLamps, (p - uLampBox.xy) * uLampBox.zw, 0.0).r; }
        // Night: how much lamp ink reaches a point (rgb tint, a amount).
        vec4 nightLight(vec3 p) {
          vec3 tint = vec3(1.42, 1.06, 0.62);
          if (p.y > 9.0) return vec4(tint, 0.0); // above every pool, cone and beacon
          float amt = lampAt(p.xz) * (1.0 - smoothstep(2.0, 9.0, p.y));
          for (int i = 0; i < 8; i++) {
            vec4 l = uLights[i];
            if (l.w < 0.5) break; // packed: the first empty slot ends the list
            vec2 d = p.xz - l.xy; float r = dot(d, d), lamp = step(l.w, 1.5);
            if (r > mix(81.0, 529.0, lamp)) continue;
            r = sqrt(r);
            if (l.w < 1.5) {
              float c = dot(d / max(r, 0.001), uBeams[i]);
              float a = max(smoothstep(0.86, 0.97, c) * (1.0 - smoothstep(7.0, 23.0, r)), 1.0 - smoothstep(1.2, 3.6, r)) * (1.0 - smoothstep(1.5, 5.0, p.y));
              amt = max(amt, a);
            } else {
              float a = (1.0 - smoothstep(1.0, 9.0, r)) * (1.0 - smoothstep(2.0, 7.0, p.y));
              if (a > amt) { tint = mix(tint, l.w < 2.5 ? vec3(0.42, 0.6, 1.5) : vec3(1.4, 0.42, 0.42), smoothstep(0.0, 0.3, a - amt)); amt = a; }
            }
          }
          return vec4(tint, amt);
        }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${cut ? `if (uCut > 0.5 && vPw.y > 1.2) {
          vec3 toP = uPlayer + vec3(0.0, 0.8, 0.0) - uCamPos; float L = length(toP); toP /= L;
          vec3 rel = vPw - uCamPos; float along = dot(rel, toP);
          float off = length(rel - toP * along);
          float hole = (1.0 - smoothstep(4.4, 6.2, off)) * step(along, L - 0.8);
          if (hole > 0.02) {
            vec2 g = fract(mat2(0.866, -0.5, 0.5, 0.866) * gl_FragCoord.xy / 7.0) - 0.5;
            if (hole > 0.93 || length(g) * 1.4142 < hole * 1.08) discard;
          }
        }` : ''}`)
      .replace('#include <lights_fragment_begin>', `${dots ? `
        vec3 fn = normalize(cross(dFdx(vPw), dFdy(vPw))), an = abs(fn);
        float street = step(vPw.y, 0.9) * step(0.95, an.y); // dots belong to the ground; roofs, walls and slopes print plain
        vec2 uvw = an.y > 0.6 ? vPw.xz : (an.x > an.z ? vPw.zy : vPw.xy);
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          // From here to the centre of this dot, staying on the surface.
          vec2 dq = -0.8 * uDot * (fract(DOT_TURN * uvw / uDot) - 0.5) * DOT_TURN; vec3 hop;
          if (an.y > 0.6) hop = vec3(dq.x, -(fn.x * dq.x + fn.z * dq.y) / fn.y, dq.y);
          else if (an.x > an.z) hop = vec3(-(fn.z * dq.x + fn.y * dq.y) / fn.x, dq.y, dq.x);
          else hop = vec3(dq, -(fn.x * dq.x + fn.y * dq.y) / fn.z);
          shadowShift = (directionalShadowMatrix[0] * vec4(hop * street, 0.0)).xyz;
        #endif` : ''}
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          shadowSkip = dot(normal, directionalLights[0].direction) <= 0.0; // turned from the sun: dark whatever stands in the way
        #endif
        #include <lights_fragment_begin>`)
      .replace('#include <opaque_fragment>', `
        float base = max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.001));
        float lit = max(max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g), reflectedLight.directDiffuse.b) / base;
        float ink = 1.0 - smoothstep(0.10, 0.62, lit); // how much shadow ink this point wants
        ${dots ? `
        float d = dotField(uvw, uDot);
        float aa = max(fwidth(d), 0.02);
        // Where a dot would shrink to a few pixels it dissolves into its own average instead of crawling.
        vec2 step2 = fwidth(uvw); float blur = smoothstep(0.26, 0.46, max(step2.x, step2.y) / uDot);
        // Only the rim of a shadow on the ground breaks into dots. Its inside is solid ink, and a face turned from the sun is one flat tint.
        // The dots stay just short of touching, so they read as dots and not as tiles.
        float rim = 0.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          rim = shadowEdge * (1.0 - blur) * step(ink, 0.999) * street;
          ink = mix(ink, smoothstep(0.3, 0.7, ink), shadowEdge * (1.0 - rim)); // a clean knife edge everywhere else
        #endif
        ink = mix(ink, smoothstep(d - aa, d + aa, ink * 1.02), rim);
        ` : `ink = smoothstep(0.35, 0.65, ink);`}
        vec3 shade = uShade; float lip = 0.0;
        if (uWave.z > 0.0) { // a new shadow ink rolls out from the rider, its front breaking into dots
          float gap = uWave.z - length(vPw.xz - uWave.xy) + ${dots ? '(0.5 - d) * 5.0' : '0.0'};
          shade = mix(uShade, uShadeB, step(0.0, gap)); lip = step(0.0, gap) * step(gap, 3.4);
        }
        vec3 day = mix(uLit, shade, ink);
        if (uNight > 0.001) {
          // First a short magenta dusk over everything, then the violet comes down as one flat ink.
          float nite = smoothstep(0.34, 1.0, uNight), dusk = smoothstep(0.0, 0.3, uNight) * (1.0 - smoothstep(0.42, 0.95, uNight));
          day *= mix(vec3(1.0), mix(vec3(1.14, 0.76, 0.74), vec3(0.94, 0.55, 0.83), ink), dusk);
          vec4 nl = nightLight(vPw);
          ${dots ? `// The lamps come on before the dark does. Their pools are flat, with one narrow dotted rim.
          float pool2 = smoothstep(0.27, 0.43, nl.a), glow = smoothstep(d - aa, d + aa, pool2 * 1.24 - 0.05); glow = mix(glow, pool2, blur);
          day *= mix(vec3(1.0), vec3(1.6, 1.34, 0.72), glow * dusk * 0.6);` : ''}
          ${dots ? `
          // Darkness is one more ink pulled over the sheet; the lamps are where the screen was masked off.
          float fall = nite;` : `
          float glow = smoothstep(0.32, 0.55, nl.a); float fall = nite;`}
          vec3 dark = vec3(0.22, 0.2, 0.54) * mix(1.0, 0.72, ink) * mix(vec3(1.0), shade / vec3(0.47, 0.36, 0.72), 0.45);
          ${dots ? `// Overprint: the violet swallows part of the colour below it, and lamplight tints the ground gold.
          vec3 dc = max(diffuseColor.rgb, vec3(0.03)); float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
          dark = mix(dark, vec3(0.20, 0.15, 0.56) * lum / dc * mix(1.0, 0.72, ink), 0.5);
          nl.rgb = mix(nl.rgb, nl.rgb * vec3(1.22, 1.04, 0.9) * (0.22 + 0.5 * lum) / dc, 0.75);` : ''}
          day = mix(day, mix(dark, nl.rgb * mix(1.0, 0.86, ink), glow), fall);
        }
        day = mix(day, vec3(1.5, 0.5, 0.75), lip * 0.7);
        ${dots ? `if (uWet > 0.01 && an.y > 0.9 && abs(vPw.y) < 0.4) {
          // Rain on the road: a darker sheet, puddles a shade off it, one short flat streak under each light, a few rings where drops land.
          vec3 dw = max(diffuseColor.rgb, vec3(0.03)); vec2 w = vPw.xz; float t12 = floor(uTime * 12.0);
          float pool = cloud(w * 0.13) + 0.25 * cloud(w * 0.6) - (0.98 - 0.36 * uWet), pix = max(step2.x, step2.y), pw = max(pix * 0.4, 0.004);
          float in1 = smoothstep(-pw, pw, pool), lipP = in1 * (1.0 - smoothstep(0.022, 0.022 + pw, pool));
          day *= mix(1.0, 0.8, uWet);
          day = mix(day, vec3(0.34, 0.30, 0.62) * mix(1.0, 0.42, uNight) / dw, in1 * 0.26 * uWet);
          float ref = 0.0, smear = 0.0, rip = 0.0; vec3 hue = vec3(1.0, 0.72, 0.26);
          if (uNight > 0.001) {
            vec2 s = w + vec2(0.22 * sin(w.y * 2.6 + t12 * 1.9) + 0.12 * sin(w.y * 6.1 - t12 * 2.7), 0.0);
            ref = smoothstep(0.78, 1.0, lampAt(s - vec2(0.0, 4.2)));
            for (int i = 0; i < 8; i++) {
              vec4 l = uLights[i]; if (l.w < 0.5) break;
              vec2 e = s - l.xy; if (abs(e.x) > 0.8 || abs(e.y - 2.75) > 3.25) continue;
              float r = smoothstep(0.8, 0.2, abs(e.x)) * smoothstep(-0.5, 1.0, e.y) * smoothstep(6.0, 2.0, e.y);
              if (r > ref) { ref = r; hue = l.w < 1.5 ? vec3(1.0, 0.86, 0.6) : (l.w < 2.5 ? vec3(0.22, 0.42, 1.0) : vec3(1.0, 0.2, 0.2)); }
            }
            smear = smoothstep(0.45, 0.55, ref) * mix(0.7, 1.0, in1) * uNight;
          }
          vec2 cell = floor(w / 1.7); float seed = grain(cell), beat = t12 / 12.0 * 1.4 + seed, age = fract(beat);
          if (blur < 1.0 && age < 0.85 && grain(cell + floor(beat)) > 0.76) { // one cell in five has a drop in it
            vec2 c2 = (fract(w / 1.7) - 0.5) * 1.7;
            rip = step(abs(length(c2 - (vec2(grain(cell + 3.1), grain(cell + 7.7)) - 0.5) * 0.8) - age * 0.5), 0.045) * (1.0 - blur);
          }
          vec3 wet = mix(day, hue / dw, smear * 0.2);
          wet = mix(wet, vec3(0.05, 0.03, 0.14) / dw, lipP * 0.14);
          wet = mix(wet, vec3(1.0, 0.88, 0.7) * mix(0.75, 0.5, uNight) / dw, rip * 0.35);
          day = mix(day, wet, uWet);
        }` : ''}
        outgoingLight = diffuseColor.rgb * day + totalEmissiveRadiance;
        #include <opaque_fragment>
        // The print pass is told through the unused alpha what is a building, which it key-lines lightly, and in an impact frame what is a figure.
        ${dots && !o.transparent ? '' : 'if (uBlowBy.z > 0.0) '}gl_FragColor.a = ${dots ? 'vPw.y > 0.9 ? 0.6 : 1.0' : 'min(distance(vPw.xz, uBlowBy.xy), distance(vPw.xz, uPlayer.xz) + uBlowBy.z - 2.2) < uBlowBy.z ? 0.2 : 1.0'};`);
  };
  m.customProgramCacheKey = () => `print-${dots}-${cut}`;
}

const inks = new Map<string, THREE.MeshBasicMaterial>();
/** Flat spot ink that ignores light: rings, arrows, beacons, decals. */
export function inkMaterial(color: THREE.ColorRepresentation, opacity = 1, extra: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  const key = `${new THREE.Color(color).getHex()}-${opacity}-${JSON.stringify(extra)}`;
  let m = inks.get(key);
  if (!m) inks.set(key, (m = new THREE.MeshBasicMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity >= 1, ...extra })));
  return m;
}

/** Full-screen half of the print: ink key-lines from depth, slipping plates, paper grain, impact flash. */
export class PrintEffect extends Effect {
  /** blow: the uniforms of impact.ts */
  constructor(blow: Record<string, { value: unknown }>) {
    super('PrintEffect', /* glsl */ `
      uniform float uMis, uLine, uSpeed, uFade, uSeed, uPunch, uPunchR, uFever, uRain, uVeil; uniform vec3 uInkCol, uPaperCol, uPinkCol, uPunchInk; uniform vec2 uMisDir, uPunchAt;
      uniform float uBlow, uBlowSeed; uniform vec2 uBlowAt, uBlowSlip; uniform vec3 uBlowAxis, uBlowRay, uBlowInk[7]; uniform vec4 uBlowStar;
      const mat2 TURN = mat2(0.866, -0.5, 0.5, 0.866);
      // No screen derivatives and no mip lookups inside the branches below: one of either and Direct3D runs every branch on every frame.
      float dotAt(vec2 p) { return length(fract(TURN * p) - 0.5) * 1.4142; }
      float grey(vec3 c) { return sqrt(dot(c, vec3(0.299, 0.587, 0.114))); }
      // How much of each plate a printed colour holds: x the dark violet one, y the pink one.
      vec2 plates(vec3 c) { return vec2(1.0 - smoothstep(0.30, 0.62, grey(c)), smoothstep(0.12, 0.45, c.r - max(c.g, c.b))); }
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      // Raw depth is affine in 1/z, so a flat plane has zero second difference: only creases and silhouettes survive.
      float edge(vec2 uv, vec2 px) {
        float c = readDepth(uv);
        float h = readDepth(uv + vec2(px.x, 0.0)) + readDepth(uv - vec2(px.x, 0.0)) - 2.0 * c;
        float v = readDepth(uv + vec2(0.0, px.y)) + readDepth(uv - vec2(0.0, px.y)) - 2.0 * c;
        float z = (cameraNear * cameraFar) / (cameraFar - c * (cameraFar - cameraNear));
        float m = max(abs(h), abs(v)) * z * z * (cameraFar - cameraNear) / (cameraNear * cameraFar);
        return smoothstep(0.10, 0.34, m);
      }
      // A torn star with straight-edged spikes, pulled out along the blow. s scales it.
      float burst(vec2 q, float s) {
        q = vec2(dot(q, uBlowAxis.xy) / uBlowAxis.z, dot(q, vec2(-uBlowAxis.y, uBlowAxis.x)));
        float k = (atan(q.y, q.x) / 6.28318 + 0.5) * uBlowStar.x, n = mod(floor(k), uBlowStar.x), lean = 0.5 + (hash(vec2(n, uBlowSeed)) - 0.5) * 0.7 * uBlowStar.w, f = fract(k);
        float up = f < lean ? f / lean : (1.0 - f) / (1.0 - lean), tip = uBlowStar.z * mix(1.0, 0.5 + 0.8 * hash(vec2(n, uBlowSeed + 3.0)), uBlowStar.w);
        if (uBlowStar.y > uBlowStar.z) up = max(0.0, up - 0.35) / 0.65; // turned inward: a round trap with teeth
        return step(length(q), s / mix(1.0 / uBlowStar.y, 1.0 / tip, up));
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 px = texelSize * uLine;
        vec2 mis = uMisDir * uMis * texelSize;
        vec3 col = inputColor.rgb;
        if (uMis > 0.4) { // plates slip: the violet one way, the pink the other, and bare paper where either pulled away
          vec2 here = plates(col), v = plates(textureLod(inputBuffer, uv + mis, 0.0).rgb), k = plates(textureLod(inputBuffer, uv - mis, 0.0).rgb);
          vec2 slid = vec2(v.x, k.y), on = max(slid - here, 0.0), off = max(here - slid, 0.0);
          float bare = max(off.x, off.y) * (1.0 - max(slid.x, slid.y)), strength = smoothstep(0.4, 3.0, uMis);
          col = mix(col, uPaperCol, bare * 0.8 * strength);
          col = mix(col, col * uPinkCol * 1.15 + uPinkCol * 0.25, on.y * strength);
          col = mix(col, col * uInkCol * 1.6 + uInkCol * 0.6, on.x * 0.85 * strength);
        }
        float e = edge(uv - mis * 0.6, px);
        if (e > 0.0) col = mix(col, uInkCol, e * (0.72 + 0.28 * noise(uv * resolution * 0.035)) * mix(0.42, 0.86, smoothstep(0.6, 0.95, inputColor.a))); // actors and the ground they stand on in full, buildings lightly
        // Speed: the screen edge streaks like a dragged squeegee.
        vec2 p = uv - 0.49999; float rad = length(p * vec2(aspect, 1.0));
        if (uSpeed > 0.001 && rad > 0.78) col = mix(col, uPaperCol, step(0.83, noise(vec2(atan(p.y, p.x) * 42.0, floor(uSeed * 18.0) * 7.3))) * smoothstep(0.78, 1.05, rad) * uSpeed * 0.45);
        // Paper tooth: ink sits unevenly, and the margins are a touch heavier.
        float g = hash(floor(uv * resolution)) - 0.5, soft = noise(uv * resolution * 0.012) - 0.5;
        col *= 1.0 + g * 0.012 + soft * 0.02;
        col *= 1.0 - 0.16 * smoothstep(0.55, 1.05, rad);
        if (uRain > 0.01) { // carved rain: a few slanted cuts, redrawn twelve times a second like a flip book
          float beat = floor(uSeed * 12.0); vec2 q = vec2(uv.x * aspect + uv.y * 0.16, uv.y);
          for (int i = 0; i < 2; i++) {
            float f = float(i), lane = 46.0 + f * 38.0; vec2 c = vec2(floor(q.x * lane), 0.0); float drop = hash(c + beat * 1.7 + f * 31.0);
            float y = fract(q.y * (1.6 + f) + hash(c * 3.1 + f + beat * 0.37) * 7.0), x = abs(fract(q.x * lane) - 0.5) / lane * resolution.y;
            float len = 0.10 + 0.16 * hash(c + 9.0), cut = step(y, len) * step(x, (1.1 - f * 0.35) * uLine * (0.35 + 0.65 * sin(y / len * 3.14159)));
            col = mix(col, uPaperCol, cut * step(1.0 - 0.17 * uRain, drop) * (0.46 - f * 0.14));
          }
        }
        if (uFever > 0.01) { // everyone is after you: hot dots crawl in from the margins and throb
          float d = dotAt(uv * vec2(aspect, 1.0) * 44.0), hot = smoothstep(0.62, 1.12, rad + 0.05 * noise(uv * 5.0 + uSeed * 0.4)) * uFever;
          float w = 62.0 * texelSize.y;
          col = mix(col, col * uPinkCol * 1.25, smoothstep(d - w, d + w, hot * 0.95) * 0.85);
        }
        if (uPunch > 0.003) { // the press comes down: full colour inside a torn star, two fat inks and rays outside
          vec2 q = (uv - uPunchAt) * vec2(aspect, 1.0); float r = length(q) + 1e-4, turn = atan(q.y, q.x) / 6.28318 + 0.5;
          float k = turn * 14.0, tip = abs(fract(k) - 0.5) * 2.0, n = mod(floor(k + 0.5), 14.0);
          float star = uPunchR * mix(0.62, 1.0 + 0.45 * hash(vec2(n, 3.7)), tip * tip);
          float d = dotAt(q * 40.0), w = 57.0 * texelSize.y, tone = 1.0 - grey(col);
          float ink = smoothstep(d - w, d + w, smoothstep(0.22, 0.72, tone) * 1.35 - 0.1);
          float ray = step(0.5, fract(turn * 42.0 + hash(vec2(floor(turn * 42.0), 1.0)) * 0.3)) * step(star * 1.12 + 0.12 * hash(vec2(floor(turn * 42.0), 5.0)), r);
          vec3 two = mix(mix(uPaperCol, uPunchInk, ray * 0.9), mix(uInkCol, uPunchInk * 0.85, ray * 0.8), ink);
          float rim = (1.0 - smoothstep(0.008, 0.0095, abs(r - star))) + (1.0 - smoothstep(0.0, 0.002, abs(r - star - 0.02) - 0.005));
          two = mix(two, uInkCol, clamp(rim, 0.0, 1.0));
          // It lets go dot by dot, from the far corners in.
          float hold = uPunch * 1.55 - 0.3 * r, on = step(star - 0.008, r) * smoothstep(d - 0.06, d + 0.06, hold);
          col = mix(col, two, on);
        }
        if (uBlow > 0.003) { // impact frame: solids only. Ground, buildings, speed lines, a burst with one plate slipped, and the figures on top
          vec2 q = (uv - uBlowAt) * vec2(aspect, 1.0); float r = length(q) + 1e-4, a = inputColor.a, fig = step(a, 0.4), d = dotAt(q * 40.0);
          float k = (atan(q.y, q.x) / 6.28318 + 0.5) * uBlowRay.x, n = floor(k), from = uBlowRay.y * (0.9 + 0.8 * hash(vec2(n, uBlowSeed + 11.0)));
          float line = step(abs(fract(k) - 0.5) * 2.0, uBlowRay.z * (0.35 + 0.65 * hash(vec2(n, uBlowSeed))) * smoothstep(from, from + 0.7, r));
          vec3 art = mix(mix(uBlowInk[0], uBlowInk[1], step(a, 0.8)), uBlowInk[2], line);
          art = mix(art, uBlowInk[4], burst(q - uBlowSlip, 1.05));
          art = mix(art, uBlowInk[3], burst(q, 1.0));
          art = mix(art, uBlowInk[4], step(textureLod(inputBuffer, uv - uBlowSlip * vec2(1.0 / aspect, 1.0) * 0.7, 0.0).a, 0.4));
          float lightPart = max(step(0.72, grey(inputColor.rgb)), step(0.45, e)); // creases are cut out of the solid, as in a lino print
          art = mix(art, mix(uBlowInk[5], uBlowInk[6], lightPart), fig);
          float hold = uBlow >= 1.0 ? 2.0 : uBlow * 1.25 - 0.25 * r; // it lets go dot by dot, from the far corners in
          col = mix(col, art * (1.0 + g * 0.045), smoothstep(d - 0.06, d + 0.06, hold));
        }
        if (uFade > 0.001) { // print wipe: a halftone front runs off the sheet from corner to corner, a pink band at its lip
          vec2 q = vec2(uv.x * aspect, uv.y); float d = dotAt(q * 17.0), diag = (uv.x * 0.62 + (1.0 - uv.y) * 0.38);
          float front = (uFade * 1.62 - diag) * 2.6, w = 24.0 * texelSize.y;
          col = mix(col, uPinkCol, smoothstep(d - w, d + w, front + 0.42));
          col = mix(col, uPaperCol, smoothstep(d - w, d + w, front));
        }
        col = mix(col, uPaperCol, uVeil);
        outputColor = vec4(col, 1.0);
      }`, {
      attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['uMis', new THREE.Uniform(0)], ['uMisDir', new THREE.Uniform(new THREE.Vector2(1, 0.4))],
        ['uLine', new THREE.Uniform(1)], ['uSpeed', new THREE.Uniform(0)], ['uFade', new THREE.Uniform(0)], ['uSeed', new THREE.Uniform(0)],
        ['uPunch', new THREE.Uniform(0)], ['uPunchR', new THREE.Uniform(0.2)], ['uPunchAt', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))], ['uPunchInk', new THREE.Uniform(new THREE.Color(0xff2e74))],
        ['uFever', new THREE.Uniform(0)], ['uRain', new THREE.Uniform(0)], ['uVeil', new THREE.Uniform(0)], ['uPinkCol', new THREE.Uniform(new THREE.Color(0xff2e74))],
        ['uInkCol', new THREE.Uniform(new THREE.Color(0x2a2050))], ['uPaperCol', new THREE.Uniform(new THREE.Color(0xfff1d8))],
        ...Object.entries(blow).map(([k, v]) => [k, v as THREE.Uniform] as [string, THREE.Uniform]),
      ]),
    });
  }
  set(name: 'uMis' | 'uLine' | 'uSpeed' | 'uFade' | 'uSeed' | 'uPunch' | 'uPunchR' | 'uFever' | 'uRain' | 'uVeil', v: number): void { this.uniforms.get(name)!.value = v; }
  get(name: string): number { return this.uniforms.get(name)!.value as number; }
  punchAt(u: number, v: number, ink: number): void { (this.uniforms.get('uPunchAt')!.value as THREE.Vector2).set(u, v); (this.uniforms.get('uPunchInk')!.value as THREE.Color).set(ink); }
  dir(x: number, y: number): void { (this.uniforms.get('uMisDir')!.value as THREE.Vector2).set(x, y); }
}
