# 03. Game design

All numbers here are starting values. Tune them by playing.

## Pitch

You ride a scooter for **Sijjy**, a quick-delivery app that promises
everything in ten minutes. The scooter never stops. You steer, you drift, you
drop orders, and the city chases you for it: street dogs, a traffic cop, an
angry uncle in a car and a rider from a rival app. Chasers crash into traffic
and into each other. Last as long as you can and earn as much as you can.

## Pillars

1. **Hands first.** The scooter is fun to throw around an empty map. Every
   other system sits on top of that.
2. **Readable chaos.** Each chaser follows one clear rule, so the player can
   plan, and deliberately fails in entertaining ways.
3. **Risk pays.** Near-misses, drifts and wrecks build a multiplier. Playing
   safe scores badly.
4. **Short runs, instant restart.** One to three minutes. `R` restarts in
   under a second, with no menu.
5. **The city remembers.** Grudges and ratings persist in the browser and
   change the next run.

## The fiction, kept small

- **Sijjy** is the app you ride for. Its slogan is "Sijjy it." Its colour is
  hot pink.
- **Fatafat** is the rival app. Its riders wear yellow.
- You have no name and no backstory. The only writing in the game is on order
  cards, reviews and chaser taunts, and the AI writes most of it.

See "Name origin" at the end of this document.

## Core loop

```
spawn at the Sijjy store with an order
  -> ride to the customer (arrow + ring on the ground)
     -> chasers accumulate as heat rises
        -> reach the drop zone: bank the multiplier, earn cash
           -> five seconds of calm: pick 1 of 3 upgrades
              -> next order appears (pickup, then drop)
                 -> repeat until busted or wrecked
                    -> shift summary: earnings, reviews, new grudges
                       -> R to ride again
```

A run should produce a first chase within 15 seconds and a first delivery
within 40.

## Controls

| Action | Keyboard | Notes |
|---|---|---|
| Steer | `A` / `D` or arrow keys | Wide, calm bends. Input ramps over 140 ms, so a tap is a nudge |
| Drift | `Space` (hold) | For sharp corners: grip drops, the back slides out, turn rate nearly triples |
| Brake | `S` or down arrow | Optional. Needed only for cash orders and tight lanes |
| Horn | `Q` or `H` | Scatters dogs and pedestrians for a moment, and raises heat |
| Use pickup | `E` | Fires the held active upgrade, if any |
| Restart | `R` | Instant |
| Pause | `Esc` or `P` | |

The scooter **accelerates on its own**. This is the Pako model. It makes the
game playable with one hand on the first keypress, and it suits digital keys
better than a throttle.
On a phone the left thumb steers from wherever it lands: 6 px of still centre,
56 px to full lock, gentle near the middle, and the centre closes in when the
thumb turns back so a reversal never waits. While the drift button is held the
same thumb counts for more (full lock at 38 px). A gamepad stick is shaped the
same way.

## Handling

The scooter is a point with a heading and a velocity.

1. Split velocity into a forward part and a sideways part along the heading.
2. Each step, shrink the sideways part by a grip factor. High grip feels
   planted; low grip slides.
3. Holding drift lowers grip and raises turn rate at once. Releasing it restores
   grip over a quarter of a second, which is what makes a drift "catch", and the
   turn rate eases down over 0.18 s, so the nose never snaps.
4. Plain steering is wide and gets wider with speed; sharp corners belong to the
   drift. The bend is 3 m in radius at 6 m/s, 5 m at 10, 8 m at 14, 12 m at 18
   and 20 m at 26 (nitro). A street is 12 m between walls, so a junction can
   still be swept without a drift, with about half a second to choose the moment
   at full speed and more after a touch of brake. On nitro it wants the drift.
   At 18 m/s a right-angle turn takes 15 m of road plain and 9 m in a drift.
   Near a standstill steering is as quick as it ever was, to get off a wall.
   A drift held too long is held back before the nose can spin round.
5. Sliding bleeds speed, so a drift is a trade: tighter line, slower exit.

