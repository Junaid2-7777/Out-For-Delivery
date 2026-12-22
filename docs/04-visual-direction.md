# 04. Visual and audio direction

## The one-line direction

**A city that was screen-printed, and then came alive.**

Every frame should look like a poster pulled from a silkscreen: few inks, flat
colour, shadows laid down as a second violet ink that breaks into halftone
dots, thin ink key-lines, warm paper showing through. Hit something hard and
the ink plates slip out of register. Nobody mistakes a screenshot of it for
another low-poly game.

It is ours, not a filter: the dots are anchored to the world and not to the
screen, the UI is printed ephemera (delivery slips, stamps, receipts), and the
edge of the map is the edge of the sheet, with registration marks and colour
bars in the margin.

## Rules

1. **Flat ink only.** No gradients, gloss, textures, glow or grey. Form comes
   from the two tones of `printMaterial()`: lit ink and shade ink.
2. **Pink means you.** Sijjy pink appears only on the player, the Sijjy store,
   the target ring, the route and the one most important thing in the UI.
3. **Bold silhouettes.** Everything is read from above at about 24 pixels per
   metre. Exaggerate: big helmets, big ears, fat tyres, chunky boxes. Detail
   smaller than 8 cm is invisible, so leave it out.
4. **Big shapes, then a few true details.** Water tanks, a sagging wire, washing
   lines, shutters, a tiled roof, a chai stall. Indian by observation, not by
   pattern: no truck-art borders, no paisley, no clip-art motifs.
5. **Long evening shadows are the drama.** Leave open ground for them to fall
   across. Palms, wires, water tanks and the viaduct are there for their shadows.
6. **Quiet ground, loud actors.** Roads and roofs stay calm and mid-toned;
   things that move or matter get the saturated inks. The eye goes to the rider,
   the route arrows, threats, traffic, roads, and buildings last. So halftone
   dots live only on the narrow rim of a shadow or a light pool on the ground:
   shadow interiors, roofs and walls are flat. Buildings get key-lines at half
   strength, their fittings are pulled toward the roof or wall behind them
   (`QUIET` in `city-buildings.ts`), and nothing hangs over a lane. Paper grain
   and plate slip are next to nothing until something hits.
7. **Motion is authored.** Squash, lean, bob and overshoot, never linear.

## Inks (see `COLOURS` in `src/game/config.ts`)

| Ink | Used for |
|---|---|
| Paper cream | road paint, UI, the sheet margin |
| Ink violet | key-lines, text, skid marks, deepest tone |
| Sijjy pink | you, the store, the objective |
| Dusk mauve | asphalt |
| Peach, mint, sky, mustard, lilac | building walls, slightly dusty |
| Terracotta | tiled roofs, one repeated accent |
| Leaf green, sea teal | palms and the maidan's edge; the sea |
| Marigold | autos, rival, market awnings |
| Beacon blue | the cop, and nothing else |
| Danger red | hits, brake lights, the uncle's rage |

## Press effects

All of these live in the one print pass or the shared material: no extra draw
calls, and next to nothing while idle.

- **Paper plates.** The rider stands on a slipped cream disc, each chaser on a
  tint of its own ink. Blur a frame to grey and he must still be the first thing
  you find, by day, dusk and night.
- **Plate slip.** A crash moves the violet plate one way and the pink the other,
  and bare paper shows where they pulled away. Never red, green or blue fringes.
- **Impact frames** (`src/render/impact.ts`). The biggest moments hold as a
  poster for about a tenth of a second: flat inks only, the ground and the
  buildings as solids, speed lines, a torn burst cut from the point of contact
  with one plate slipped under it, and whoever met whom as silhouettes. A second
  drawing swaps the inks, then the city comes back dot by dot and the plates
  settle. The camera jumps in along the line to the contact, so that point never
  moves on the screen. Time stands still while the street is hidden, everything
  goes silent, and the press lands with a thump.

  | Moment | Inks | Burst |
  |---|---|---|
  | You lose a segment | violet, danger red, paper | uneven spikes thrown along the blow |
  | A chaser wrecks near you | marigold, violet, paper | many short spikes |
  | Perfect drop | pink, paper, violet | an even sun |
  | Late-shift special wiped out | violet, marigold, pink | a wide crown |
  | Busted | beacon blue, paper, violet | a round trap, teeth turned in |
  | Final crash, 0.26 s | violet and paper, pink slipped out from under you | the biggest and most torn |

  One every four seconds at most, the end of a run included; inside that gap a
  hit keeps its ordinary stop, stars and slip. One poster is two drawings, so the
  screen never flashes more than twice in a second.
- **Jumps.** Dust and a push of air at the lip, an ink shadow under the wheels
  that stretches and opens into dots with height, wind, and a landing whose rays,
  rings and dust grow with the time in the air. The dust leaves the road ahead
  clear. Falling short prints flat rings and droplets on the water.
- **Press punch.** The understudy, for when an impact frame came too recently: a
  perfect drop (pink) or a wrecked chaser (marigold) crushes everything outside a
  torn star to two inks and rays, for under half a second. One every three seconds
  at most.
