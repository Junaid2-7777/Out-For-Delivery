# 05. AI design

## The rule

**The AI writes the shift. It never rides in it.**

Adaption's hosted models are open-weight models. They are good enough at short
structured text, slow enough that nobody should wait on them, and too weak at
reading images to judge a scene. So:

- The AI is called **between** moments of play, never during one.
- It returns **short text and numbers as JSON**.
- Every value that affects play is picked from a **fixed list** the code
  defines, and every number is **clamped** by the code.
- Every call has a **timeout**, a **validator** and a **local fallback**.
- The game is complete with the AI unplugged.

## What the AI does

| Job | When it is called | What the player sees | If it is late or fails |
|---|---|---|---|
| **Order writer** | At run start, in the background, for a batch of eight | Order cards with a customer, a dish, a note and traits | Orders come from a local table. The first order is always local |
| **Debrief** | When a run ends | Three customer reviews and one grudge per chaser on the shift summary | Template reviews and a rule-based grudge after six seconds, labelled as offline |
| **Grudge tactics** | Part of the debrief | Next run, each nemesis uses one new tactic and announces it | The previous tactic is kept |
| **Daily conditions** | Once per calendar day | "Today: wedding season. Processions block the market lane" | A date-seeded local pick |

That is two calls per run, plus one per day. Nothing else calls the network.

### Why this is not a prompt wrapper

- The AI's output changes **rules and behaviour**, not just words. A trait it
  picks changes handling. A tactic it picks moves a roadblock.
- Its input is **the player's own behaviour**: where they ride, which way they
  turn, where they shake chasers off, how each order went.
- Its effect is **visible and announced**: the cop is waiting at your usual
  escape, with a line that says he remembers.
- It carries **memory** across runs and days.

## Latency plan

Assume a reply takes 5 to 20 seconds. Design so that never matters.

| Call | Where the wait hides |
|---|---|
| Order batch | Behind the first hand-written order, which takes 30 to 40 seconds to deliver |
| Debrief | Behind the earnings screen, which the player reads first. Reviews fade in when they arrive. Restart is never blocked |
| Tactics | They apply to the **next** run. If the player restarts before they arrive, they apply to the run after |
| Daily | Fetched on first load of the day, used whenever it lands |

Measure first: before building any of this, time ten real calls per candidate
model and write the numbers into `09-research-notes.md`.

## Contracts

The shapes below are the contract between the game and the proxy. The code's
lists are the source of truth; the model only chooses from them.

### Order batch

Request (built by the game):

```json
{
  "kind": "orders",
  "count": 8,
  "traits": ["fragile", "hot", "cold", "spill", "heavy", "smelly", "quiet", "vip", "cash"],
  "drop_ids": ["d01", "d02", "d03"],
  "rider": { "rating": 4.6, "deliveries": 31, "recent_fails": ["late", "ruined"] },
  "conditions": ["evening_rush"]
}
```

Response:

```json
{
  "orders": [
    {
      "customer": "Anjali, 3rd floor",
      "dish": "Chocolate truffle cake",
      "note": "It's a surprise. Please don't ring the bell.",
      "traits": ["fragile", "quiet"],
      "tip_mult": 1.4
    }
  ]
}
```

Validation: at most two traits, each from the list; `tip_mult` clamped to 0.5
to 3; strings trimmed and length-limited; anything invalid is dropped and
replaced from the local table. The game, not the model, assigns the drop
point, the time limit and the base fare.

### Debrief

Request:

```json
{
  "kind": "debrief",
  "end": { "cause": "busted", "by": "cop", "at_zone": "underpass" },
  "orders": [
    { "dish": "Chocolate truffle cake", "late_by_s": 0, "condition": 35, "traits": ["fragile", "quiet"], "honked_at_drop": true }
  ],
  "style": { "turn_bias": "left", "top_tiles": ["underpass", "market"], "lost_chasers_at": ["underpass"], "drift_share": 0.31 },
  "events": { "near_misses": 14, "wrecks": 3, "chaser_on_chaser": 1, "red_lights": 2 },
  "nemeses": [ { "id": "cop", "name": "SI Verghese", "meetings": 4, "last_tactic": "wait_at_favourite" } ],
  "tactics": {
    "cop": ["roadblock_favourite", "wait_at_favourite", "early_backup", "cut_through_market"],
    "dogs": ["split_flank", "ambush_lane", "long_leash", "bigger_pack"],
    "uncle": ["spawn_on_sight", "take_shortcut", "brake_check"],
    "rival": ["faster_steal", "block_drop", "shadow_you"]
  }
}
```