| Value | Start at |
|---|---|
| Top speed | 18 m/s (65 km/h); 26 m/s with nitro |
| Engine acceleration | 20 m/s² |
| Turn rate, normal / drifting | 2.1 rad/s up to 6 m/s, 1.5 at 18, 1.3 at 26 / 4.3 rad/s |
| Grip, normal / drifting | 9 / 2.6 (sideways velocity multiplied by `exp(-grip * dt)`) |
| Grip recovery after a drift | 0.25 s |
| Sideways speed that counts as a skid | 3 m/s (marks, smoke, sound) |
| Body lean | up to 24 degrees into the turn |
| Drift release | a slide held 0.22 s kicks +4 m/s for 0.45 s; 0.6 s kicks +6.5 m/s for 0.7 s |

Walls and vehicles deflect, they never trap. The nose is led along whatever it
points into, on the side of the held key (or the more open side), and 40% of a
square hit becomes speed along the wall. Bars return to centre in 50 ms.

Only near head-on hits cost a scooter segment: closing at 23 m/s with a
vehicle, or 18.5 m/s with a wall, which needs a boost. For 0.8 s after a big-air landing
a wall is only a bump.

Live values are in `src/game/config.ts`, which wins over this table. Top speed
is now 18 m/s, 26 with nitro.

## The city

A seaside city, 450 m by 430 m, on a grid of 10 m tiles (`src/world/map.ts`).
Most of it was added to the east and south of the first 300 m square, whose
coordinates did not change, so the spawn and the first minute are the same
place. A beach closes the west side, and a railway viaduct runs north to south
through the middle with ten underpasses to lose a chaser in. Crossing the city
at top speed takes about 25 seconds, but orders pair a pickup with doors nearby,
so no delivery is a commute.

| Zone | What it is | How it plays |
|---|---|---|
| **Main road** | A wide cross-junction with a signal and steady traffic | Fast. Near-miss heaven. Jumping the red light raises heat |
| **Market lane** | A narrow lane with stalls, crates and pedestrians | Slow and tight. Great for shaking the car. Dangerous with dogs |
| **Colony** | Residential back lanes with speed breakers and a gate | Dog territory. Speed breakers give small jumps |
| **Underpass** | A short tunnel under the flyover | A line-of-sight break: chasers lose you here |
| **Maidan** | An open dusty ground with a cricket game | Off-road cut-through. Low grip, wide drifts |
| **Sijjy store** | Your hub, in pink | Spawn point and one of the pickup points |
| **Jhinga Bandar** | The fishing harbour: basins, jetties, trawlers and a big yellow crane | Two 10 m gaps of water with kickers on both sides |
| **Chandan Pol** | The old town, washed blue, round a stepped tank called Saat Seedhi Kund | Alleys only two wheels fit through, cloth shades overhead |
| **Baadal Park** | Glass offices on striped lawns, and a building site that has been ready since 2019 | Wide, fast, open lawns; a kicker each side of the reflecting pool |
| **Chakkar Maidan** | The fair: big wheel, big top, carousel, helter-skelter | Open dust and a stunt lane over three retired autos |
| **Mela Bazaar, mill lines, fisher lanes** | A second market street, saw-tooth sheds and more back lanes | The links between the new districts, with alleys through the sheds |

**Kickers.** Eleven ramps throw the scooter, always along the way their arrows
point. Air time over 0.6 s pays a Big air multiplier. Coming down short over
water is a splash: 15 damage to the parcel, half the speed, and you are back on
the last dry spot, rolling. It never ends a run.

**Alleys** are 4.7 m wide between their walls. Scooters and dogs take them
freely; traffic never does and the uncle's car goes round.

Every district has its own pickup counters and doorsteps; the lists are
`pickups` and `drops` in `map.ts`. Tests check that all of them can be reached,
that no road ends in a wall, that every order stays short, and that nothing
solid stands on the line the route arrows follow.

**Ambient traffic** follows the road lanes on rails: cars, auto-rickshaws, a
bus and the odd cyclist. Traffic is an obstacle for you and a weapon against
chasers.

**Street furniture** is mostly breakable: crates, cones, plastic chairs and
water drums fly on contact and cost a little speed. Buildings, the bus and a
cow in the road are solid.

## Heat

Heat is the chase level, shown as five flame pips at the top of the screen.

- It rises slowly with time, and in steps when you jump a signal, ride the
  wrong way, hit a vehicle, use the horn near a chaser or complete a delivery.
- It starts at 1, gains 0.024 a second and 0.42 per delivery, so the cop arrives
  after about 20 seconds.
- It never falls during a run, except through one upgrade.
- Each level adds chasers:

