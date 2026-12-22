# 06. Technical plan

## Stack

| Area | Choice | Why |
|---|---|---|
| Build | Vite + TypeScript | Instant reloads, zero configuration, deploys anywhere |
| Rendering | three.js | Full control of the loop; no framework between us and the frame |
| Post-processing | pmndrs `postprocessing` | Merges effects into one pass, which matters on integrated graphics |
| Physics | Custom, about 150 lines | A physics engine would fight the drift model and adds an async load |
| UI | DOM and CSS over the canvas | Fast to style; crisp text |
| Audio | WebAudio, synthesised | Nothing to download |
| Saves | `localStorage` | No backend needed |
| AI | Adaption Labs through `/api/ai` | The key stays on the server |
| Hosting | Vercel, at the end | Static build plus one function |

## Module map

```
src/
  main.ts              boot, loading screen, quality tier
  game/
    loop.ts            fixed-step accumulator, render interpolation
    state.ts           run state, heat, score, mode
    input.ts           keyboard (later gamepad, touch), steering ramp
    rng.ts             seedable random (mulberry32)
    config.ts          every tunable number, in one place
  world/
    map.ts             tile grid (45 x 43), zones, roads, ramps, alleys, pickup and drop points
    collide.ts         circle vs tile boxes, circle vs circle
    flow.ts            flow field toward the player (BFS over road tiles)
    traffic.ts         ambient vehicles on lane rails
    props.ts           breakable street furniture
  actors/
    scooter.ts         player handling
    chaser.ts          shared chaser behaviour: delay, turn limit, search, wreck
    dogs.ts            pack flocking + flow field
    cop.ts             pursue + bust ring
    uncle.ts           charge
    rival.ts           intercept + order theft
    director.ts        heat, spawn rules, build-up / peak / relax, specials, strays
    parade.ts          the title's procession, for show only
  play/
    orders.ts          order queue, traits, timers, condition
    upgrades.ts        pick 1 of 3, active and passive effects
    scoring.ts         multiplier, near-miss detection, banking
  render/
    scene.ts           renderer, lights, fog, composer
    camera.ts          follow, look-ahead, zoom, trauma shake
    city.ts            draws the static city up in small slices while loading and drives the few moving parts
    city-stream.ts     hangs the 60 m blocks nearest the rider first, then one per idle frame until the whole town is on the graphics card
    city-districts.ts  harbour, old town, tech park, fair: ground, landmarks, rides, ramps
    models.ts          vehicles and characters from primitives or GLB
    fx.ts              skid marks, particles, hit-stop, slow motion
    toys.ts            prizes worn on the scooter: kite, rangoli tyres, nodding dog, ribbons
  ui/
    hud.ts             order card, heat, earnings, bars, arrows
    live.ts            per-frame writes: flags, bars, running figures, tab places
    callout.ts         meetings, flame words, lost segments, banners, places
    summary.ts         shift summary, reviews, grudges
    menu.ts            title, mode select, settings
  audio/
    audio.ts           engine, skid, siren, buses, who hears what and when
    sfx.ts, takes.ts   every effect in its versions, and the pack they are dealt from
    city.ts            what each district sounds like by day and by night
  ai/
    client.ts          queue, timeout, validation, fallback
    schema.ts          request and response shapes, fixed lists
    fallback.ts        local orders, reviews and grudges
  save/
    store.ts           versioned localStorage blob
api/
  ai.ts                the proxy (added in the AI milestone)
```

`config.ts` holds every number a designer would touch. Nothing tunable is
buried in logic.

`src/` is the source of truth for the module list. Added since this was
written: `render/print.ts` (the look), `render/night.ts` (nightfall),
`render/markers.ts` (ground markers) and `world/street.ts` (furniture, people,
the cow and the train).

## The loop

- Fixed simulation step at **120 Hz**, with an accumulator.
- Frame time is clamped to 0.25 s so a stalled tab cannot explode the
  simulation.
- Rendering interpolates between the previous and current state. That goes for
  limbs, flying furniture, carried umbrellas and the cricket gear too: at uneven
  frame times, anything drawn straight from the last step shakes.
- Hit-stop and slow motion scale the simulation's time, not the renderer's.

## Physics

**Bodies are circles.** The car is two circles. Static world geometry is
axis-aligned boxes from the tile grid.

| Body | Radius |
|---|---|
| Scooter, rival | 0.6 m |
| Dog | 0.4 m |
| Cop bike | 0.7 m |
| Car | 1.1 m, twice |

**Against walls:** find the closest point on the box, push out along the
normal, reflect the normal velocity with restitution 0.3 and keep 85% of the
tangential velocity. Glancing hits scrape; head-on hits punish.

**Against each other:** separate along the centre line by inverse mass, apply
an impulse, and give chasers extra knockback and a 0.4 s stun.

**Never zero a velocity and always push fully out.** Those two rules prevent
getting stuck. At 120 Hz and these speeds, nothing can tunnel.

