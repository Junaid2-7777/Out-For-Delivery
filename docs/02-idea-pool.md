# 02. The idea pool

Every idea we considered, in the order we considered it, with the reason it
was kept or cut. The scores at the end are judgement; none of these was
playtested.

## What we learned to want

The idea changed shape as we went. By the end the requirements were:

1. **Action first.** Fun in the hands within ten seconds, and still fun on the
   fifth run.
2. **No big story.** There is no time to write or stage one.
3. **AI does light work.** Text and numbers, between runs. The hosted
   open-weight models are slow enough that nobody should wait on them, and too
   weak at reading images to judge a scene.
4. **Indian in subject, not in decoration.** Recognisable, without piling on
   motifs until it is tiring to look at.
5. **Good-looking without being loud.** A small place, lit well.

## Round 1: AI in the loop

| Idea | Pitch | Verdict |
|---|---|---|
| Kahan Ho? | Your mother video-calls; a vision model inspects the camera frame to see if your background matches your lie | Cut. It depends on fast, accurate image reading |
| Don't Hang Up | A scammer has your grandfather on the phone; you can only intervene physically in the house | Cut. Two chatting agents; little action |
| One More Reel | You fall into your phone at 2 AM; the feed builds levels to bait you | Cut. Weak AI role, crowded theme |
| Log Kya Kahenge | A rumour spreads through wedding guests; stop it reaching your parents | Cut. Stereotype risk, weak moment-to-moment play |
| Waitlist 47 | Cross a packed station and train after a failed ticket booking | Cut. Largest asset list of all |
| Lights Out | Hostel stealth at 2 AM against a warden who studies your runs | Cut. The AI changes nothing a rule could not |

## Round 2: fun first

| Idea | Pitch | Verdict |
|---|---|---|
| Waterlogged | Surf a mattress through a flooded city to keep your attendance | Cut. Needs generated board models at run time |
| Machhar | One mosquito, one electric racket, and each mosquito is bred to beat you | Cut. Hunting a tiny target frustrates |
| Good Boys | Cycle home at night and win over the street dogs chasing you | **Kept as a thread.** Dog chases and browser memory survive into the final game |

## Round 3: the dog game and friends

| Idea | Pitch | Verdict |
|---|---|---|
| Gali Ka Sher | Speed is noise; freeze to be sniffed; befriend each lane's alpha | Folded in. Too slow-paced on its own |
| One Night Fight | Exam night; your syllabus attacks in hordes on your desk | Ranked 4th. Reliable but a familiar genre |
| No Dues | A boss dungeon through the admin block, collecting signatures | Cut. Needs the most hand-made content |
| Jiska Bat | Street cricket against the kid who owns the bat and rewrites the rules | Cut. Thin |
| Group Project | A solo co-op game where your teammates do nothing | Cut. Not enough action |

## Round 4: boss rush

| Idea | Pitch | Verdict |
|---|---|---|
| Pin Drop Silence | A schoolboy fights teachers whose attacks are their catchphrases | Cut. Humanoid bosses are costly; hitting teachers looks bad |

## Round 5: Indian arcade

| Idea | Pitch | Verdict |
|---|---|---|
| Carrom roguelite | Trick-shot carrom in runs, with special strikers | Cut. Deep, but not action |
| Kabaddi raid | Tag defenders and escape while chanting into the microphone | Cut. Many animated people |
| Holi turf war | Paint a white neighbourhood with water guns | Cut. Paint tech and bots are risky |
| Kite fight | Cut rival strings over sunset rooftops | Cut. AI has nothing to do |
| Horn OK Please | Stack absurd cargo on a lorry and drive without toppling | Cut. 3D stacking physics is fragile |
| Baraat | A wedding procession that grows like Snake | Cut. Thin |
| Diwali rooftop war | A twin-stick shooter where every weapon is a firework | Cut. No problem to anchor it |
| Lagori | Seven stones: knock the stack, rebuild it under fire | Cut. Many animated people |

## Round 6: universal settings

| Idea | Pitch | Verdict |
|---|---|---|
| Seven | Each weekday is a colossus; one arrow, one hit | Ranked 2nd. Great retry loop; bosses need careful tuning |
| 3 AM | A small light against swarming nightmares | Merged with One Night Fight |
| Pack | The dog chase in a rain-lit city | Folded in |
| Static | Defend a glowing core in a neon arena | Cut. Least original |

## Round 7: classics, re-wrapped

| Idea | Pitch | Verdict |
|---|---|---|
| Pac-Man with street dogs | Wake dogs into a train, grab the biscuits, turn and befriend them all | Ranked 3rd. Safest build; felt too basic |
| Subway Surfers with dogs | A three-lane runner, chased | Cut. Less depth |
| Crossy Road to college | Cross a chaotic road | Cut. AI has nothing to do |
| Angry Birds with a slipper | Fling a slipper at cockroaches | Cut. Slow physics tuning |

## Round 8: richer games, re-wrapped

| Idea | Pitch | Verdict |
|---|---|---|
| Goa Plan | Hades, where each run is another attempt at the trip that never happens | Cut. Too big for one afternoon |
| Death Stranding delivery | Balance a wobbling stack on a scooter through the monsoon | **Kept as a thread.** The delivery premise and cargo care survive |
| Teen Patti roguelike | Balatro with an Indian card game | Cut. A card table is not action |
| Katamari in a bazaar | Roll up everything | Cut. AI has nothing to do |

## Round 9: pure action

| Idea | Pitch | Verdict |
|---|---|---|
| Hot order | A top-down scooter chase where everything hunts you | **Winner.** Renamed Out for Delivery |
| Rash delivery | Road Rash on delivery bikes; riders you kick hold grudges | Cut for build risk. Its grudge idea was kept |
| Gully sixer | Timing-based street cricket against a bowler who learns you | Ranked 5th. Small and shippable, but one-note |

## The final five

Scores out of 10, by judgement.

| Rank | Game | Fun | Replay | AI matters | Can ship | Biggest weakness |
|---|---|---|---|---|---|---|
| 1 | **Out for Delivery** | 8 | 8 | 5, raised by the fix below | 8 | AI was the weakest part |
| 2 | Seven | 7 | 8 | 8 | 7 | Bosses are only fun if hand-tuned well |
| 3 | Pac-Man with street dogs | 7 | 7 | 8 | 9 | Felt too basic |
| 4 | One Night Fight | 8 | 8 | 6 | 8 | A crowded genre |
| 5 | Gully sixer | 7 | 7 | 7 | 8 | One-note, modest visuals |

## Why Out for Delivery

- It is the only candidate whose fun comes from **systems** and not from
  hand-made content: chasers, traffic and pile-ups create new moments every
  run.
- It reuses the two threads that survived every round: **being chased by
  dogs**, and **delivery**.
- It is top-down, so characters are small and cheap to animate.
- Its AI weakness has a fix borrowed from the dog game and from Rash delivery:
  **chasers that remember**. Between runs the AI rewrites one tactic per
  chaser against the way you actually ride, and tells you so.

## Threads carried forward from cut ideas

| From | What we kept |
|---|---|
| Good Boys, Gali Ka Sher | Dog packs, speed and the horn as noise, biscuits, memory saved in the browser |
| Pac-Man with street dogs | One distinct, readable hunting rule per chaser |
| Death Stranding delivery | Order condition: crash hard and the food is ruined |
| Rash delivery | Named rivals with grudges that persist |
| Seven | A daily hook tied to the real calendar (the Daily Shift) |
| One Night Fight | Hiding AI latency inside something the player is doing anyway |
