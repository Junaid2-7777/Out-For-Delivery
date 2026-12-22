# 10. Game feel research

A second, time-boxed pass that adds numbers to `03-game-design.md` and
`09-research-notes.md`. Nothing here has been tested in our build.

**How to read it.** *Opened* means we fetched the page and read an extract of
it. *Snippet* means we saw only a search summary. **Every "for us" number is our
own judgement**, informed by the source, unless it says otherwise. Config names
refer to `src/game/config.ts` as it stood when this was written.

## 1. Handling and camera

| Finding | For us | Source | Status |
|---|---|---|---|
| Disney Speedstorm gives a drift boost after about 1.5 s of drifting; a wall hit cancels it | Our 90 degree corner takes only about 0.37 s at `driftTurn` 4.3 rad/s, so 1.5 s is far too long. Tier 1 at 0.45 s, tier 2 at 0.9 s | [Speedstorm dev diary](https://disneyspeedstorm.com/news/disney-speedstorm-dev-diary-drift-mechanics) | Opened |
| Mario Kart Wii's full mini-turbo charge is listed as 75 frames (1.25 s at 60 fps) | On release: tier 1 = +3 m/s for 0.4 s; tier 2 = +5 m/s for 0.6 s. Charge only while sideways speed is over 3 m/s | [Mario Wiki](https://www.mariowiki.com/Mini_Turbo) | Snippet |
| Speedstorm beta players could not tell when the boost was ready; the fix was wheels that glow progressively, plus sparks | Rear-wheel sparks: cream while charging, pink at tier 1, larger at tier 2, and a rising tone. No HUD bar | [Speedstorm dev diary](https://disneyspeedstorm.com/news/disney-speedstorm-dev-diary-drift-mechanics) | Opened |
| In Speedstorm a tight drift loses more speed; the loosest drift keeps normal acceleration | Scale `slideBleed` by steering: 0.35 when counter-steering or neutral, 0.55 at full lock | Same | Opened |
| Digital keys need a steering rate: a tap is a small input, a hold is a large one | Ramp in 80 ms, ramp out 50 ms, and cross zero at double speed. A 50 ms tap should turn the scooter under 5 degrees | [Nerdbot on browser drifting](https://nerdbot.com/2026/08/18/drifting-games-in-a-browser-what-makes-a-slide-feel-right/) | Snippet (page refused) |
| A top-down racer team warned against a view so wide that cars look like toys, and found car-up rotation confusing in a combat racer | Never rotate the camera with heading. Keep the scooter at least 40 px long at 1080p | [Top-down racing camera](https://gamedeveloper.com/game-platforms/let-s-talk-about-top-down-view-camera-system-for-a-racing-game) | Opened |
| The same team found that a car pointing down the screen confuses many players | Our steering is relative to the scooter, so this will affect us. Give the scooter a bright headlight wedge, and test runs that start heading down | Same | Opened |
| Speed zoom should have inertia so it does not snap when the car stops; one developer toned theirs down because it felt bad | Limit zoom to about 12% (`speedZoom` 7 on 56). Ease out over 0.8 s and in over 1.5 s. Never zoom on a hit | [itch.io devs](https://itch.io/post/8963709) | Snippet; thread not checked |
| No source gave look-ahead in seconds | Keep 0.62 s, but smooth it at about 3/s, slower than position at 5.5/s, so a drift does not swing the view. Aim to see 1.5 s of road ahead in every direction | None | Judgement |

## 2. Juice

| Finding | For us | Source | Status |
|---|---|---|---|
| Smash Ultimate's freeze grows with damage: `damage x 0.65 + 6` frames. A 15% hit freezes 15 frames there and 8 in Melee; later games cap at 30 | Scale by impact and cap it. A chase game needs far less than a fighter: scrape 0, bite 30 ms, heavy hit 70 ms, wreck 100 ms, final crash 180 ms | [SmashWiki hitlag](https://ssbwiki.com/Hitlag) | Opened |
| Tutorial ranges: light 2 to 4 frames, medium 5 to 8, heavy 8 to 12; past 20 reads as a bug | Never stack freezes; take the longest. At least 250 ms between them. Audio, UI and shake keep running | [Hit feedback primer](https://uhiyama-lab.com/en/notes/unity/unity-game-feel-hit-feedback/) and similar | Snippet; page for each figure not confirmed |
| Bevy's sample shake: trauma squared, 20 px and 10 degrees at most, decay 0.5 per second, +0.4 per event | Our `shakeMax` of 1.5 m is about 48 px at 1080p, over double that. Try 0.6 m, keep roll at 0.035 rad and decay at 1.5/s. Add bite 0.2, heavy hit 0.5, wreck 0.6; near-miss 0 | [Bevy example](https://bevy.org/examples/camera/2d-screen-shake/) | Opened |
| Burnout treats traffic as the source of both near-misses and crashes | Every near-miss gets a panned whoosh and a pop-up. Pitch rises one semitone per chain step, up to 12 | [Criterion diary](https://www.gamespot.com/articles/burnout-revenge-designer-diary-2/1100-6132331/) | Snippet |
| No source gave a near-miss slow-motion length | Do not slow every near-miss: it breaks steering rhythm. Only gaps under 0.6 m or a chain of 3: 0.35x for 0.18 s, ease back over 0.15 s, 4 s cooldown | None | Judgement |
| Google's Racer layered acceleration, deceleration and idle sounds, and warned that a wide pitch shift sounds synthetic | Pitch range at most 2.2x. Open the low-pass from 400 to 2,400 Hz with speed. Drop pitch 8% while drifting so it sounds loaded | [Racer sound](https://web.dev/case-studies/racer-sound) | Opened |
| Racer's music built up by adding instruments, starting with drums and bass, in 8-bar blocks at one tempo | One loop at about 120 bpm. Heat 1 drums, 2 bass, 3 percussion, 4 lead, 5 siren stab. Fade layers in on a bar line (2 s) | Same | Opened |
| The same page says separate sounds are noticed from about 20 to 30 ms apart | Trigger impact sound in the same frame as the hit. Duck engine and music by 6 dB for 200 ms on wrecks | Same | Opened |

## 3. One more try

| Finding | For us | Source | Status |
|---|---|---|---|
| Crazy Taxi's arcade rules start with one minute; fast deliveries add time, so skill buys play | A fast drop (over 50% time left) repairs one scooter segment. Survival is our clock, so repair is our time bonus | [Crazy Taxi](https://en.wikipedia.org/wiki/Crazy_Taxi_(video_game)) | Opened |
| Downwell pays combos in steps: 8 = 100 gems, 15 = a charge, 25 = health; landing cashes the combo in | Bank tiers at the drop: x2 = +Rs 50, x3 = full nitro, x4 = repair one segment. Show the next tier beside the multiplier | [Downwell combos](https://downwell.fandom.com/wiki/Combos?oldid=2540) | Snippet (page refused) |
| One analysis counts a Vampire Survivors reward about every 23 s, and says pausing to choose gives the eyes a rest | Aim for a delivery and upgrade pick every 25 to 35 s. First two orders 80 to 120 m, later ones 120 to 220 m | [Secret sauce](https://jboger.substack.com/p/the-secret-sauce-of-vampire-survivors) | Opened |
| The same analysis: gold is kept after every run and spent on small permanent boosts | Bank all earnings to a lifetime total, but unlock looks and starting items, not stats. First unlock after run 1, then runs 3, 6 and 10 | Same | Opened |
| A 12-stamp card with 2 free stamps was finished in 10 days, against 15 for a plain 10-stamp card | Start the unlock bar 15 to 20% full. On the summary show one nearest goal only: "Rs 40 short of your best" | [Kivetz et al.](https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf) | Snippet |
| Pre-stamped car-wash cards were redeemed by 34%, against 19% | Same idea, second study. Use it honestly: the gap shown must be real | [Nunes and Dreze](https://msbfile03.usc.edu/digitalmeasures/jnunes/intellcont/Endowed%20Progress%20Effect-1.pdf) | Snippet |
| Near-goal framing works during a run too | A single "New best!" sting when the record falls; a quiet "Rs 100 to best" at 85% | None | Judgement |
| No source covered the first 30 seconds with numbers | Moving at 0 s, first near-miss by 5 s, first drift corner by 8 s, first chaser by 15 s, first drop by 25 s (tighter than the 40 s in `03`) | None | Judgement |
| No Pako developer source on restart was found | `R` to control in under 300 ms, no fade. Accept it 0.4 s after the crash, so a held key does not skip the cause | None | Judgement |

## 4. Fun, fair chasers

| Finding | For us | Source | Status |
|---|---|---|---|
| Cyberpunk's reworked police use seven strategies (shortest route, flank, cut off at a junction and so on), partly inspired by Pac-Man | Our four targeting rules are the right idea. Add a flank offset: the second cop aims 6 m to the side the first is not on | [iXBT on the CDPR talk](https://ixbt.games/en/news/2025/12/04/policiia-cyberpunk-2077-poxorosela-blagodaria-pac-man-cdpr-obieiasnila-kak-nastraivala-strazei-poriadka.html) | Opened |
| Those police try to surround the player but aim to leave at least one way out | Split the circle around the player into 8 sectors. If fewer than 2 are free within 12 m, the farthest chaser eases off by 25% for 1 s | Same | Opened |
| Pure steers each AI toward a moving gap from the player, not a flat speed boost, and caps the correction by distance | Speed factor by distance: 0.94 within 8 m, 1.0 at 20 m, 1.12 past 45 m, changing at most 0.1 per second | [Pure's racing AI](https://gamedeveloper.com/design/the-pure-advantage-advanced-racing-game-ai) | Opened |
| Pure spreads AI into groups at different gaps, with a few always close | Attack slots: at most 2 chasers press within 8 m, the rest hold 14 to 20 m back. Dogs count as one | Same | Opened |
| Pure removes AI catch-up near the end so mistakes stay mistakes | After a chaser crashes or overshoots, no catch-up for 2 s | Same | Opened |
| Players disliked Cyberpunk's old police for spawning right behind them | Spawn at least 10 m beyond the screen edge, 1.2 s after the sound and arrow, and never within 45 degrees of dead ahead at close range | [NME](https://www.nme.com/news/cyberpunk-2077-director-explains-why-the-game-has-no-police-chases-3123804) | Snippet |
| No source gave a telegraph length for a charge | Uncle: 0.5 s of headlight flash and horn, then lock his aim for 0.7 s so a sidestep always works | None | Judgement |

## 5. An authored, printed look

| Finding | For us | Source | Status |
|---|---|---|---|
| Obra Dinn pinned its dither to a sphere round the camera: stable when the camera turns, not when it moves | Our camera only moves, so that trick and plain screen-space dots would both swim. Anchor dots to the world | [Dither3D](https://runevision.com/tech/dither3d) | Snippet |
| Dither3D keeps dots stuck to surfaces at a steady screen size by choosing a power-of-two pattern scale from UV derivatives | We can skip that: our camera distance changes only about 12%. Use world XZ on flat ground, and XY or ZY on walls | [Dither3D source](https://raw.githubusercontent.com/runevision/Dither3D/main/Assets/Dither3D/Dither3DInclude.cginc) | Opened |
| Halftone recipe: 8 px cells, radius = max x sqrt(coverage), `fwidth` for clean edges, colour sampled at the cell centre | At 1080p, 1 m is about 32 px, so a 0.25 m cell is about 8 px. Use a 45 degree grid. Fade dots to flat tone when a cell is under 4 px | [Shades of Halftone](https://blog.maximeheckel.com/posts/shades-of-halftone/) | Opened |
| Same page: overlapping inks should multiply, and matching grids cause moire; it uses 15, 75, 0 and 45 degrees | Use one violet dot screen, in shadow and shade only, multiplied over flat colour. One screen cannot moire with itself | Same | Opened |
| Moebius-style outlines: Sobel on depth (x25) plus normals, 3-texel step, wobble frequency 0.08 | 1.5 px ink lines in `#1E1B2E`, wobble under 1 px and anchored to the world. Thresholds need tuning. The normal pass redraws the scene, so check the 150-call budget | [Moebius post-processing](https://blog.maximeheckel.com/posts/moebius-style-post-processing) | Opened |
| No source gave a misregistration figure | Shift the pink layer 1.5 px from its outline, always the same way. Jump to 5 px for 80 ms on a wreck: a cheap, on-style hit flash | None | Judgement |
| Limited inks | Paper cream, violet ink, pink and one sun yellow, with building pastels as pale tints. Paper grain at 3 to 4%, fixed to the screen | None | Judgement |

Not found: Pako, Smashy Road or Ridge Racer developer numbers, and any GDC
figures for top-down look-ahead.

## Ranked: the 12 best additions per minute of work

Ranking and minutes are judgement. Minutes assume a person who knows the code.

1. **Scaled hit-stop** (10 min): 30 / 70 / 100 / 180 ms, no stacking, audio keeps running.
2. **Near-miss whoosh with rising pitch** (15 min): +1 semitone per chain step, up to 12.
3. **Ration slow motion, tame shake** (10 min): gap under 0.6 m or chain of 3, 4 s cooldown; `shakeMax` 0.6 m.
4. **Drift release boost** (25 min): 0.45 s = +3 m/s for 0.4 s; 0.9 s = +5 m/s for 0.6 s; sparks show the charge.
5. **Bank tiers at the drop** (20 min): x2 = Rs 50, x3 = full nitro, x4 = repair a segment.
6. **One nearest goal on the summary** (15 min): "Rs 40 short of your best"; `R` works after 0.4 s, control in 300 ms.
7. **Fair speed by distance** (15 min): 0.94 within 8 m, 1.12 past 45 m, no catch-up for 2 s after a crash.
8. **Attack slots and a way out** (25 min): 2 pressing within 8 m, others at 14 to 20 m, 2 of 8 sectors open.
9. **Uncle's telegraph** (10 min): 0.5 s flash and horn, then aim locked for 0.7 s.
10. **World-anchored halftone shadows** (40 min): 0.25 m cells at 45 degrees, violet, shade only.
11. **Front-loaded first 30 seconds** (20 min): near-miss by 5 s, drift by 8 s, chaser by 15 s, drop by 25 s.
12. **Music layers by heat** (35 min): 120 bpm, one layer per level, fade in on the bar.

Next in line: ink outlines (bigger payoff, but a scene redraw to budget for),
the unlock track (runs 1, 3, 6, 10), and the 5 px print slip on wrecks.
