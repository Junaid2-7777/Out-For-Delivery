# 04. Visual and audio direction

## The one-line direction

**A golden-hour miniature city, in a strict palette, where the only loud
colour is yours.**

References for the feel: art of rally and Absolute Drift (flat colour, calm
shapes), Pako (camera and chaos), Bruno Simon's portfolio (toy scale, baked
softness), Mini Motorways and Townscaper (palette discipline).

We are not attempting photorealism. A cohesive, authored look reads as premium
and is achievable in an afternoon; realism is neither.

## Principles

1. **One light, one mood.** A low, warm sun with long soft shadows. Shadows
   are tinted violet, never black.
2. **Strict palette.** About twelve colours. Every surface uses flat or vertex
   colour, with no textures except signs.
3. **Pink means you.** Sijjy pink appears only on the player, the Sijjy store,
   the target ring and the route arrow. The eye finds the objective without
   being told.
4. **Shape tells you what it is.** Each chaser has its own silhouette and its
   own sound, so colour is never the only cue.
5. **Indian by detail, not by pattern.** A few true touches, placed sparingly.
   No truck-art borders on everything.
6. **Rest the eye.** Low-saturation ground and buildings. Saturated colour is
   reserved for things that move or matter.

## Palette

| Role | Colour | Hex |
|---|---|---|
| Sijjy pink (player, objective) | hot pink | `#FF3D7F` |
| Sijjy cream (bag, UI panels) | cream | `#FFF4E0` |
| Ink (UI text, outlines) | deep violet-black | `#1E1B2E` |
| Asphalt | warm slate | `#3A3848` |
| Road paint | bone | `#F2E9D8` |
| Dust, maidan, pavements | sand | `#D9B98A` |
| Building 1 | peach | `#F4B393` |
| Building 2 | mint | `#A8D5BA` |
| Building 3 | sky | `#9CC5E8` |
| Building 4 | mustard | `#E8C15A` |
| Roofs | terracotta | `#C8644A` |
| Foliage | deep green | `#4E9A6B` |
| Shadow tint | violet | `#2B2A4A` |
| Rival (Fatafat) | yellow | `#FFD23F` |
| Cop | khaki with a blue beacon | `#B7A57A`, `#3D7BFF` |
| Uncle's car | off-white | `#F5F5F0` |
| Dogs | tan | `#C9925A` |
| Danger, hits | signal red | `#E5383B` |

Sky and fog share one warm colour, around `#F6C9A0`, so the edge of the world
melts away instead of ending.

## Camera

- Perspective, narrow field of view (35 degrees), pitched about 55 degrees
  down, roughly 40 m from the player. The narrow lens is what gives the
  miniature look.
- Follows with exponential smoothing, looks ahead along the velocity by about
  a third of a second, and pulls 20% toward the nearest chaser so threats
  behind you stay in frame.
- Pulls back slightly with speed and when a chaser is within 15 m.
- Shake uses the trauma model: shake strength is trauma squared, and trauma
  decays over time. Small hits nudge; rams jolt.
- The player sits a little below screen centre, so there is more road ahead
  than behind.

## Light and post-processing

| Element | Setting |
|---|---|
| Sun | One directional light, warm (`#FFF1D6`), low angle, soft shadows. Its shadow box follows the player |
| Fill | A hemisphere light: cool sky, warm ground |
| Fog | Linear, matched to the sky colour |
| Bloom | Gentle, on emissive things only: beacons, headlights, signs, the target ring |
| Vignette | Subtle |
| Grade | A small lift in saturation and contrast, ACES tone mapping |
| Edge blur | A cheap blur at the top and bottom screen edges for a tilt-shift feel. Menu and photo moments only if it hurts play |
| Anti-aliasing | SMAA |

No real depth of field, no volumetrics, no screen-space reflections. They cost
too much on integrated graphics for what they add here.

## The world

- **Buildings:** two to four storeys, flat pastel walls, terracotta or flat
  concrete roofs with water tanks. A few have shop shutters and awnings.
- **Roads:** warm slate with bone-coloured paint, speed breakers painted in
  stripes, a signal at the junction, a few potholes.
