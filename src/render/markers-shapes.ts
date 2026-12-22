/** Ground marks for the player. p runs -1..1, vSize is the half size in metres, vT and vRim carry parameters. */
export const M = { target: 0, chevron: 1, bust: 2, lane: 3, wake: 4, pin: 5, hoop: 6, pickArrow: 7 } as const;

/** Where each round mark has nothing to print; see MarkOpts.hole. */
export const MARKER_HOLE = /* glsl */ `
  if (id == 6) return max(0.0, 1.0 - 0.45 / size);
  if (id == 4) return 0.92 - 0.5 / size;
  if (id == 2) return 0.86 - 0.55 / size;
  return id == 0 ? 0.0 : -1.0;`;

export const MARKER_SHAPES = /* glsl */ `
void draw(int id, vec2 p, out vec3 col, out float a) {
  float r = length(p), m = r * vSize.x, TAU = 6.2831853;
  float cw = fract(atan(p.x, p.y) / TAU + 1.0); // 0 at the top of the mark
  col = vInk; a = 0.0;
  if (id == 0) { // vRim.r time left, vRim.g cash fill, vRim.b appear, vT hurry; quad is 1.3x the radius
    float R = vSize.x / 1.3 * vRim.b, on = step(cw, vRim.r), beat = 0.12 * sin(uTime * (6.0 + vT * 10.0));
    float band = abs(m - R + 0.45) - 0.45;
    float solid = cov(band) * on, spent = cov(abs(m - R + 0.45) - 0.09) * (1.0 - on);
    float key = cov(abs(m - R - 0.06) - 0.07);
    float ang = fract(cw * 16.0 + uTime * 0.35);
    float dash = cov(abs(m - R - 0.85 - beat) - 0.17) * cov(abs(ang - 0.5) - 0.29);
    dash *= smoothstep(0.0, 0.4, vT); // the outer dashes only march once time is short
    float tone = 0.2 * cov(m - R + 0.95); // one flat tint, so the road stays readable
    float fill = cov(m - (R - 1.1) * sqrt(vRim.g)) * step(0.001, vRim.g);
    a = max(max(solid, spent), max(max(dash, key), max(tone, fill)));
    col = mix(vInk, INK, key * (1.0 - solid)); 
  } else if (id == 1) { // route chevron with a slipped paper plate
    float d = max(abs(p.y + abs(p.x) * 0.72 - 0.22) - 0.30, abs(p.x) - 0.92);
    vec2 o = p + vec2(0.07, 0.10); float e = max(abs(o.y + abs(o.x) * 0.72 - 0.22) - 0.32, abs(o.x) - 0.94);
    float x = cov(d); col = mix(PAPER, vInk, x); a = max(x, cov(e) * 0.85) * vT;
  } else if (id == 2) { // bust ring: vT fill
    float w = abs(m - vSize.x * 0.86), on = step(cw, vT);
    float solid = cov(w - 0.28) * on, thin = cov(w - 0.06), tk = cov(abs(m - vSize.x * 0.96) - 0.07) * step(0.5, fract(cw * 24.0 + uTime * 0.8));
    float back = cov(w - 0.38) * on;
    a = max(max(solid, back), max(thin, tk)); col = mix(vInk, PAPER, back * (1.0 - solid));
  } else if (id == 3) { // charge lane: marching red bars, vT 0..1
    float y = p.y * vSize.y, x = abs(p.x) * vSize.x, bar = step(0.5, fract((y + x * 0.9) / 2.2 - uTime * 2.6));
    float rail = cov(abs(x - vSize.x + 0.16) - 0.12), end = 1.0 - smoothstep(0.35, 1.0, p.y * 0.5 + 0.5);
    float dry = step(ns(vec2(p.x * 5.0, y * 0.8)) * 0.6, end);
    a = max(rail, bar * 0.72 * cov(x - vSize.x + 0.42)) * dry * vT;
  } else if (id == 4) { // sleeping dogs: dashes with toe pads every third
    float k = 15.0, u = cw * k + uTime * 0.12, c = fract(u) - 0.5; float y = m - vSize.x * 0.92, x = c * TAU * vSize.x * 0.92 / k;
    float d = length(vec2(x, y + 0.12) * vec2(0.85, 1.1)) - 0.26;
    d = min(d, length(vec2(abs(x) - 0.30, y - 0.10)) - 0.11); d = min(d, length(vec2(abs(x) - 0.12, y - 0.30)) - 0.12);
    float ln = max(abs(y) - 0.05, abs(c) - 0.36);
    a = (mod(floor(u), 3.0) < 0.5 ? cov(d) : cov(ln)) * vT;
  } else if (id == 5) { // the pin: paper rim, pink body, paper eye
    vec2 q = p - vec2(0.0, 0.30); float d = length(q) - 0.56; vec2 t = p - vec2(0.0, -0.92);
    float cone = max(dot(vec2(abs(t.x), t.y), normalize(vec2(1.0, -0.47))), t.y - 1.05); d = min(d, cone);
    a = cov(d - 0.07); col = mix(PAPER, vInk, cov(d + 0.02)); 
    col = mix(col, vInk * vec3(0.55, 0.36, 0.75), cov(d + 0.02) * cov(-(length(p - vec2(-0.14, 0.42)) - 0.58)));
    col = mix(col, PAPER, cov(length(q) - 0.27)); col = mix(col, INK, cov(length(q) - 0.12) * vT);
  } else { // stacked hoop
    a = cov(abs(m - vSize.x + 0.14) - 0.12) * vT;
  }
}`;