- **Heat ink.** Each new flame rolls a hotter shadow ink out from the rider,
  violet to crimson. Lit colours never change, so the route stays readable. At
  heat five, hot dots throb in the margins.
- **District tint.** The shadow ink leans plum in the market, green in the
  colony, teal at the beach and umber on the maidan.
- **Monsoon.** One 25 second burst after nightfall: puddles a shade off the road,
  one short flat streak under each light, a few rings and thin carved rain at
  twelve drawings a second. Looks only; grip
  never changes. Off on the low tier.
- **Wipe.** A run opens behind a halftone front in 0.26 seconds. The swap has
  already happened, so it never delays a restart.
- **Reduced motion** drops the impact frames (the stop and the sound stay), the punch, the ink wave and most of the rain, and
  turns the wipe into a 0.1 second fade.

## Interface

Printed paper on top of a printed city: a delivery slip with a torn edge, rubber
stamps that thump down slightly rotated, a receipt that prints itself out, a
challan for being busted. Heavy condensed or rounded display type, cream paper,
violet ink, one spot of pink. Panels may use a halftone corner or a slipped
pink plate behind them. No glassmorphism, no gradients, no soft drop shadows,
no emoji as icons, no purple-to-blue anything.

**The start menu is the press itself** (`src/ui/press.ts`). The loader is a cream
sheet with only the title's key-lines while a roller lays the pink plate. When the
city is ready the violet plate slams, the window is pulled open and the rider lands:
2.4 seconds on the first visit, about 0.6 after that, and any key or tap finishes it.
Each mode has its own ink. Moving the focus pulls that ink over the slab and the
plates jump and settle back into register. Choosing a mode floods the sheet with one
solid pull, the run starts behind it, and the plates leave one by one. The big rider
is the real model in your paint, inked once in `src/ui/hero.ts`, so there is no image
to download. Settings, How to play and pause are plates on the same diagonal, and the
city or the poster stays in view beside them.

### While riding

The screen is the sheet, and only its edge carries ink (`hud.ts`, `hud.css`,
`callout.ts`). Nothing permanent enters the middle 60 percent. If a value has
not changed and is not dangerous, it is not shown.

- **Always there:** seconds, place and distance over a tick bar at the top left;
  heat as five printer's colour bars at the top centre; money at the top right;
  the corner map, which folds down small while the road is quiet.
- **Awake only when it matters:** the scooter and food strip (hits, bites, a new
  bag, or any damage still on it), the pay target (a registration mark whose pink
  plate slips as its time runs out), passives, and the note under the order strip
  (pay and traits, the customer's line, the review).
- **One voice at a time:** heat words, close calls, places and bonuses share one
  line under the heat bars. Whoever starts chasing gets one plate at the side.
- **Edge tabs** point at chasers and the target. They slide along the paper's
  edge and never under a thumb, a plate or a strip.
- **Danger:** under 8 seconds the clock turns marigold and grows; on the last hit
  the bar ticks red, halftone fills the corners and a plate says "One more hit!".
  Only "Pull away!" and the flying sum may sit near the rider.
- **Tall phones** turn the bars on their side: heat down the right edge, scooter
  down the left. **Wide phones** bring plates in from the left. Both leave the map
  to the pause menu.
- **Thumbs:** ink badges, drift solid with a slipped pink plate, the rest as open
  rings. Pressed means smaller and pink. The steering mark fades after 5 seconds.
- No text on pink in the ride: neither cream nor violet reaches 4.5:1 on it.

## Audio

Synthesised with WebAudio, so there are no files to load. A soft two-stroke
that you can read your speed from, quiet when cruising and louder under load,
with no sub-bass of its own. Tyres that sing in a drift. Impacts are dry and
thumpy, like a print press. An impact frame cuts everything to silence and then
lands one thump, with a chord for a perfect drop and two clicks for a bust.

The score (`src/audio/score.ts`) is in D with a flat second and a raised
seventh. A sixteen-bar verse carries a two-bar hook on a plucked lead, answered
by a street reed. The eight-bar chorus is the line to hum. The band plays it in
sections, each with its own speed and drums: a whistler on the title, a light
band when it is calm, everybody in a chase, brass and a gallop at heat five, a
drone and half time at night, and a soft version under the summary. Each
late-shift special has its own tune: a wedding band for the convoy, a siren that
knows the key for the squad, howls for the dogs, a tiptoe for the fleet. A
section only changes on a bar line, after half a bar of fill. Each part of the
city adds one instrument (ankle bells in the market, slack strings on the beach,
a harmonium in the colony). A run's end stops the tape; R starts again on the
downbeat.

People talk, but nobody says a word of any language (`src/audio/throat.ts`): a
buzz and some breath through moving resonances, one throat for each character.
Only one voice speaks at a time. The street has its own sound too: surf, market
murmur, crickets at night, a far bell, a train, and rain with thunder when the
monsoon comes in.

The band and the street step back for any cue that matters, and nothing that
matters lives only below 200 Hz, so phones keep up. Warnings are musical too: a
heartbeat and a closing filter as the bust ring fills, a woodblock for the last
ten seconds of an order, and a short motif for each returning nemesis.
Deliveries in a row and the multiplier both climb the scale.
