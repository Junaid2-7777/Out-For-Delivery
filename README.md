# Out for Delivery

> You ride for Sijjy. The food is hot, the promise is ten minutes, and the whole
> city wants a piece of you.

A top-down arcade chase game for the browser, set in a small coastal town that
looks like a screen print come alive. Street dogs, a traffic cop, an angry uncle
in a hatchback and a rival rider all chase you while you try to drop orders on
time. Runs last one to three minutes. `R` restarts instantly.

Built from scratch during LARPATHON on 22 December 2026.

## Play it locally

```
npm install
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
| `Esc` | Pause |

## How the AI works

The AI writes the shift and never rides in it. It writes the orders, a review
for every delivery, and the grudges your chasers carry into the next run. The
grudges pick real tactics, so the cop you keep losing in the underpass will be
waiting there.

Nothing ever waits for it. Reviews are written while you are still riding to the
door, for each way the delivery could turn out, so the right one is ready the
moment you arrive. Every call has a timeout, a validator and a local fallback,
and AI text is labelled live or offline. See [docs/05-ai-design.md](docs/05-ai-design.md).

## Built with

TypeScript, Vite, three.js, pmndrs `postprocessing`, WebAudio, Blender, and
Adaption Labs hosted inference. Design notes are in [docs/](docs/README.md).