| Heat | What joins |
|---|---|
| 1 | A dog pack in whichever dog territory you enter |
| 2 | The traffic cop |
| 3 | The angry uncle. The rival, whenever there is a bag worth stealing. A second dog territory wakes |
| 4 | A second cop |
| 5 | A second uncle. Everything respawns faster, and roadblocks appear on the main road |

**Overtime** builds from 35 to 85 seconds into a shift: chasers close up faster,
the uncle charges more often, respawns shorten, and three chasers may press at
once instead of two.

### Specials: the late shift

From 58 seconds in, at heat 4 or more, somebody sends everybody. The regulars
peel off and one named group comes instead, called out as it sets off:

| Special | Who |
|---|---|
| **Flying squad** | Three police bikes |
| **Dog parade** | Every pack near you, off its territory, for 10 seconds |
| **Wedding convoy** | Three uncles |
| **Fatafat fleet** | Three rivals, all after the same bag. Needs an order in hand |

- The run's seed picks who comes first, then they take turns.
- One lasts 16 seconds, or until everyone in it is wrecked. The next comes 13
  seconds later. At heat 5 they run to a timetable, a new one every 26 seconds.
- The crew grows by one every second time, up to five. From the fourth on, every
  other one is a **double act**: VIP motorcade (police and cars), Baraat with
  dogs, Fatafat police escort, or the whole neighbourhood. Those last three
  seconds longer and pay half as much again.
- Outlasting one pays Rs 150, and Rs 50 more each time. Leaving none standing
  pays double.
- The usual limit of two or three pressing at once still holds.

### Never a dull street

If nothing has happened for 3 seconds, the director makes something happen: a
nearby uncle charges, the closest sleeping pack wakes, or three strays with no
address come out of a side street just up the road and melt away afterwards. A
charge or a leap that only just misses you counts as a close call. There are
never more than 22 chasers alive; sleeping packs out of sight give up their seats.

### The first shift

Somebody's very first shift meets one new kind of chaser per delivery: dogs, then
the cop, the rival and the uncle. Heat is held at 3 until the third delivery. The
first order goes right at Station Road and left at the college, so the first
corner comes within a few seconds. From the second shift the normal director
runs. The Daily Shift never does this: it is the same for everyone.

### Night falls

Every shift starts in low evening sun. Dusk begins about 35 seconds in and it is
full night by 1:20. Street lamps, headlights and the cop's beacon become the only
light. It gives each run a visible arc, and staying out late looks like it.
Rush Hour starts at dusk.

### The director

Pacing follows the Build Up, Peak, Relax cycle from Left 4 Dead's director.

- **Build up:** chasers spawn off-screen, always with a warning sound and an
  edge arrow. Nothing ever appears on screen or kills you from off screen.
- **Peak:** no new spawns while three or more chasers are within 15 m.
- **Relax:** a delivery stuns nearby chasers for a moment and blocks spawns
  for five seconds. This is when you choose an upgrade.

Rubber-banding is limited to spawn distance and a small top-speed change. It
is never a hidden burst of speed next to the player.

## The chasers

Each chaser has **one targeting rule**, taken from the way Pac-Man's ghosts
differ, and each has a built-in weakness.

### Street dogs

- **Rule:** swarm. They flock (separation, cohesion, alignment) and follow a
  flow field toward you.
- **Trigger:** entering their territory at speed, or using the horn nearby. A
  slow, quiet pass does not wake them.
- **Effect:** a bite slows you, shakes the order and breaks your multiplier.
  Dogs do not damage the scooter.
- **Pounce:** inside 3.6 m a dog leaps, committed. If you turn away he lands on
  his chin and tumbles. A sliding back wheel sweeps dogs aside, so drifting
  shakes a pack. Whoever does bite tumbles off afterwards.
- **Weakness:** they give up at the edge of their territory, they lose you
  round tight corners, and biscuits stop them.
- **Count:** four to six per pack.

### The traffic cop

- **Rule:** pursue. He aims at where you will be in about 0.6 seconds, and
  tries to pull alongside.
- **Effect:** if he stays within 3 m of you for 1.5 seconds while you are
  under 9 m/s, you are **busted** and the run ends. At speed the ring fills in
  2.6 seconds, falling to 1.4 in overtime; it drains when you pull clear. A ring fills around you
  as a warning. In the first 45 seconds the ring takes 1.4 times as long, and
  in somebody's first two shifts twice as long, easing off between 70 and 130
  seconds. Police do not damage the scooter: a ram fills a third of the ring,
  rising to 70 percent late in a shift.