**Impact strength** (the closing speed) drives everything downstream: scooter
damage, order damage, wreck checks, hit-stop, shake and sound.

## Chaser AI

- **Flow field.** One breadth-first search from the player's tile over
  drivable tiles, rebuilt only when the player changes tile. Its cost depends
  on map size, not on how many chasers read it.
- **Dogs** blend the flow direction with flocking: separation 1.5, cohesion
  1.0, alignment 0.8, neighbours within three tiles.
- **Cop** aims at the player's position 0.6 s ahead, capped.
- **Uncle** seeks the current position with a low turn rate and a high top
  speed.
- **Rival** runs a search to the drop point's tile, then holds the approach.
- All chasers share a 0.15 to 0.3 s reaction delay, a turn-rate limit, a
  1.5 to 2 tile look-ahead for obstacles, and a last-seen search of 3 to 5 s.

## Rendering

```
renderer:    antialias off, stencil off, depth off (the composer handles it),
             powerPreference "high-performance"
pixel ratio: min(devicePixelRatio, 1.5); 1.0 on the low tier
colour:      sRGB output; ACES tone mapping in the composer
camera:      perspective, fov 34, pitch ~57 deg, ~50 m away; turns with the rider so the way ahead is up, eased by a critically damped spring
sun:         #FFF1D6, intensity 2.5, soft shadows, 1536 map (1024 or 768 lower),
             orthographic box fitted to the view, snapped to its own texels
fill:        hemisphere light, sky #BCD7FF, ground #C9A27A, intensity 0.9
fog:         linear, sky-coloured, near 60, far 160
post:        one EffectPass: bloom (mipmap blur, intensity 0.6, threshold 0.9),
             vignette, small saturation and contrast lift, ACES, SMAA
```

### Budgets

| Budget | Target |
|---|---|
| Frame rate | 60 fps on integrated graphics |
| Draw calls | at most 150 (check `renderer.info.render.calls`) |
| Triangles | at most 300,000 |
| Materials | at most 10; ideally one vertex-colour material for the city |
| Particles | at most 500, instanced |
| First load | under 10 MB; aim for under 5 |

### How we stay inside them

- The city is built once from the tile grid into **merged static geometry**
  and a few **instanced meshes** (buildings, palms, props, traffic).
- Skid marks, particles and decals are **pooled** instanced quads.
- `await renderer.compileAsync(scene, camera)` runs behind the loading screen,
  so no shader compiles during the first chase.
- **Automatic quality** (`render/tiers.ts`): averages 1.6 s windows of ordinary
  frames; frames over 0.1 s (loading, hidden tab) are thrown away. Above 19.6 ms
  it steps down: pixel scale 1, 0.85, 0.7, then 0.6 without anti-aliasing, with a
  smaller shadow map. A step that buys less than 7% is undone and the search
  ends, so a 30 Hz display or a busy CPU never costs picture. It never steps up.
- **Shadows:** the box wraps what the camera sees and is locked to its own
  texels. The sun draws a coarse copy of each rig and prop, stored after the full
  one in the same buffer (`render/models-lod.ts`). Ground and walls read the
  shadow at the centre of each halftone dot, so dots are round and never crawl.
- **Shader branches:** no `fwidth` and no plain `texture2D` inside an optional
  effect. Either one makes Direct3D run the branch on every frame; removing them
  took the idle print effects from 3 to 5 ms down to about 1 ms.
- **Warm-up:** `warmUp()` (`render/warm.ts`) draws one of everything behind the loader. Shader programs are asked for as early as their parts exist (`render/rehearse.ts`), so the driver builds them while the city is laid out. The browser's own paint programs are warmed too: `ui/swatches.ts` prints each kind of paint once, all but clear, the ride's behind the loader and the last page's while the menu waits. A new kind of paint in the HUD (a gradient on a tilted box, a shape cut by a tilted window) needs a patch there, or its first use stops a frame for up to 0.2 s.
- **One depth buffer:** the print pass reads the depth the city was drawn with.
  The composer's own copy of it, made every frame, is switched off
  (`Stage.oneDepth()`). With the smoothing reading at mip level 0 and the cloud
  noise coming from a lookup, GPU time in fixed
  views fell by 12 to 18% on the integrated Radeon, with the same picture.
- **Sun materials:** plain, skinned and instanced meshes each have their own
  shadow material (`sunMaterial()`), so three.js never looks a program up in play.
- **Lost GPU or no WebGL 2:** `render/notice.ts` says so in plain words. After a
  lost context the run pauses and the picture comes back by itself.

### Measured, 22 December

Integrated Radeon (Ryzen 9 5900HX), Chrome, 1920x1080, heat forced to 5, other
work running on the machine. `tools/perf.mjs` replays a seeded shift and times
the GPU; `tools/hitch.mjs` plays in real time and lists slow frames. The "after"
column also contains the richer city and interface added the same hour.

