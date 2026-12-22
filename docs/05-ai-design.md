# 05. AI design

## The rule

**The AI writes the shift. It never rides in it.**

- It returns **short text as JSON**, plus choices from **fixed lists** that the
  code defines. Every number is clamped by the code.
- Every call has a **timeout**, a **validator on both sides** and a **local
  fallback**. The game is complete with the AI unplugged.
- **Nothing waits.** The game reads AI text synchronously, from work done while
  the player was still riding.

## The speculative pipeline

A review has to be on screen the moment the bag changes hands. So it is
written before anyone knows how the delivery went.

| Moment | What is asked for | What it buys |
|---|---|---|
| Page load, and when fewer than three live orders are left | Four orders | At least six orders are always queued. Local ones fill every gap |
| **Pickup** | One review for each of the six outcomes of this exact order | Any ending already has a review |
| **About 90 m out**, roughly five seconds | The three likeliest outcomes again, now knowing the bites, crashes, horn, drifting, lateness and who is chasing | The review mentions what really happened |
| **Delivery** | Nothing. The matching text is picked in the same step | No wait |
| A new kind of chaser, each delivery, last scooter segment, bust ring above 0.35 | A debrief for the shift so far, without an ending | A warm debrief is ready before the crash |
| **The run ends**, 1.7 s before the summary | The debrief with the true ending | Usually lands before the summary is drawn |
| Summary | Nothing | The best debrief so far is shown at once. One update is accepted within 2.5 s |
| First load of the day | A headline for today's city | Local headline until it lands, then cached for the day |

If a quiet order gets a horn at the door, that is its own outcome (`honked`),
because the rider can still do it after the last refresh.

### Keeping results honest

- Every run has a generation number and every order has its own slot and
  `AbortController`. A reply for an old run or an old order is dropped.
- **Stars always come from the code.** The model is never asked for them.
- **Tips always come from the code.** In testing the model invented rules
  ("stalls are tighter on Sundays"), and bad coaching is worse than none.
- Live text carries `source: 'live'`, local text `source: 'offline'`. The
  summary labels them.

### Why this is not a prompt wrapper

- Output changes **behaviour**. A trait changes handling. A tactic moves a
  roadblock in the next run.
- Input is **the player's own riding**: turn bias, drift share, where chasers
  get shaken off, how each order went.
- It has **memory**. A nemesis keeps its name, its count of meetings, how the
  last one ended, and its tactic, and is told not to repeat that tactic.

## The proof sheet

The best trick here is invisible: the words are simply there. So every live line
carries a small register mark. Pressing it (click, tap, `I` or the left
bumper) turns the paper over and shows how that exact line was made:

- **What the model was told**, in the same steps the proxy uses. "Honked the
  whole way" is what the model read; "5 horns" beside it is what the game counted.
- **Threads** from words in the line to the facts that hold them. `link()` in
  `src/ai/ledger.ts` compares word stems. No match, no thread. A thread says the
  word and the fact share a term; it does not claim to show the model's reasoning.
- **The clock**: the full round trip in the browser, and how long before it was
  needed the line was ready. The bar is to scale.
- **The model** name, as the provider answered it.

On the summary one strip prints itself in and adds the shift up: live lines
used, average time per call, the wait, and "See how it was written". If a line
landed after the page opened, the strip says how late instead of claiming 0.0 s.
On the first live summary of a visit it explains itself once, for about three
seconds: tied words light up in the review or grudge on the page, and threads run
down to "It was told" and the facts behind them. Later summaries only light the
words up. On a phone this waits until the strip has been scrolled to.

The marks sit on reviews, grudges, the support message and the shift's title. The
title screen shows today's notice, once a live one has landed on this visit. With
no live lines there is no strip and no threads, and local lines never carry a mark. The ledger adds no AI calls, lives in memory only and
never holds a prompt, a key or an address.

## Fair rules around the model