- **One rescue per run:** the first time the ring fills he drops his challan book,
  nearby police wobble and the scooter leaps away. The second time is the end.
- **Way out:** the kick at the end of a held drift knocks 40% or 70% off the
  ring and leaves him spinning.
- **Weakness:** he turns tighter than plain steering but not than a
  drift, and he reacts a fraction late, so a sharp drift through traffic puts a car between you.

### The angry uncle

- **Rule:** charge. He drives straight at your current position, fast.
- **Trigger:** heat 3.
- **Effect:** a ram is a heavy hit to the scooter and usually ruins the
  order.
- **Weakness:** he is slow to react, brakes late and turns far wider than a
  drift. He cannot follow you
  into the market lane without wrecking himself.

### The rival rider

- **Rule:** intercept. He rides to your **drop zone**, not to you, and waits
  in your path. Once he sees you coming he cuts across to meet you.
- **Entrance:** always on the second order, whatever the heat, setting off from
  near the customer's door. After that he needs heat 3.
- **Effect:** passing within arm's reach (2.9 m) side on steals the order. You
  have twelve seconds to touch him and take it back, which adds 0.5 to the
  multiplier, or the order is lost. He flees at about four fifths of your speed,
  and the pointer leads to him.
- **Weakness:** he turns tighter than plain steering but not than a drift, so
  he can be out-drifted, and a
  stolen order makes him the one being chased.

### Shared behaviour

- A reaction delay of 0.15 to 0.3 seconds and a limited turn rate. This is
  what makes chasers overshoot and collide.
- Chasers that lose sight of you ride to the last place they saw you and
  search for three to five seconds.
- A chaser hit hard enough is **wrecked**: it spins out, smokes, and is out
  for the rest of the heat level. Wrecks pay cash and feed the multiplier.

## Orders

An order has a customer, a dish, a note, a time limit, a tip and up to two
**traits**. Traits come from a fixed list, and each changes how you ride.

| Trait | Example | Rule change |
|---|---|---|
| Fragile | Birthday cake | Order condition drops twice as fast |
| Hot | Biryani | The tip decays faster with time |
| Cold | Ice cream | Shorter time limit; no tip if late |
| Spill-prone | Soup, chai | Long drifts damage the order |
| Heavy | 20-litre water can | Slower turning, but you ram harder |
| Smelly | Fish fry | Dogs wake from further away |
| Quiet please | "Baby sleeping, don't honk" | Horn near the drop costs the tip |
| VIP | Office party order | Triple tip; heat rises a step on pickup |
| Cash | Cash on delivery | You must come to a full stop in the drop zone for 1.5 s |

Most drops are ride-through: cross the ring and it is delivered. Cash orders
are the exception, and they are the tensest moments in the game.

**Order condition** is a bar from 100 to 0. Hard impacts, bites and big
landings reduce it. It scales the tip, and at zero the food is ruined: no pay,
and a bad review.

The first order of every run is hand-written and simple, so a run starts with
no waiting. It can be battered but not ruined, and the last scooter segment
holds for the first minute until something has been delivered. After the first
delivery the next pickup is always along MG Road, in the old town or the tech
park, except in the Daily Shift and on the very first shift.

## Upgrades

After each delivery, time slows and you pick **one of three**. Each adds a
verb or changes a rule; none is a bare stat increase.

| Upgrade | Type | What it does |
|---|---|---|
| Nitro | Active | A short boost. Refills from near-misses |
| Biscuit packet | Active | Scatters biscuits; dogs stop to eat |
| Air horn | Passive | The horn stuns dogs and makes traffic swerve |
| Oil bottle | Passive | Drifting leaves a slick that spins chasers out |
| Decoy bag | Active | Drop a fake order; the rival and dogs go for it |
| Handbrake turn | Passive | Tap drift at speed for an instant 180 |
| Wheelie | Active | Slip through gaps one tile narrower for two seconds |
| Long arm | Passive | Deliver from further away without entering the ring |
| Thermal bag | Passive | The multiplier does not decay; turning is slightly slower |
| Bone | Active | Throw it at a chaser; the dog pack chases them |
| Helmet | Passive | Survive one extra heavy hit, and whoever rams you is wrecked too |
| Tatkal pass | Passive | Red lights add 0.3 to the multiplier and no heat |

