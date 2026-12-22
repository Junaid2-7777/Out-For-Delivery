# Out for Delivery

> You ride for Sijjy. The food is hot, the promise is ten minutes, and the whole
> city wants a piece of you.

![Dogs and a traffic cop chase the scooter](docs/media/chase.gif)

**Play it now: <https://out-for-delivery-six.vercel.app>**

**You are a delivery rider. Everyone is chasing you. Get dinner there anyway.**

- **Ride:** the scooter speeds up by itself. You steer, drift and squeeze
  through traffic to pick up an order and drop it before its timer runs out.
- **Get chased:** street dogs, a traffic cop, an angry uncle in a hatchback and
  a rival rider all want you. Lead them into traffic, or into each other.
- **Get remembered:** an AI writes the customers, their reviews and the grudges.
  A chaser with a grudge brings a new tactic to your next run.

It plays in the browser with a keyboard, a gamepad or a touch screen. `R`
restarts at once. Built from scratch during LARPATHON on 22 December 2026.

| | |
|---|---|
| ![The start menu prints itself in and changes modes](docs/media/menu.gif) | ![A crash becomes a single printed frame](docs/media/impact.gif) |
| ![Jumping the harbour ramps](docs/media/jump.gif) | ![A chase at night in the monsoon](docs/media/monsoon.gif) |
| ![A live AI line turns over to show how it was written](docs/media/proof.gif) | ![The end of a run, with whoever caught you](docs/media/ending.gif) |

<img src="docs/media/phone.gif" width="280" alt="The game on a phone, with thumb controls">

## Play it locally

```
npm install        # Node 22.12 or newer
npm run dev
```

Open <http://localhost:5173>. The game is complete without any key. To switch the
live AI writer on, put an Adaption Labs key in `.env.local`:

```
ADAPTION_API_KEY=your-key
```

| Key | Action |
|---|---|
| `A` `D` or arrows | Steer. The scooter accelerates by itself |
| `Space` | Drift. Hold a slide, let go for a kick of speed |
| `S` | Brake |
| `Q` or `H` | Horn |
| `E` | Use your held upgrade |
| `R` | Restart |
| `N` | City map |
| `Esc` | Pause |

## How the AI works

The AI writes the shift and never rides in it. It writes the orders, a review
for every delivery, and the grudges your chasers carry into the next run. The
grudges pick real tactics, so the cop you keep losing in the underpass will be
waiting there.

Nothing ever waits for it. Reviews are written while you are still riding to the
door, for each way the delivery could turn out, so the right one is ready the
moment you arrive. Every call has a timeout, a validator and a local fallback,
and text written by the live AI is marked as live. See [docs/05-ai-design.md](docs/05-ai-design.md).

## Built with

TypeScript, Vite, three.js, pmndrs `postprocessing`, WebAudio, Blender, and
Adaption Labs hosted inference. Design notes are in [docs/](docs/README.md).
The submission text and the one-command GIF tool are in
[docs/11-submission.md](docs/11-submission.md). Fonts and licences are in
[docs/CREDITS.md](docs/CREDITS.md). To put it online, follow
[docs/12-deploy.md](docs/12-deploy.md).
