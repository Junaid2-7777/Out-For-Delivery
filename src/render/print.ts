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
const ROSETTE = [[0.18, 0.1], [-0.19, 0.12], [0.02, -0.24], [0.62, -0.1], [0.36, 0.56], [-0.4, 0.6], [-0.66, -0.12], [-0.22, -0.68], [0.42, -0.58]];
{
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, a = src.indexOf('float phi = interleavedGradientNoise'), b = src.indexOf(') * 0.2;', a);
  if (a > 0 && b > a) THREE.ShaderChunk.shadowmap_pars_fragment = `vec3 shadowShift = vec3(0.0); float shadowEdge = 0.0;\n${src.slice(0, a)}shadowCoord.xyz += shadowShift; shadow = (
    ${ROSETTE.map(([x, y]) => `texture( shadowMap, vec3( shadowCoord.xy + vec2( ${x.toFixed(2)}, ${y.toFixed(2)} ) * radius, shadowCoord.z ) )`).join(' +\n    ')}
  ) * ${(1 / ROSETTE.length).toFixed(6)}; shadowEdge = step(0.001, shadow) * step(shadow, 0.999);${src.slice(b + 8)}`;
}

/** Uniforms shared by every print material. main.ts updates them once a frame. */
export const PRINT = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uCamPos: { value: new THREE.Vector3(0, 50, 30) },
  /** multiplied over a colour where the shadow ink is laid */
  uShade: { value: new THREE.Color(0.47, 0.36, 0.72) },
  uLit: { value: new THREE.Color(1.0, 0.985, 0.95) },
  uDot: { value: 0.4 },
  uCut: { value: 1 },
  /** 0 evening, 1 night */
  uNight: { value: 0 },
  /** street-lamp pools, one texel per metre, and the box they cover: west, north, 1 / width, 1 / depth */
  uLampBox: { value: new THREE.Vector4(-160, -160, 1 / 320, 1 / 320) },
  uLamps: { value: null as THREE.Texture | null },
  /** moving lights: x, z, heading, kind (0 off, 1 headlight cone, 2 blue beacon, 3 red beacon) */
  uLights: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
};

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
        uniform vec3 uShade, uLit, uPlayer, uCamPos; uniform float uDot, uCut, uTime, uNight;
        uniform sampler2D uLamps; uniform vec4 uLampBox; uniform vec4 uLights[8];
        const mat2 DOT_TURN = mat2(0.866, -0.5, 0.5, 0.866);
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
        #endif
        float dotField(vec2 p, float pitch) {
          p = DOT_TURN * p / pitch;
          vec2 q = fract(p) - 0.5;
          return length(q) * 1.4142;
        }
        // Night: how much lamp ink reaches a point (rgb tint, a amount).
        vec4 nightLight(vec3 p) {
          float amt = texture2D(uLamps, (p.xz - uLampBox.xy) * uLampBox.zw).r * (1.0 - smoothstep(2.0, 9.0, p.y));
          vec3 tint = vec3(1.42, 1.06, 0.62);
          for (int i = 0; i < 8; i++) {
            vec4 l = uLights[i];
            if (l.w < 0.5) break; // packed: the first empty slot ends the list
            vec2 d = p.xz - l.xy; float r = length(d);
            if (r > 24.0) continue;
            if (l.w < 1.5) {
              float c = dot(d / max(r, 0.001), vec2(sin(l.z), cos(l.z)));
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
          float hole = (1.0 - smoothstep(3.2, 7.5, off)) * step(along, L - 0.8);
          if (hole > 0.02) {
            vec2 g = fract(mat2(0.866, -0.5, 0.5, 0.866) * gl_FragCoord.xy / 7.0) - 0.5;
            if (hole > 0.93 || length(g) * 1.4142 < hole * 1.08) discard;
          }
        }` : ''}`)
      .replace('#include <lights_fragment_begin>', `${dots ? `
        vec3 fn = normalize(cross(dFdx(vPw), dFdy(vPw))), an = abs(fn);
        vec2 uvw = an.y > 0.6 ? vPw.xz : (an.x > an.z ? vPw.zy : vPw.xy);
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          // From here to the centre of this dot, staying on the surface.
          vec2 dq = -0.8 * uDot * (fract(DOT_TURN * uvw / uDot) - 0.5) * DOT_TURN; vec3 hop;
          if (an.y > 0.6) hop = vec3(dq.x, -(fn.x * dq.x + fn.z * dq.y) / fn.y, dq.y);
          else if (an.x > an.z) hop = vec3(-(fn.z * dq.x + fn.y * dq.y) / fn.x, dq.y, dq.x);
          else hop = vec3(dq, -(fn.x * dq.x + fn.y * dq.y) / fn.z);
          shadowShift = (directionalShadowMatrix[0] * vec4(hop, 0.0)).xyz;
        #endif` : ''}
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
        // Edges and glancing faces break into dots; solid shadow keeps a faint paper sparkle.
        // On a shadow's edge the dots stay just short of touching, so they read as dots and not as tiles.
        float grow = ink * 1.26 - 0.07;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          grow = mix(grow, ink * 1.02, shadowEdge);
        #endif
        float cover = smoothstep(d - aa, d + aa, grow);
        ink = mix(mix(cover, 1.0, step(0.999, ink)) * (ink > 0.9 ? mix(0.80, 1.0, smoothstep(0.34 - aa, 0.34 + aa, d)) : 1.0), ink * 0.96, blur);
        ` : `ink = smoothstep(0.35, 0.65, ink);`}
        vec3 day = mix(uLit, uShade, ink);
        if (uNight > 0.001) {
          // First a short magenta dusk over everything, then the violet comes down dot by dot.
          float nite = smoothstep(0.34, 1.0, uNight), dusk = smoothstep(0.0, 0.3, uNight) * (1.0 - smoothstep(0.42, 0.95, uNight));
          day *= mix(vec3(1.0), mix(vec3(1.14, 0.76, 0.74), vec3(1.05, 0.62, 0.92), ink), dusk);
          vec4 nl = nightLight(vPw);
          ${dots ? `
          // Darkness is one more ink pulled over the sheet; the lamps are where the screen was masked off.
          float glow = smoothstep(d - aa, d + aa, nl.a * 1.24 - 0.05); glow = mix(glow, nl.a, blur);
          float fall = smoothstep(d - aa, d + aa, nite * 1.42 - 0.16); fall = mix(fall, nite, blur);` : `
          float glow = smoothstep(0.32, 0.55, nl.a); float fall = nite;`}
          vec3 dark = vec3(0.22, 0.2, 0.54) * mix(1.0, 0.72, ink);
          ${dots ? `// Overprint: the violet swallows part of the colour below it, and lamplight tints the ground gold.
          vec3 dc = max(diffuseColor.rgb, vec3(0.03)); float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
          dark = mix(dark, vec3(0.20, 0.15, 0.56) * lum / dc * mix(1.0, 0.72, ink), 0.5);
          nl.rgb = mix(nl.rgb, nl.rgb * vec3(1.22, 1.04, 0.9) * (0.22 + 0.5 * lum) / dc, 0.75);` : ''}
          day = mix(day, mix(dark, nl.rgb * mix(1.0, 0.86, ink), glow), fall);
        }
        outgoingLight = diffuseColor.rgb * day + totalEmissiveRadiance;
        #include <opaque_fragment>`);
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
  constructor() {
    super('PrintEffect', /* glsl */ `
      uniform float uMis, uFlash, uLine, uSpeed, uFade, uSeed; uniform vec3 uInkCol, uPaperCol; uniform vec2 uMisDir;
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
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 px = texelSize * uLine;
        vec2 mis = uMisDir * uMis * texelSize;
        vec3 col = inputColor.rgb;
        if (uMis > 0.4) { // plates slip: warm inks one way, cool inks the other
          col.r = texture2D(inputBuffer, uv + mis).r;
          col.b = texture2D(inputBuffer, uv - mis).b;
        }
        float e = edge(uv - mis * 0.6, px);
        float wob = 0.72 + 0.28 * noise(uv * resolution * 0.035);
        col = mix(col, uInkCol, e * wob * 0.86);
        // Speed: the screen edge streaks like a dragged squeegee.
        vec2 p = uv - 0.49999; float ang = atan(p.y, p.x); float rad = length(p * vec2(aspect, 1.0));
        float streak = step(0.83, noise(vec2(ang * 42.0, floor(uSeed * 18.0) * 7.3))) * smoothstep(0.62, 0.95, rad);
        col = mix(col, uPaperCol, streak * uSpeed * 0.75);
        // Paper tooth: ink sits unevenly, and the margins are a touch heavier.
        float g = hash(floor(uv * resolution)) - 0.5, soft = noise(uv * resolution * 0.012) - 0.5;
        col *= 1.0 + g * 0.045 + soft * 0.05;
        col *= 1.0 - 0.16 * smoothstep(0.55, 1.05, rad);
        if (uFlash > 0.01) { // two-ink impact frame
          float l = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(col, mix(uInkCol, uPaperCol, smoothstep(0.16, 0.2, l)), uFlash);
        }
        col = mix(col, uPaperCol, uFade);
        outputColor = vec4(col, inputColor.a);
      }`, {
      attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['uMis', new THREE.Uniform(0)], ['uMisDir', new THREE.Uniform(new THREE.Vector2(1, 0.4))], ['uFlash', new THREE.Uniform(0)],
        ['uLine', new THREE.Uniform(1)], ['uSpeed', new THREE.Uniform(0)], ['uFade', new THREE.Uniform(0)], ['uSeed', new THREE.Uniform(0)],
        ['uInkCol', new THREE.Uniform(new THREE.Color(0x2a2050))], ['uPaperCol', new THREE.Uniform(new THREE.Color(0xfff1d8))],
      ]),
    });
  }
  set(name: 'uMis' | 'uFlash' | 'uLine' | 'uSpeed' | 'uFade' | 'uSeed', v: number): void { this.uniforms.get(name)!.value = v; }
  get(name: string): number { return this.uniforms.get(name)!.value as number; }
  dir(x: number, y: number): void { (this.uniforms.get('uMisDir')!.value as THREE.Vector2).set(x, y); }
}
