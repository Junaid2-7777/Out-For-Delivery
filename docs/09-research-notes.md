# 09. Research notes

What the design leans on, and how sure we are of it. Research was time-boxed,
so each item is marked:

- **Read:** we opened the source.
- **Snippet:** taken from a search result summary; not opened.
- **Judgement:** our own call, not from a source.

No number in these notes has been tested in our own build yet.

## Handling

| Finding | Status | Source |
|---|---|---|
| Split velocity into forward and sideways parts; decay the sideways part by a grip factor. Removing it entirely feels on rails | Snippet | [Phaser top-down car physics](https://phaser.io/tutorials/box2d-tutorials/top-down-car-physics) |
| A published recipe uses a 4:1 grip ratio between normal and sliding states | Read | [KidsCanCode car steering](https://kidscancode.org/godot_recipes/4.x/2d/car_steering/index.html) |
| Keep forward and sideways grip separate so slides bleed speed without weakening acceleration | Snippet | [Drift King devlog](https://mellowarpeggiation.itch.io/drift-king/devlog/576431/drift-mechanics-deep-dive) |
| Pako uses constant acceleration with left and right steering, and one hit ends the run | Snippet | [Pako on Steam](https://store.steampowered.com/app/559870) |
| A review criticised Pako's steering for making small corrections weave | Snippet | [Pocket Gamer review](https://www.pocketgamer.com/pako/review/) |
| Fixed timestep with an accumulator, clamped frame time, interpolated rendering | Read | [Fix Your Timestep](https://gafferongames.com/post/fix_your_timestep/) |
| Auto-accelerate with an 80 ms steering ramp to avoid the weaving problem | Judgement | |
| Circles against tile boxes, restitution 0.3, keep 85% tangential speed | Judgement | |
| Skip a physics engine for about ten bodies | Judgement, supported by forum discussion | [three.js forum](https://discourse.threejs.org/t/best-physics-engine-for-three-js-with-typescript/63645) |

## Camera and feel

| Finding | Status | Source |
|---|---|---|
| Trauma-based shake: shake is trauma squared, decaying over time | Snippet | [GDC: Juicing Your Cameras With Math](https://gdcvault.com/play/1023146/Math-for-Game-Programmers-Juicing) |
| A catalogue of about 30 small feel tweaks: camera lerp, shake, hit pause, permanence, knockback | Snippet | [Vlambeer talk summary](https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games) |
| Ranking of feel work by payoff per hour (sound first, then shake and hit-stop, then skid marks) | Judgement | |

## Chase design

| Finding | Status | Source |
|---|---|---|
| Pako: survival score, police grow tougher and more numerous over time | Snippet | [PAKO 2 on Wikipedia](https://www.wikipedia.org/wiki/PAKO_2) |
| Smashy Road: wanted levels add vehicle types and roadblocks; wrecking pursuers pays far more than surviving | Snippet, fan-sourced | [Level Winner guide](https://www.levelwinner.com/smashy-road-wanted-ultimate-guide-10-tips-tricks-cheats-for-all-occasions/) |
| GTA: pursuers search around the last place they saw you | Snippet | [GTA IV wanted level](https://gta.wiki/wiki/Wanted_Level_in_GTA_IV) |
| Pac-Man's four ghosts each use a different targeting rule, with scheduled scatter phases as breathing room | Snippet | [The Pac-Man Dossier](https://www.gamedeveloper.com/game-platforms/feature-the-i-pac-man-i-dossier) |
| Seek, pursuit, separation, cohesion, alignment and obstacle avoidance as building blocks | Snippet | [Reynolds, 1999](https://ics-websites.science.uu.nl/docs/vakken/mcrws/papers_new/Reynolds%20-%201999%20-%20Steering%20behaviors%20for%20autonomous%20characters.pdf) |
| One flow field costs by map size, not by agent count | Snippet | [Flow-field write-up](https://therealcaleb116.github.io/GroupPathfindingWithFlowFields) |
| Left 4 Dead's director cycles build-up, peak and relax | Snippet | [Valve developer wiki](https://developer.valvesoftware.com/wiki/Left_4_Dead_2/Scripting/Director_Scripts) |
| Burnout: risky driving fills boost, a crash empties it, takedowns pay most | Snippet | [Burnout series on Wikipedia](https://www.wikipedia.org/wiki/Burnout_(series)) |
| Near-misses increase the urge to continue | Snippet | [Psychology of Games](https://www.psychologyofgames.com/2016/09/the-near-miss-effect-and-game-rewards/) |
| Upgrade choices should differ in kind; flat stat boosts are weak | Snippet | [Game Developer](https://gamedeveloper.com/design/upgrades-equipment-and-skill-trees) |
| Daily seeds derived from the date need no server | Snippet | [Spelunky daily challenge](https://gamedeveloper.com/design/the-understated-genius-of-the-i-spelunky-i-daily-challenge) |
| The Nemesis system was simplified during development because the early version was too complicated | Snippet | [Game Informer](https://www.gameinformer.com/b/news/archive/2015/01/20/shadow-of-mordor-s-nemesis-system-was-once-a-bit-more-complicated.aspx) |
| Whether Pako's pursuer pile-ups are deliberate | **Not found** | |
| All chaser parameters (lead times, flock weights, reaction delays) | Judgement | |

### Eight rules we hold ourselves to

1. Restart in under one second, with no menu.
2. Every ending shows its cause.
3. Each chaser has one distinct, readable targeting rule.
4. Chasers are deliberately imperfect, and their collisions score.
5. A delivery always buys breathing room and banks the multiplier.
6. No off-screen deaths and no hidden speed spikes.
7. Upgrades add a verb, never just a number.
8. A persistent rival changes at most one behaviour per run and announces it.

## Rendering

| Finding | Status | Source |
|---|---|---|
| art of rally's developer describes clean, flat colour and a minimal take on nature | Snippet | [GamingBolt interview](https://gamingbolt.com/art-of-rally-interview-art-style-development-and-more) |
| Bruno Simon's site uses matcaps and baked shadows instead of real lights | Snippet | [Case study](https://medium.com/@bruno_simon/bruno-simon-portfolio-case-study-960402cc259b) |
| pmndrs `postprocessing` merges effects into one pass and recommends turning off the renderer's own anti-aliasing | Snippet | [Repository](https://github.com/pmndrs/postprocessing) |
| Draw-call budgets, instancing, `compileAsync` warm-up, automatic quality stepping, meshopt over Draco for small models | Snippet | [Utsubo three.js tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips) |
| An audio context created before a user gesture starts suspended | Snippet | [Chrome autoplay policy](https://developer.chrome.com/blog/autoplay) |
| Kenney City Kits are listed as CC0 | Snippet; the page itself refused our request | [City Kit Roads](https://www.kenney.nl/assets/city-kit-roads) |
| All light, fog and post-processing values in `06-tech-plan.md` | Judgement | |
| Relative cost of each effect on integrated graphics | Judgement, unmeasured | |

## The AI provider

| Finding | Status | Source |
|---|---|---|
| Endpoints, authentication, the model list and prices, structured output and reasoning settings | Read | [Adaption API docs](https://docs.adaptionlabs.ai/api/) |
| Latency and rate limits | Measured, see below | |
| Whether browsers may call the API directly | Not checked. The game never does | |
| Open-weight vision models are weak at spatial reasoning | Snippet, from earlier research | |

### Measured on 22 December 2026

One key, one home connection in India, ten calls per job through our own proxy
(`node tools/bench-ai.mjs`), 4.7 s apart. Times are the full round trip and
include the hedge to the backup model.

| Job | p50 ms | p95 ms | Fallbacks | Answered by |
|---|---|---|---|---|
| Orders, batch of four | 1559 | 2679 | 2 of 10 | qwen4-35b-a3b 8 |
| Reviews at pickup, six outcomes | 1487 | 3767 | 1 of 10 | qwen4-35b-a3b 9 |
| Reviews on approach, three outcomes | 1339 | 3550 | 0 of 10 | qwen4-35b-a3b 10 |
| Debrief, one to four grudges | 1525 | 2592 | 2 of 10 | qwen4-35b-a3b 7, deepseek-v4.1-flash-1017 1 |
| Daily headline | 1223 | 1749 | 1 of 10 | qwen4-35b-a3b 9 |

With ten samples, p95 is simply the slowest call. Fallback counts mix slow
answers, rejected output and our own rate budget; the proxy hides which.

What we learned:

- **Speed varies a lot.** Early the same afternoon, short 60-token replies took
  0.56 to 0.60 s on `qwen4-35b-a3b`, and the first five order batches had a
  median of 0.85 s. Later the same jobs took about 1.5 s. Our target was one
  second and we do not hold it, which is why everything is prefetched. The
  slowest approach review still fits the five seconds before a drop.
- **The rate limit is the real constraint.** Response headers say 25 requests
  a minute with a 60 second wait, and all three models we tried were refused
  together. See `05-ai-design.md` for how we share it out.
- Replies to strict JSON schema requests have parsed in every sample we read.
- `reasoning_effort: "none"` is accepted by both models in use.
- Asked for riding tips, the model made up rules, so tips are local.

## The hackathon

Everything in `01-hackathon.md` was read from the event's own pages on the
day. Judge preferences are inference from public profiles.

## Prior art to stay clear of

- A Bengaluru traffic browser game was widely shared earlier in the year, so
  "dodge traffic to reach your destination" is taken. Our game is about being
  chased and delivering, with traffic as a tool.
- The organisers' own example was a commute game. Expect many of those.
- Chat-with-a-character games are common in AI game jams and are ruled out by
  the brief.

## Open questions

1. Is 16 m/s the right top speed for a 240 m map? Decide in the first hour of
   play.
2. Does auto-accelerate feel right, or do players want a throttle? Decide in
   the first hour of play.
3. Is a 10 m tile wide enough for a satisfying drift through a junction?