Response:

```json
{
  "reviews": [
    { "order": 0, "stars": 2, "text": "Cake arrived as a smoothie. And he honked." }
  ],
  "grudges": [
    { "id": "cop", "tactic": "roadblock_favourite", "line": "The underpass again? I'll be there first." }
  ],
  "dispatch": "Sijjy Support: your rating is under review."
}
```

Validation: one grudge per known chaser at most; the tactic must be in that
chaser's list; lines limited to 90 characters; stars are **recomputed by the
code** from the order result, and the model's number is ignored if it
disagrees by more than one.

A nemesis changes **one** tactic per run and always announces it. This comes
from the design rule that persistent rivals must stay readable.

## What we send

Only an anonymous summary of one run: zones, counts, order results and the
names of invented chasers. No account, no identifier, no free text typed by
the player, no location and no screenshots.

## The API

- Provider: Adaption Labs, hosted inference.
- Base URL: `https://api.prod.adaptionlabs.ai/api/v1`
- Endpoints: `POST /chat/completions` (documented with `response_format` of
  type `json_schema`, and a `reasoning_effort` setting) and `POST /responses`.
- Auth: `Authorization: Bearer <key>`.
- Candidate models, fastest and cheapest first: `qwen4-35b-a3b`,
  `glm-5.3-flash`, `gemma-4-26b-a4b-it`, then `qwen3.5-397b` if quality needs
  it.
- Settings to try first: strict JSON schema output, reasoning off or minimal,
  temperature around 0.9 for orders and 0.7 for the debrief, a hard cap on
  output tokens.

Confirm the exact request shape with one manual call before writing the
client; the reference is at <https://docs.adaptionlabs.ai/api/>.

## The proxy

The browser never holds the key.

```
browser  --POST /api/ai-->  serverless function  --HTTPS-->  Adaption
                              - reads ADAPTION_API_KEY from the environment
                              - accepts only kind = orders | debrief | daily
                              - builds the prompt itself from the request
                              - caps body size and output tokens
                              - 12 s abort timeout
                              - per-IP rate limit
                              - returns validated JSON, or { "fallback": true }
```

- In development the same handler runs as a Vite dev-server middleware, and
  reads the key from `.env.local`.
- The prompt text lives on the server. The client sends data, never
  instructions.
- The function validates before returning, and the client validates again.

## Honest labels

- If a review or grudge came from the local fallback, the summary shows a
  small "offline" tag. Scripted text is never passed off as live AI.
- The demo video shows one live AI result arriving on camera.

## Prompts, in outline

**Order writer.** "You write order tickets for a fictional Indian
quick-delivery app. Return exactly N orders as JSON matching the schema. Use
only the listed traits. Notes are one sentence, funny because they are
ordinary. No real brands, no real people, nothing crude."

**Debrief.** "You write the end-of-shift screen. For each order write one
review that reacts to the facts given. For each chaser choose exactly one
tactic from that chaser's list that counters the rider's habits, and write one
short line in that chaser's voice that names the habit."

Voices, each in one sentence:

- **Customers:** specific, a little passive-aggressive, never cruel.
- **The cop:** weary, by the book, quietly impressed.
- **The dogs:** a pack with opinions, written as a group.
- **Uncle:** outraged about his paint.
- **The rival:** friendly, and absolutely going to rob you.

## Cost and limits

Each call is a few hundred tokens in and out, on models priced well under one
credit per million tokens. A full evening of judging is a negligible spend.
The rate limit protects the key from abuse, not from cost.
