# 07. Build plan

Written at 1:40 PM IST on 22 December 2026. The Devpost cutoff is **6:00 PM
IST**. We submit by **5:40 PM**.

## Milestones

Each milestone ends with a playable build and a commit. If a milestone
overruns by more than ten minutes, cut from the bottom of its list and move
on.

| # | By | Milestone | Done when |
|---|---|---|---|
| 0 | 1:55 | **Scaffold** | Vite + TypeScript + three.js runs; a flat ground and a box on screen |
| 1 | 2:35 | **The scooter** | Auto-accelerate, steer, drift, camera follow, tile walls, skid marks. It is fun to ride around an empty grey city |
| 2 | 3:15 | **The chase** | Dog pack and cop chase you; collisions, wrecks, busted, wrecked, instant restart; heat rises |
| 3 | 3:50 | **The job** | Pickup and drop rings, order card, timer, order condition, earnings and multiplier, pick 1 of 3 (Nitro, Biscuits, Oil); traffic on the main road |
| 4 | 4:20 | **The AI** | Proxy running locally; order batch and debrief live with fallbacks; shift summary; grudges saved and applied |
| 5 | 4:55 | **The look** | Palette, sun and fog, post-processing, real shapes for scooter, dogs and vehicles, particles, sound, HUD styling, title screen |
| 6 | 5:00 | **Feature freeze** | Nothing new after this. Bug fixes only |
| 7 | 5:15 | **Deploy** | Vercel, environment variable, custom domain, live smoke test |
| 8 | 5:30 | **Video** | A 60 to 90 second screen recording, uploaded |
| 9 | 5:40 | **Submit** | Devpost form complete, links checked in a private window |

The uncle and the rival rider go in during milestone 5 if milestone 2 lands
on time; otherwise they are the first stretch items.

## Cut order

When time runs short, cut from the top of this list first.

1. Night Shift, Rush Hour and Free Ride modes
2. The Daily Shift
3. The rival rider
4. The angry uncle
5. Upgrades beyond the first three
6. Order traits beyond fragile, smelly and cash
7. The "Deactivated" ending
8. Blender models (keep primitives)
9. Music
10. The title screen (boot straight into a run)

**Never cut:** scooter feel, the dog pack, the cop, deliveries, instant
restart, one live AI feature with a fallback, the deploy, the video.

## Order of work inside milestone 1

This milestone decides whether the game is fun, so it has its own order.

1. A scooter that moves and steers on flat ground.
2. The camera: follow, look-ahead, a little speed zoom.
3. Drift: grip drop, grip recovery, skid marks.
4. Tile walls and the push-out collision.
5. Ten minutes of nothing but tuning numbers in `config.ts`.

Stop and reconsider if, after step 5, riding around an empty map is not
enjoyable for a full minute.

## The demo video

60 to 90 seconds, recorded from the live URL with the address bar visible. It
must read with the sound off.

| Time | Shot |
|---|---|
| 0 to 6 s | The best ten seconds of chase, mid-action. Caption: "You ride for Sijjy. Everything chases you." |
| 6 to 14 s | The problem, in one line over play: dogs, cops, traffic, a ten-minute promise |
| 14 to 40 s | One uncut run: a drift through the junction, a near-miss chain, the cop wrecking into a bus, a delivery, an upgrade pick |
| 40 to 58 s | The AI: the shift summary fills in live with reviews that match what happened, and a grudge appears. Cut to the next run, where the cop is waiting at that exact spot with his line |
| 58 to 72 s | A second, different ending, to show two inputs giving two AI results. Then one honest fallback, labelled offline |
| 72 to 85 s | Modes and the daily seed in two quick shots; the live URL and the repository |

No slides, no talking head, no stock music that could trigger a copyright
claim.

## The Devpost write-up

Short. Use these headings.

- **What it is:** two sentences.
- **The real problem:** one sentence.
- **How it plays:** four bullets.
- **How AI is used:** the order writer, the debrief, grudges with memory, and
  the latency and fallback design. Name the API (Adaption Labs) and the exact
  model ids used.
- **Built with:** three.js, TypeScript, Vite, WebAudio, Vercel.
- **What was built in the window:** everything; link the commit history.
- **Assets:** list anything third-party and its licence.

## Submission checklist

- [ ] Repository is public and pushed, with `main` up to date
- [ ] README at the repository root: what it is, how to run it locally, the
      live link
- [ ] Live URL loads in a private window with no login
- [ ] A full run works on the live URL, including one AI result
- [ ] The API key is not in the repository or the built bundle
- [ ] Video is public or unlisted, 60 to 90 seconds, and plays
- [ ] Devpost: repository link, live link, video link, write-up, team members
- [ ] Every teammate is registered on Devpost and in the Discord server
- [ ] Domain promo code claimed and the domain attached
- [ ] Submitted before 5:40 PM, then confirmed on the project page

## Working rules for the afternoon

1. Commit at every milestone, and whenever something works.
2. Play the build for one full minute before every commit.
3. One person or agent per file at a time.
4. Numbers live in `config.ts`. Tune there, not in logic.
5. A broken feature is removed, not left half-working, at the freeze.