| | Before | After |
|---|---|---|
| Triangles, shadows included: median / worst | 321k / 405k | 228k / 259k |
| Draw calls: median / worst | 132 / 163 | 125 / 150 |
| GPU, evening: median | 6.7 ms | 6.0 ms |
| GPU, night: median / worst | not isolated | 7.0 / 10.7 ms |
| Worst script time in one frame, about 40 s of play | 162 ms | 17 ms |
| First load, compressed | 2.1 MB | 1.05 MB |
| Title ready: 10 / 20 Mbit, shaders already cached | 3.4 / 2.6 s | 2.6 / 2.1 s |
| Title ready: first ever visit, local network, cold shaders | not measured | 3.8 s |

After the city doubled, the same replay gave 216k / 252k triangles and 117 / 136
draw calls (median / worst), and a tour of 58 places peaked at 194k and 120. The
city is poured into 72 chunks of 60 m that the camera and the sun cull.

Anti-aliasing is the dearest single pass, about 2 ms. FXAA measured no cheaper.

### Measured after the city grew, 22 December, 16:35

Same machine, with several other jobs on it, so times vary by a factor of two
between runs. Counts are steady.

| | Result |
|---|---|
| Heat 5, night, 900 frames: triangles, median / worst | 191k / 207k |
| Heat 5, night, 900 frames: draw calls, median / worst | 119 / 129 |
| Heaviest of eight districts standing still, night | 143k triangles, 80 calls |
| GPU, night, 1080p, busy machine: median | 10 to 12 ms (before and after alike) |
| Script per frame, 40 s of real play, before these changes: p50 / p99 | 2.9 / 5.5 ms |
| Simulation alone | about 0.2 ms a frame, 11 to 14 ms per second |
| Ten restarts: heap | 55.4 to 57.6 MB |
| Ten restarts: geometries / programs | no growth, 222 / 65 |
| Ten restarts: textures | 83 to 153, slowing; one small bone texture per pooled rig |
| First load, compressed: script + style + models | 491 + 24 + 591 kB, plus fonts |

- **Far bodies leave the scene** (`render/views.ts`). A hidden rig still has every
  bone walked by three.js, so distant and pooled rigs are detached.
- **The ground has its own material.** Sharing one with instanced props made
  three.js look its program up again twice a frame.
- **Walls are a flat array** (`world/map.ts`) and the rider only tests furniture
  within 9 m. `tools/sim.bench.ts` prints a fingerprint that shows the ride did
  not change.
- **Balance**, 48 simulated runs each: regular shift median 146 s; first shift
  10 failed orders in 48 runs, against 16 in 24 before.

Tools: `perf.mjs` (GPU and counts), `hitch.mjs` (slow frames and what grew in
them), `boot.mjs` (load, by shader), `profile.mjs` (script by function),
`leak.mjs` (restarts), `tour.mjs` (districts).

## Assets

- Version one is built entirely **from primitives in code**. It must already
  look intentional through palette, light and fog.
- Blender-made or CC0 models replace primitives one at a time, as GLB with
  meshopt compression.
- Blender export checklist: 1 unit = 1 m; transforms applied; +Y up; origin at
  the base centre; one shared material with vertex colours; no unapplied
  modifiers; hidden faces removed.
- Kenney's City Kits are listed as CC0 and are the first place to look.
  Confirm the licence in the download before adding anything, and record it in
  `CREDITS.md`.

## Saves

One key, one JSON blob, with a version number and a migration function. Reads
are wrapped so a corrupt or missing save starts fresh instead of crashing.

## The AI client

- A small queue: one request in flight per kind.
- `AbortController` timeout of 12 s on the client; the proxy has its own.
- Responses are validated against the fixed lists in `ai/schema.ts`. Invalid
  parts are replaced from `ai/fallback.ts`, piece by piece.
- Results carry a `source` of `live` or `offline`, which the UI shows.

## Hosting (final stage only)

- Vercel detects Vite and serves `dist/`.
- `api/ai.ts` is the single function. The key is a non-`VITE_` environment
  variable, so it cannot reach the bundle.
- Set the function's maximum duration explicitly and keep the upstream timeout
  below it.
- Add the custom domain last, then test the live URL end to end in a private
  window.

## Testing

There is no time for a full suite. Two things are worth the minutes:

1. Unit tests for pure logic that is easy to get subtly wrong: the scooter
   step, collision push-out, multiplier banking and AI response validation.
2. A manual smoke list before every merge: start, steer, drift, crash, get
   chased, deliver, pick an upgrade, end a run, restart, and check the console
   is clean.

## Risks

| Risk | Mitigation |
|---|---|
| Handling does not feel good | It is the first thing built and the only thing tuned for the first 40 minutes |
| Chasers get stuck on corners | Flow field plus look-ahead; a stuck timer that re-routes or wrecks them |
| The AI is slow or down on judging day | Fallbacks everywhere, labelled; the game never waits |
| Frame rate on a judge's laptop | Automatic quality tiers; test on integrated graphics before recording |
| Running out of time for looks | Primitives must look good by themselves under the palette and light |
| The key leaks | Server-side only; `.env.local` is ignored by git; check the built bundle for the key before deploying |
