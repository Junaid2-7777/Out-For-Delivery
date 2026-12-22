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
4. **Big shapes, then a few true details.** Water tanks, tangled wires, washing
   lines, shutters, a tiled roof, a chai stall. Indian by observation, not by
   pattern: no truck-art borders, no paisley, no clip-art motifs.
5. **Long evening shadows are the drama.** Leave open ground for them to fall
   across. Palms, wires, water tanks and the viaduct are there for their shadows.
6. **Quiet ground, loud actors.** Roads and roofs stay calm and mid-toned;
   things that move or matter get the saturated inks.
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

## Interface

Printed paper on top of a printed city: a delivery slip with a torn edge, rubber
stamps that thump down slightly rotated, a receipt that prints itself out, a
challan for being busted. Heavy condensed or rounded display type, cream paper,
violet ink, one spot of pink. Panels may use a halftone corner or a slipped
pink plate behind them. No glassmorphism, no gradients, no soft drop shadows,
no emoji as icons, no purple-to-blue anything.

## Audio

Synthesised with WebAudio, so there are no files to load. A soft two-stroke
that you can read your speed from, quiet when cruising and louder under load,
with no sub-bass of its own. Tyres that sing in a drift. Impacts are dry and
thumpy, like a print press.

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
