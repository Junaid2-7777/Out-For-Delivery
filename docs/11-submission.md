# 11. Submission

Text to paste into Devpost, and the last half hour. Items in **[brackets]** are
for the owner to fill in. The rest was checked against the code and
[05-ai-design.md](05-ai-design.md) on 22 December 2026.

## Name and tagline

**Out for Delivery**: the food is hot. The city is not happy.

## In 100 words

You ride a scooter for Sijjy, a made-up ten-minute delivery company. Street
dogs, a traffic cop, an angry uncle in a hatchback and a rival rider all chase
you while you try to get dinner to the right door. Steer, drift, squeeze through
traffic, and lead your chasers into each other.

AI writes the orders, the reviews and the grudges, and it changes how you play:
a cop you keep losing in one place may wait there next time. Press any line
marked live to see what the AI was told and how long it took. Without the AI,
the whole game still works.

## In 300 words

Ordering dinner in ten minutes is easy. Being the person who has to bring it,
through traffic, dogs, potholes and a one-star review, is not. Out for Delivery
puts you on that side of the app.

It is a top-down 3D arcade game that runs in the browser. The scooter speeds up
by itself; you steer, drift and brake. Near misses and drifts raise your pay.
Crashes and bites cut it. Chasers crash too, so lead them into traffic or into
each other. Each drop can offer an upgrade, such as nitro, dog biscuits or a
decoy bag. A run is short and `R` restarts at once. There are four modes: Shift,
a Daily Shift that is the same city for everyone, Rush Hour, and a Free Ride
with no chasers.

The AI writes the shift and never rides in it. It invents orders whose traits
change how you must ride. It turns your own habits into grudges, and each grudge
picks a real tactic from a fixed list for the next run. It never sets stars, pay
or tips.

You do not wait for it. While you ride, the game asks for a review for each way
the delivery could end, then shows the one that came true. If a reply is late,
fails or breaks the rules, local writing takes its place.

You can check this yourself. Every live line has a small mark. Press it and the
paper turns over to show the facts the AI was given, the words that match them,
the model, and the measured time.

The city looks like a screen print that moves: flat inks, halftone shadows, and
colour plates that slip when you crash. All sound and music is made in code. It
was built from scratch during LARPATHON.

## How the AI is used

**In the game.** The game calls the **Adaption Labs** API through its own small
server function. `qwen4-35b-a3b` answers first. If it fails or takes more than
1.5 seconds, `deepseek-v4.1-flash-1017` joins in, and the first valid answer
wins. Everything stops at 6 seconds.

| It writes | What that changes |
|---|---|
| Orders | Traits from a fixed list change the ride: fragile food, cash at the door, a quiet street |
| Reviews | One is prepared for each possible ending, using what really happened on the way |
| The debrief and grudges | Each chaser met picks a tactic from its own list for the next run |
| The daily headline | Words only. The date decides the city, so the day is the same for everyone |

- **It is given** an anonymous summary of the run: zones, counts, results and
  riding habits. No account, no location, and nothing the player typed.
- **It returns** short JSON. The browser and the server both check it. Code
  decides stars, pay and tips.
- **When it is missing**, about 65 local orders and a set of local lines fill in.
  They never carry the live mark. The game is complete with no key.
- **Limits.** The provider allows about 25 requests a minute for the whole key.
  With several players at once, some lines will be local.
- **The proof sheet** joins a word to a fact when the two share a term. It does
  not claim to show how the model reasoned.

**While building it.** AI coding tools helped write the code, the art scripts and
these documents, under the owner's direction.
**[Owner: confirm this, name the tools you used, and answer any AI question on
the form in your own words.]**

## Built with

TypeScript, Vite, three.js, pmndrs `postprocessing`, WebAudio, Blender (models
made by script), the Adaption Labs API, and a Vercel function for the key. The
steering, collision and chase code is our own, on a fixed 120 Hz step, with no
physics engine.

Fonts are under the SIL Open Font Licence; see [CREDITS.md](CREDITS.md). Sijjy
and everyone in the game are fictional.

## How to test it

1. Open the live address, or run it locally: `npm install`, `npm run dev`, then
   <http://localhost:5173>. Use a recent Chrome, Edge, Firefox or Safari with
   WebGL 2. There is no login.
2. Choose **Start shift**. Pick up the order, follow the arrows and drop it off.
3. Press `Space` in a corner and let go for a kick of speed. Press `Q` near dogs.
4. Finish the run. On the last page, press the line that says how many lines were
   **written live by AI**, or press `I`, to turn over the proof sheet.
5. Press `R`. The chasers you met bring a grudge to the next run.
6. To play without AI, run it locally with no key. Everything still works.

If the last page has no live strip, no live line arrived in that run. Play
another. For live lines on your own copy, put `ADAPTION_API_KEY` in `.env.local`.

| Key | Action |
|---|---|
| `A` `D` or arrows | Steer |
| `Space` | Drift round sharp corners |
| `S` | Brake |
| `Q` or `H` | Horn |
| `E` | Use the held upgrade |
| `N` | City map |
| `I` | Proof sheet |
| `R` | Restart |
| `Esc` | Pause |

Gamepads and touch screens work too.

## The pictures

One command captures the README's looping GIFs into `docs/media/`. It needs
Chrome, ffmpeg and `npm run dev` in another terminal:

```
node tools/gifs.mjs --fresh            # every clip again
node tools/gifs.mjs                    # only the ones that are missing
node tools/gifs.mjs --only menu,proof  # just these
```

They show the real game at its true speed, steered by the test rider in
`tools/pilot.ts`. The jump starts on the harbour road, and the monsoon clip asks
for night and rain through the address. The proof sheet is filmed only when a
live AI line really arrived; otherwise that clip is skipped and the tool says so.

## The video: an open decision

**The rules list a 60 to 90 second demo video (YouTube, Loom or Vimeo) as
required on submission.** See [01-hackathon.md](01-hackathon.md); demo clarity is
also 10% of the score. The owner has chosen GIFs only so far. GIFs may not meet
that rule, so this is a risk the owner should accept knowingly.

- [ ] **[Owner: keep GIFs only, or record 60 to 90 seconds of the live site]**

The quickest way to meet it is to screen-record one run on the live address, with
the address bar in view and a press on the proof sheet at the end.

## Only the owner can do these

- [ ] Team names and Devpost handles: **[names]**. Everyone is registered on
      Devpost and in the Discord server
- [x] Live address: **https://out-for-delivery-six.vercel.app**
- [ ] Video link, or a decision to go without: **[link]**
- [ ] The AI tools used to build it, in your own words: **[tools]**
- [ ] The repository, <https://github.com/Junaid2-7777/Out-For-Delivery>, is public
- [ ] The key is in Vercel's settings as `ADAPTION_API_KEY`, with no `VITE_`
      prefix, and the site was deployed again after that
- [ ] The domain, if one was claimed: **[domain]**
- [ ] Any eligibility question on the form, such as age or student status

## The last half hour

**5:15, freeze**
- [ ] `npm run build` and `npm test` pass, and `main` is pushed
- [ ] Capture the GIFs, look at each one, and push them
- [ ] Deploy. Build command `npm run build`, output folder `dist`

**5:30, check the live address in a private window**
- [ ] `/api/ai` shows `{"live":true}`
- [ ] A run starts, a delivery lands, `R` restarts, the console has no errors
- [ ] The last page shows a live line, and its proof sheet opens
- [ ] It opens and steers on a phone

**5:40, submit**
- [ ] Paste the text above, add the links and pictures, and press submit
- [ ] Open the project page and check it. The hard cutoff is 6:00 PM IST
