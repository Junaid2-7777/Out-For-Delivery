# 11. Submission

Text to paste into Devpost, and the last thirty minutes. Items in **[brackets]**
are for a person to fill in. Everything else was checked against the code on
22 December 2026.

## Name and tagline

**Out for Delivery**: the food is hot. The city is not happy.

## What it is

You ride a scooter for Sijjy, a made-up ten-minute delivery company. Street
dogs, a traffic cop, an angry uncle in a hatchback and a rival rider all chase
you while you try to get dinner to the right door. An AI writes your customers,
their reviews and the grudges your chasers bring to the next run.

## The real problem

Ordering dinner in ten minutes is easy. Being the person who has to bring it,
through traffic, dogs, potholes and a one-star review, is not. This game puts
you on that side of the app.

## How it plays

- The scooter speeds up by itself. You steer, drift and squeeze through gaps.
- Near misses and drifts build a pay multiplier. Crashes and bites halve it.
- Chasers crash too. Lead them into traffic, or into each other.
- Each drop offers one of up to three upgrades: nitro, dog biscuits, a decoy
  bag, eleven in all. Dusk comes after half a minute, full night by 1:20. `R`
  restarts at once.

There are four modes: Shift, Daily Shift (the same city for everyone, new every
day), Rush Hour (starts hot, pays double) and Free Ride (no chasers).

## How the AI is used

The game calls the **Adaption Labs** API. `qwen4-35b-a3b` answers first. If it
fails or takes more than 1.5 seconds, `deepseek-v4.1-flash-1017` joins in, and
the first valid answer wins.

It writes four things: orders, customer reviews, the debrief after a run with
its grudges, and the daily headline.

**It changes the game, not only the words.** An order's traits change how you
must ride. A grudge picks a real tactic from a fixed list, so a chaser can wait
where you like to ride, bring a bigger pack or park on your drop. It is given
your own habits: which way you turn, how much you drift, where you shake people
off.

**It feels instant because it works ahead.** Nobody knows how a delivery will
end, so the game gets a review ready for each likely ending while you are still
riding. When the bag changes hands it shows the one that came true. The debrief
is prepared during the run in the same way.

**It cannot break a run.** Every call has a time limit. Every answer is checked
in the browser and on the server. Local writing fills any gap, and text
written by the live AI is marked `live`. The whole game works with no
key. The model never decides stars, pay or tips.

The key stays on the server. The game sends an anonymous summary of the run and
nothing the player typed.

## What is unique

- The AI has a memory that rides after you. A chaser keeps its name, its last
  tactic and how your last meeting ended.
- It looks like a screen print that moves: flat inks, halftone shadows, and
  colour plates that slip out of line when you crash.
- All sound and music is made in code. There are no audio files.

## How it was built

TypeScript, Vite, three.js, `postprocessing` and WebAudio. The steering,
collision and chase code is our own, on a fixed 120 Hz step, with no physics
engine. The models were made by script in Blender (`tools/blender`). The
repository starts at 1:25 PM on 22 December 2026, after kickoff, and the commit
history shows the rest.

## Controls

| Key | Action |
|---|---|
| `A` `D` or arrows | Steer |
| `Space` | Drift. Let go for a kick of speed |
| `S` | Brake |
| `Q` or `H` | Horn |
| `E` | Use the held upgrade |
| `R` | Restart |
| `Esc` | Pause |

Gamepads and touch screens work too.

## Credits

Fonts: Passion One, Khand, Kalam and DM Mono, all under the SIL Open Font
Licence. Full list in [CREDITS.md](CREDITS.md). Sijjy and everyone in the game
are fictional.

Team: **[names and Devpost handles]**

## Links

- Repository: <https://github.com/Junaid2-7777/Out-For-Delivery>
- Live game: **[address]**
- Video: **[address]**

## The video

The rules ask for 60 to 90 seconds, showing the product working in real time,
on YouTube, Loom or Vimeo. One command films it:

```
npm run dev                                          # in another terminal
node tools/film.mjs --fresh --live your-address.app  # needs ffmpeg and Chrome
```

It writes `media-out/out-for-delivery-trailer.mp4` and refreshes the pictures in
`docs/media/`. It picks the busiest moments itself, so run it again after the
game changes. `--only summary,grudge` re-shoots single scenes, and `--fps 30`
is quicker. Close other games and browsers first: on a busy machine it can take
ten minutes or more. Check that the length it prints is between 60 and 90.

What is on screen is the real game at its true speed. The rides are steered by
the test rider in `tools/pilot.ts`, and frames are saved one by one so they are
smooth. In the two AI scenes the rider pulls over so that the run ends. AI replies are real; they are recorded once and played back after
exactly as long as they first took. The captions are added on top.

## The final thirty minutes

**5:15, deploy** (exact steps and expected output in [12-deploy.md](12-deploy.md))
- [ ] `npm run build` and `npm test` pass, and `main` is pushed
- [ ] The repository is public
- [ ] Deploy to Vercel. Build command `npm run build`, output folder `dist`
- [ ] Set `ADAPTION_API_KEY` on the import screen, without a `VITE_` prefix. If
      it is added later, redeploy so it is picked up
- [ ] Attach the domain (promo code from `#claim-domain`)

**5:22, smoke test in a private window on the live address**
- [ ] `/api/ai` shows `{"live":true}`
- [ ] A run starts, a delivery lands, `R` restarts, the console has no errors
- [ ] A review is marked `live`
- [ ] It opens and steers on a phone

**5:28, video**
- [ ] Film it again with `--live` and the real address, and watch it once with
      the sound off
- [ ] Our own plan also wants the browser's address bar in view. The tool cannot
      film that. If there is time, screen-record ten seconds of the live site and
      add it, keeping the total under 90 seconds
- [ ] Upload as public or unlisted, and open the link in a private window

**5:35, submit**
- [ ] Paste the text above, both links and the pictures from `docs/media/`
- [ ] Put the live address and video link in `README.md` and here, and push
- [ ] The rules ask for the AI models, agents and APIs used. The models in the
      game are named above. **[Add the AI tools used to build it, in your own
      words, and answer any AI question on the form truthfully]**
- [ ] Every teammate is added on Devpost and is in the Discord server
- [ ] Press submit by 5:40, then open the project page and check it. The hard
      cutoff is 6:00 PM IST
