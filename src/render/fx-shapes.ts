/** The effects' shape sheet. Ids are shared by fx.ts. p runs -1..1 across the mark, vT is its age 0..1. */
export const S = { puff: 0, star: 1, dash: 2, ring: 3, splat: 4, jaws: 5, slip: 6, shard: 7, flame: 8, oil: 9, paw: 10, rays: 11, plate: 12, aloft: 13 } as const;

/** Where each round mark has nothing to print; see MarkOpts.hole. */
export const FX_HOLE = /* glsl */ `
  if (id == 3) return max(0.0, 0.95 - 2.0 * (min(0.24, 0.55 / size) * (1.0 - t) + 0.012) - 0.04 - 0.1 / size);
  if (id == 11) return 0.33 + 0.6 * min(t, 1.0);
  return id == 4 || id == 9 || id == 12 ? 0.0 : -1.0;`;

export const FX_SHAPES = /* glsl */ `
void draw(int id, vec2 p, out vec3 col, out float a) {
  float r = length(p), an = atan(p.y, p.x), sd = vSeed * 40.0;
  col = vInk; a = 0.0;
  if (id == 0) { // cloud puff: scalloped paper, shaded underside, ink rim, opens into a ring as it dies
    float edge = 0.80 + 0.10 * abs(sin(an * 2.5 + sd)) + 0.05 * sin(an * 3.0 + sd * 1.7);
    float d = r - edge, hole = smoothstep(0.55, 1.0, vT) * 1.02;
    vec2 hp = p - vec2(0.12, 0.10) * (1.0 - hole);
    a = cov(d) * (1.0 - cov(length(hp) - hole * edge));
    float w = clamp(0.05 / max(vSize.x, 0.2), 0.05, 0.16);
    col = mix(vInk, vRim, cov(-(length(p + vec2(0.20, -0.22)) - 0.80)) * 0.45);
    col = mix(col, vRim, max(cov(-(d + w)), hole > 0.02 ? cov(length(hp) - hole * edge - w) : 0.0));
  } else if (id == 1) { // comic burst: three plates, uneven spikes
    float k = 11.0, u = an / 6.2832 * k + sd, c = floor(u);
    float len = 0.62 + 0.36 * h1(mod(c, k) + floor(sd));
    float sp = mix(0.40, len, pow(1.0 - tri(u + 0.5), 1.25));
    float grow = 1.0 - 0.4 * pow(1.0 - min(1.0, vT * 6.0), 2.0), gone = smoothstep(0.55, 1.0, vT);
    float d = r - sp * grow;
    a = cov(d) * (1.0 - cov(r - gone * 0.95));
    col = vRim;
    col = mix(col, PAPER, cov(d + 0.09)); col = mix(col, vInk, cov(r - sp * grow * 0.62 + 0.03));
    col = mix(col, PAPER, cov(r - sp * grow * 0.34 + 0.02));
  } else if (id == 2) { // brush dash, fat head, dry tail
    float y = p.y * 0.5 + 0.5, w = pow(y, 0.7) * (1.0 - smoothstep(0.86, 1.0, y) * 0.8);
    float dry = step(ns(vec2(p.x * 5.0 + sd, y * 3.0)), y * 1.6 + 0.15);
    a = cov(abs(p.x) - w * (1.0 - vT * vT)) * dry;
  } else if (id == 3) { // shock ring that thins and breaks up
    float th = min(0.24, 0.55 / vSize.x) * (1.0 - vT) + 0.012, br = ns(vec2(an * 5.0 + sd, 2.0));
    a = cov(abs(r - 0.95 + th) - th) * step(vT * 1.15 - 0.2, br);
  } else if (id == 4) { // ink splat with thrown drops
    float lobes = 0.44 + 0.20 * ns(vec2(cos(an), sin(an)) * 2.6 + sd) + 0.15 * pow(max(0.0, sin(an * 4.0 + sd)), 6.0) + 0.11 * pow(max(0.0, sin(an * 7.0 - sd)), 12.0);
    float d = r - lobes;
    for (int i = 0; i < 7; i++) { float f = float(i), q = f * 0.8976 + h1(f + sd) * 0.8; float rr = 0.70 + 0.22 * h1(f * 3.1 + sd);
      d = min(d, length(p - vec2(cos(q), sin(q)) * rr) - 0.03 - 0.055 * h1(f * 7.7 + sd)); }
    a = cov(d) * 0.88 * (1.0 - smoothstep(0.85, 1.0, vT));
  } else if (id == 5) { // jaws snapping shut
    float open = 0.55 * pow(1.0 - min(1.0, vT * 5.0), 2.0), y = abs(p.y) - open, bend = 0.35 - 0.30 * p.x * p.x;
    float teeth = 0.24 * tri(p.x * 2.5 + 0.25 + (p.y > 0.0 ? 0.5 : 0.0));
    float d = max(max(teeth - y + 0.01, y - bend - 0.12), abs(p.x) - 0.92);
    a = cov(d) * (1.0 - step(0.75, vT) * step(0.5, fract(vT * 24.0)));
    col = mix(vRim, vInk, cov(d + 0.07));
  } else if (id == 6) { // a paper slip with two printed lines
    vec2 q = abs(p); a = cov(max(q.x, q.y) - 0.96);
    float ln = step(abs(p.y - 0.32), 0.11) * step(q.x, 0.6) + step(abs(p.y + 0.18), 0.09) * step(p.x, 0.25) * step(-0.6, p.x);
    col = mix(vInk, vRim, max(cov(-(max(q.x, q.y) - 0.80)), ln));
  } else if (id == 7) { // splinter
    float d = max(p.y - 0.9 + 2.2 * abs(p.x + 0.15), -p.y - 0.7 + 0.5 * p.x);
    a = cov(d); col = mix(vRim, vInk, cov(d + 0.22));
  } else if (id == 8) { // flat nitro flame, three nested tongues
    float y = p.y * 0.5 + 0.5, wob = 0.12 * sin(y * 9.0 - uTime * 40.0 + sd) * (1.0 - y);
    float w = sin(pow(y, 0.62) * 3.1416) * (1.0 - vT * 0.7), x = abs(p.x + wob);
    a = cov(x - w * 0.92); col = mix(vRim, vInk, cov(x - w * 0.62)); col = mix(col, PAPER, cov(x - w * 0.30 + (1.0 - y) * 0.16));
  } else if (id == 9) { // oil: flat blob, one highlight
    float e = 0.80 + 0.07 * sin(an * 3.0 + sd) + 0.05 * sin(an * 5.0 - sd * 1.3) + 0.03 * sin(an * 2.0 + sd * 2.1), fade = vT;
    float d = r - e * fade; a = cov(d) * 0.94;
    float hi = max(abs(length(p - vec2(0.05, -0.02)) - 0.50 * fade) - 0.055, dot(normalize(p + 1e-4), normalize(vec2(-0.7, 0.7))) * -1.0 + 0.72);
    col = mix(vInk, vRim, cov(hi)); col = mix(col, vRim, cov(length(p - vec2(0.16, 0.46) * fade) - 0.06) );
  } else if (id == 10) { // paw print
    float d = length((p - vec2(0.0, -0.28)) * vec2(0.9, 1.15)) - 0.42;
    d = min(d, length(p - vec2(-0.55, 0.22)) - 0.19); d = min(d, length(p - vec2(-0.2, 0.62)) - 0.21);
    d = min(d, length(p - vec2(0.2, 0.62)) - 0.21); d = min(d, length(p - vec2(0.55, 0.22)) - 0.19);
    a = cov(d) * 0.55 * (1.0 - smoothstep(0.7, 1.0, vT));
  } else if (id == 12) { // a faint flat tint under an actor, no dots and no edge line: it lifts the actor off the road and nothing more. vT is its strength
    a = cov(r - 0.94) * vT; col = vInk;
  } else if (id == 13) { // what an airborne scooter leaves on the ground: a stretched ink shape that opens into dots the higher it goes. vT is height 0..1
    float m = length(p * vec2(1.0, 1.0 + 0.25 * p.y)), d = dots(vW.xz, 0.34), aa = max(fwidth(d), 0.02), tone = 1.0 - smoothstep(0.45, 1.0, m);
    a = smoothstep(d - aa, d + aa, tone * mix(1.7, 1.12, vT) - 0.05) * 0.9;
  } else { // radial action lines
    float k = 18.0, u = an / 6.2832 * k + sd, in0 = 0.35 + 0.6 * vT + 0.2 * h1(floor(mod(u, k)));
    a = cov((tri(u + 0.5)) - 0.34 * smoothstep(0.0, 0.8, r - in0 + 0.1) ) * step(in0, r) * cov(r - 0.98);
  }
}`;