Build three for the first playable version: **Nitro, Biscuit packet, Oil
bottle**. Add the rest in table order.

## Scoring

The score is **earnings in rupees**.

- **Delivery pay** = base fare + tip. The tip scales with time left and order
  condition, and trait bonuses apply.
- **Multiplier**, shown as one number beside the scooter with a decay ring:
  - near-miss with a moving vehicle: +0.1
  - a drift held for over a second: +0.1 per second
  - a chaser wrecked: +0.5
  - a chaser wrecked by another chaser: +1.0
- A hit **halves** the multiplier. A delivery **banks** it: the pay is
  multiplied and the multiplier resets to 1.
- Two chasers who wreck each other both pay cash, but the multiplier rises once.
- A delivery banked at x2, x3 or x5 pays Rs 50, 100 or 150 more. x3 also
  refills the held upgrade, and x5 repairs one segment. The first perfect drop
  of a shift also repairs one.
- Wrecks also pay a flat bonus.
- Survival time is shown but is not the score. Hiding earns nothing.

## What the screen tells you

Two lanes carry everything loud (`src/ui/callout.ts`), one thing at a time in
each. A louder message replaces a quieter one, and old news is dropped.

- **The middle lane** sits above the rider, or below when riding up the screen,
  so it stays off the road ahead. On a tall phone it is always below. It shows a lost scooter segment with
  its cause, the late-shift banner, the flame word, new places and small news.
- **The right edge** shows the first meeting with each kind of chaser in a run:
  face, kind, name, what they do and how to beat them, plus the saved grudge.
  Later arrivals get a small label that starts with the kind. Goal cards share
  this lane.
- **Flames have words:** Calm, Noticed, Wanted, Hunted, Everyone, Even the cows.
  Each new high in a run is stamped once.
- **The last segment** prints "One more hit!" on the scooter card and keeps the
  red edge on.
- **The slip** shows the place, distance, clock and live pay. The customer's
  note opens for about three seconds when the food is collected. The clock and
  the bag bar appear only once there is food.
- **The pay bubble** rides behind the scooter and changes ink at x2 and x3. On
  delivery the sum prints beside the rider and flies into the price tag.
- **The ending stamp** waits 0.45 seconds and lands in the lower third, so the crash is seen.

## How a run ends

| Ending | Cause | Shown as |
|---|---|---|
| **Busted** | The cop holds alongside you until the ring fills | The scooter upright, the cop pulled up beside it, then a challan |
| **Wrecked** | The scooter takes three heavy hits | The scooter on its side, wheel spinning |
| **Deactivated** | Three orders failed (late, ruined or stolen) | "Your Sijjy account has been deactivated" |

Every ending names its cause and the chaser responsible. The first playable
version has only Busted and Wrecked.

## The shift summary

Told in beats, not as a wall of text (`src/ui/summary.ts`).

1. **Whoever stopped you** fills the screen for 1.75 seconds and says the line
   they will remember. If nobody did it, the cow gives a witness statement; an
   account closed by three failed orders gets Sijjy Support. Any key or a tap
   skips it. `R` restarts at once, here and at every later point.
2. **Cause**, then a two-ink **evidence photo** of the crash, taken from the
   real frame 0.2 seconds after the end (`src/render/photo.ts`).
3. **The money** counts up under the shift's title, then "New best!" lands.
4. **The prize**, turning in its new paint, or the loyalty card.
5. **One review**: the lowest-rated, and the latest of those.
6. **The grudge**: the face steps back from the portrait into its place on the
   same poster, with the other chasers met in small frames beside it. After a
   prize the Ride again button says Put it on.

It is one poster (`src/ui/sheet.ts` paints it): what stopped you, what it paid
and Ride again on the paper side, the face, prize and review on the ink side. The
slab between them is blue for busted, red for wrecked, pink for deactivated and
marigold for clocking out. Phones get one long sheet with Ride again always at
the foot. The first loyalty stamp lands 1560 ms after the sheet opens, and the
`tally` event fires with it, or at once if the player skips ahead.

