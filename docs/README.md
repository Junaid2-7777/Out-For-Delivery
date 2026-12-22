# Out for Delivery: design docs

> You ride for Sijjy. The food is hot, the promise is ten minutes, and the
> whole city wants a piece of you.

**Out for Delivery** is a top-down 3D arcade chase game for the browser. You
are a delivery rider on a scooter. Street dogs, a traffic cop, an angry uncle
in a car and a rival rider all chase you while you try to drop orders on time.
Runs last one to three minutes, restart is instant, and chasers smash into
traffic and each other. Between runs, an AI writes your next orders, your
customers' reviews and the grudges your chasers now hold against you.

## Read in this order

| Doc | What it answers |
|---|---|
| [01-hackathon.md](01-hackathon.md) | What we are entering, how it is judged, what the judges like |
| [02-idea-pool.md](02-idea-pool.md) | Every idea we considered, and why this one won |
| [03-game-design.md](03-game-design.md) | The game: loop, controls, chasers, orders, scoring, modes |
| [04-visual-direction.md](04-visual-direction.md) | How it looks and sounds |
| [05-ai-design.md](05-ai-design.md) | What the AI does, when, and what happens when it is slow |
| [06-tech-plan.md](06-tech-plan.md) | Stack, architecture, physics, rendering, performance |
| [07-build-plan.md](07-build-plan.md) | Milestones against the clock, cut order, demo video, submission |
| [08-stretch-ideas.md](08-stretch-ideas.md) | What to add if we get ahead of schedule |
| [09-research-notes.md](09-research-notes.md) | Sources behind the decisions |
| [10-game-feel-research.md](10-game-feel-research.md) | Numbers for handling, juice, pacing and retention |
| [11-submission.md](11-submission.md) | Text for Devpost, the trailer tool and the last thirty minutes |
| [12-deploy.md](12-deploy.md) | Putting it online, checking it and rolling it back |
| [CREDITS.md](CREDITS.md) | Third-party assets and their licences |

## Highlights

1. **Fun in ten seconds.** The scooter accelerates on its own. You steer and
   drift. There is nothing to learn before the first chase.
2. **Chaos you cause.** Chasers are deliberately imperfect. They overshoot
   corners, hit traffic and wreck each other, and every wreck pays you.
3. **Four chasers, four rules.** Each one hunts in a different, readable way,
   so escaping is a skill and not luck.
4. **Orders change how you ride.** A fragile cake, a smelly biryani that
   attracts dogs, a cash order that forces you to stop: each order is a small
   rule change.
5. **The city remembers you.** Chasers keep grudges in your browser. The cop
   who lost you at the flyover waits there next time, and says so.
6. **AI that never makes you wait.** The AI writes orders, reviews and
   grudges between runs. During play it is never on the critical path.
7. **A city that was screen-printed.** Few inks, halftone shadows pinned to the
   street, plates that slip out of register when you crash, and night falling
   over the sheet as the shift wears on.

## One-line answers for the judges

- **The real problem:** getting anything delivered, or getting anywhere, on an
  Indian street: dogs, traffic police, impatient drivers and impossible
  ten-minute promises.
- **How you actually handle it:** you read the street, pick your line, keep
  your cool and occasionally take the wrong side.
- **Why AI:** it turns each run into a different shift, and it gives the
  chasers memory.