- **Orders:** the model picks traits, the code limits them. The first two
  orders after the opener have at most one trait and never cash or VIP. Later
  orders have up to two, with at least three orders between cash or VIP ones.
  An order with too many traits is dropped, not trimmed, because its note
  explains all of them. Tip multiplier is clamped to 0.6 to 2.
- **Daily shift:** the date alone picks the city condition and the order
  sequence, so it is the same for everyone. The AI writes only the headline
  and the reviews.
- **Grudges:** exactly one per chaser met. The JSON schema limits the tactic to
  that chaser's list and the validator checks it again. Lines are 90
  characters at most.
- **Text:** markup, links, emoji, real brands, public figures and crude words
  are rejected by a word list. A list cannot catch everything; the prompt asks
  for the same thing.

## Limits we measured

The provider allows about **25 requests a minute per key**, over all models
and all players. One busy player uses roughly ten to fifteen. So:

- The proxy keeps its own count, 22 a minute. Text the player is about to read
  (approach reviews, final debrief) may use all of it. Everything else stops
  at 14.
- After a 429 from the provider the proxy stops calling until the time it was
  told to wait has passed. It does not try the backup: the limit is shared.
- The count is per server instance. The provider's 429 covers the rest.
- Browsers driven by a script (`navigator.webdriver`) do not call the AI unless
  the address has `?ai=1`, so test runs do not eat the allowance.

With several people playing at once, some text will be local. That is by
design.

## The proxy

`api/ai.ts` is one web-standard handler, `Request` in and `Response` out. Vite
runs it at `/api/ai` in dev and preview; Vercel can run it as a function.

- `GET` returns `{ live }` and nothing else: whether a key is configured, not
  whether the provider is up.
- `POST` accepts `orders`, `reviews`, `debrief` and `daily`. The body limit is
  6,000 characters.
- The client sends data, never instructions. Prompts live on the server.
  Strings are flattened to letters, digits and plain punctuation, because
  customer names came from a model in the first place.
- **Hedge:** `qwen4-35b-a3b` answers first. If it fails, or takes over 1.5 s,
  `deepseek-v4.1-flash-1017` joins the race. The first valid answer wins and
  the other is cancelled. Everything stops at 6 s.
- A token bucket limits each address to 40 calls, refilling at 0.7 a second.
  Requests from other sites are refused.
- Success is `{ ok, source, model, ms, data }`. Anything else is
  `{ fallback: true }`. Upstream errors are never passed on.

After three failures in a row the client stops asking for 20 seconds.

## What we send

An anonymous summary of one run: zones, counts, order results and the names of
invented characters. No account, no identifier, nothing typed by the player,
no location, no screenshots.

## Voices

- **Customers:** specific, a little passive-aggressive, never cruel.
- **The cop:** weary, by the book, quietly impressed.
- **The dogs:** a pack with opinions, always "we".
- **Uncle:** outraged about his paint.
- **The rival:** friendly, and absolutely going to rob you.
- **Sijjy Support:** cheerful indifference.

The joke is one ordinary detail, stated calmly. No stereotypes, no real
brands, nothing crude.

## Files

| File | Job |
|---|---|
| `api/ai.ts` | Key, prompts, hedging, limits |
| `src/ai/schema.ts` | Request and reply shapes, validators for both sides |
| `src/ai/client.ts` | Fetch, timeout, back-off, stats |
| `src/ai/writer.ts` | The pipeline above |
| `src/ai/ledger.ts` | Facts, latency and ready time of each live line; ties words to facts |
| `src/ui/proof.ts`, `proof.css` | Live marks, the proof sheet, the summary strip |
| `src/ai/fallback.ts` | 65 local orders, reviews, grudges, tips, headlines |
| `src/save/store.ts` | Versioned save and nemesis memory |
| `src/ai/ai.test.ts` | Hostile output, stale replies, empty network, limits |
| `tools/bench-ai.mjs` | Times each job through the proxy |