Any key jumps the count to its end. Order lines, goals, the other reviews and
the support note with its tip are folded under Full receipt. A small "live"
mark shows on text the AI wrote; nothing is marked when it did not. Copy result
puts the share text and a square poster on the clipboard, or only the text
where pictures are not allowed.

## Modes

| Mode | What it is | When |
|---|---|---|
| **Shift** | The standard run | First playable |
| **Daily Shift** | One seed per calendar day, the same for everyone, with the day's city conditions. One scored attempt, then free retries. Shares as text | After the core is solid |
| **Rush Hour** | Starts at heat 3 with double traffic and double pay | Stretch |
| **Free Ride** | No chasers. Explore and practise | Cheap; add with the menu |

## One more try

Nothing here makes the rider stronger, and nothing delays a restart.

- **Loyalty card.** Everything ever earned fills a ten-stamp card. New riders
  start with a Rs 100 joining bonus on it. Twelve levels alternate paint (eight
  liveries, all with the pink S) and pocket items: start the shift holding
  biscuits, a decoy or a bone, or with the handbrake turn. A prize is put on
  at once, and the Garage on the title changes it: a shelf of tins
  and toys beside the real scooter on a turntable, wearing whatever tin is
  looked at, won or not. Each pocket item brings a toy
  everyone can see: a paper kite in tow, drifts that print rangolis, a nodding dog
  on the box, or ribbons. Restarting mid-run still
  keeps the money. Prices are in `src/play/progress.ts`.
- **Shift goals.** Three dares per run, one easy (Rs 75), one medium (Rs 150),
  one hard (Rs 250), from 35 in `src/play/progress-goals.ts`. Unfinished goals
  stay on the card for three runs. Free Ride has none.
- **Nearest goal.** The summary picks whichever of best score, next prize or
  half-done goal is closest, and says how far off it is.
- **Daily Shift.** The attempt counts from its first finished order, so a
  restart cannot erase it. After that it is practice. Everyone gets the same
  goals and no pocket item. Days in a row build a streak.

## Persistence

One versioned JSON blob in `localStorage`:

- best earnings, per mode and per day,
- rider rating and total deliveries,
- up to five **nemeses**: a name, how the last meeting ended, one learned
  tactic, a grudge line,
- a small picture of how you ride: most-visited tiles, left or right turn
  bias, where you usually lose chasers,
- unlocked scooters and paint jobs,
- settings.

Nothing leaves the browser except the anonymous riding summary sent to the AI.

## Onboarding

**The first question.** The very first Start asks once: "Show me how" (the
introduction, then lessons) or "Just ride" (neither). The answer is remembered, and
"Show me how again" in How to play brings both back. Every lesson can be skipped at
once with X or a tap.

**The introduction.** The first shift on a browser opens with five printed
panels over the live city, 8.8 seconds in all: You, The city, One bag and one
clock, the four chasers with one verb each, Go. Any key or tap turns the page;
holding for half a second or pressing Escape skips the lot. It never plays by
itself again, and it can be replayed from How to play. Pressing
Enter or tapping while the city is still loading counts as Start.

**Lessons.** There is no tutorial level. `src/ui/lesson.ts` waits for the moment
a control helps, asks for one thing, and ends with a tick: steer at the first
bend, hold drift in a sharp corner, let go for the kick, squeeze past traffic, honk at
dogs that are close, ride into the ring, use an upgrade once it is charged. The
brake is taught only on a cash order near the drop. One lesson shows at a time;
one that is ignored steps aside for a while. What has been learned is kept in
the browser, and learning something unprompted counts.

**How to play** is one sheet on the title and in pause: the chasers and how to
beat each, controls for keys, touch and gamepad, and the rules.

## Accessibility and comfort

- Screen shake and slow motion each have an off switch.
- Chasers are distinguished by shape and sound, not colour alone.
- A reduced-motion setting removes camera roll and speed zoom.
- Text never falls below 14 px, and timers use tabular figures.

## Name origin

Sijjy is a made-up company. The name is a play on how one well-known food
delivery brand's name was, by Junaid's account, mispronounced at a press meet
by a Kerala politician. A Manorama News clip of a press statement about online
food delivery exists; we could not confirm the pronunciation from text.

Keep the joke in the name and nowhere else. The game, the site and the video
do not name, show or imitate the politician, do not reference what that press
statement was about, and do not use the real brand's name, logo or orange.