- **Green:** coconut palms and one large banyan in the maidan. Palms give the
  skyline a shape and hint at a coastal town without a single extra motif.
- **Street life:** a chai stall, a fruit cart, plastic chairs, crates, an
  auto-rickshaw stand, a cow that will not move.
- **Signs:** short and legible, mostly English with the odd word in another
  script. Invented shop names only.

## Characters and vehicles

Top-down and small, so everything is built from a few chunky shapes.

| Thing | Read at a glance by |
|---|---|
| **You** | Pink scooter, cream delivery box on the back, helmet |
| **Dogs** | Low tan wedge, curled tail, ears. They bob as they run |
| **Cop** | Khaki rider, white helmet, a blinking blue beacon |
| **Uncle** | A boxy off-white hatchback, headlights always on |
| **Rival** | Yellow scooter, yellow box |
| **Traffic** | Muted colours: grey, navy, olive. Autos are the one warm exception |

Animation is procedural: lean into turns, bob on legs, wheel spin, squash on
impact, spin-out when wrecked. No rigs and no keyframes.

## Effects, in order of payoff

1. **Skid marks** that stay on the road for the whole run. They are the
   record of what just happened.
2. **Dust** on the maidan and smoke from drifting tyres.
3. **Sparks** when you scrape a wall or a car.
4. **Hit-stop:** a 70 ms freeze on heavy impacts.
5. **Wreck spin-outs** with a puff of smoke and flying crates.
6. **Near-miss flash:** a quarter-second of slow motion and a pop-up.
7. **Biscuits and oil** as small readable decals.
8. **Speed lines** at the screen edge under nitro.

## Interface

The HUD looks like the Sijjy rider app, floating over the game.

| Where | What |
|---|---|
| Top left | The order card: customer, dish, trait chips, a countdown ring |
| Top centre | Heat, as five flame pips |
| Top right | Earnings, with the multiplier beside the scooter itself |
| Bottom left | Scooter condition (three segments) and order condition (a bar) |
| Bottom right | The held upgrade and its key |
| Screen edges | Arrows for the target and for off-screen chasers |

- Panels are cream with ink text and large rounded corners. Pink is used for
  the single most important thing on screen.
- Type: a rounded display face for the brand and headings (Baloo 2 is a good
  fit), a clean sans for everything else, tabular figures for timers.
- The shift summary is a receipt. Reviews appear as app review cards with
  stars.
- The title screen is the live game: the camera drifts over the city while
  traffic runs, with the logo and "Press any key".

## Night Shift

A second look from the same assets: swap the sun for moonlight, raise emissive
strength on signs, lamps and headlights, add headlight cones, darken the fog.
Bloom does most of the work. It ships as a mode only after the day look is
finished.

## Audio

Synthesised with WebAudio, so there are no files to load.

| Sound | How |
|---|---|
| Engine | Two detuned sawtooth oscillators through a low-pass filter; pitch and cutoff follow speed |
| Skid | Filtered noise, volume tied to sideways speed |
| Impacts | A short low thump plus noise, scaled by impact speed |
| Horn | Two tones, slightly out of tune |
| Dogs | Short pitched noise bursts, panned by position |
| Cop | A whistle, then a two-tone siren that gets louder as he closes |
| Delivery | A bright two-note chime |
| Interface | Soft blips |

The audio context is resumed on the first key press, which browsers require.
Music is a stretch goal; engine, skid and siren already carry the mood.

## Asset list for the first good-looking build

| Asset | Source |
|---|---|
| Scooter and rider, two colourways | Built in Blender, or from primitives in code |
| Dog | Primitives in code, then Blender |
| Cop bike, hatchback, auto-rickshaw, bus, generic car | Primitives first; a CC0 kit if time allows |
| Road, pavement and junction tiles | Code |
| Six building variants | Code, from boxes with colour and roof variations |
| Palm, banyan, stalls, crates, cones, chairs, drums, cow | Code or Blender |
| Sijjy and Fatafat logos | Hand-made SVG |

Everything shares one material with vertex colours, so the whole city batches
into very few draw calls.
