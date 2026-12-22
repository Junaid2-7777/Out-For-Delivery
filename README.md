<div align="center">

<a href="https://out-for-delivery-six.vercel.app"><img src="public/og.jpg" width="100%" alt="Out for Delivery: the menu painted on the back of a truck, with a Sijjy rider waiting at the red light"></a>

# OUT FOR DELIVERY

### The food is hot. The city is not happy.

<a href="https://out-for-delivery-six.vercel.app"><img src="https://img.shields.io/badge/PLAY_NOW-ff2e74?style=for-the-badge" alt="Play now" height="44"></a>

![three.js](https://img.shields.io/badge/three.js-2a2050?style=flat-square&logo=threedotjs&logoColor=fff1d8)
![TypeScript](https://img.shields.io/badge/TypeScript-2a2050?style=flat-square&logo=typescript&logoColor=fff1d8)
![Vite](https://img.shields.io/badge/Vite-2a2050?style=flat-square&logo=vite&logoColor=fff1d8)
![Adaption Labs](https://img.shields.io/badge/AI-Adaption_Labs-ffae1f?style=flat-square&labelColor=2a2050)
![LARPATHON](https://img.shields.io/badge/LARPATHON-2026-ff2e74?style=flat-square&labelColor=2a2050)

**[Play](https://out-for-delivery-six.vercel.app)** · **[The game](#the-shift)** · **[The AI](#the-ai-holds-a-grudge)** · **[Controls](#controls)** · **[Run it](#run-it-yourself)** · **[Docs](docs/README.md)**

</div>

---

You ride for **Sijjy**, a ten-minute delivery company that does not exist. Street
dogs, a traffic cop, an angry uncle in a hatchback and a rival rider all want a
piece of you. **Get dinner there anyway.**

![Dogs and a traffic cop chase the scooter](docs/media/chase.gif)

## The shift

| | |
|---|---|
| **Ride.** The scooter speeds up by itself. Steer, drift and squeeze through traffic before the timer runs out. | **Get chased.** Lead them into traffic, or into each other. Near misses and drifts raise your pay. |
| ![Jumping the harbour ramps](docs/media/jump.gif) | ![A crash becomes a single printed frame](docs/media/impact.gif) |
| **Survive the night.** Headlights, monsoon rain and wet roads. | **Face the damage.** Whoever caught you gets the last word. |
| ![A chase at night in the monsoon](docs/media/monsoon.gif) | ![The end of a run, with whoever caught you](docs/media/ending.gif) |

Four ways to ride: **Start Shift**, a **Daily Shift** that is the same city for
everyone, **Rush Hour**, and **Free Ride** with no chasers.

## The AI holds a grudge

The AI writes the shift. It never rides in it.

| It writes | What that changes |
|---|---|
| **Orders** | Fragile food, cash at the door or a quiet street change how you must ride |
| **Reviews** | One for each way the delivery could end, written while you are still riding |
| **Grudges** | Each chaser you met picks a real tactic for your next run |

- **You never wait for it.** Late, broken or missing replies are replaced by local writing.
- **You can check it.** Press any line marked *live* to see what the AI was told and how long it took.
- **It is optional.** The whole game works with the AI switched off.

![A live AI line turns over to show how it was written](docs/media/proof.gif)

More in [the AI design notes](docs/05-ai-design.md).

## Looks like a print. Moves like a chase.

Flat inks, halftone shadows, and colour plates that slip when you crash. The menu
is painted on a truck at a red light, and it drives off when you start. All sound
and music is made in code.

<div align="center">

<img src="docs/media/menu.gif" width="66%" alt="The menu on the truck, which drives away when the ride starts"> <img src="docs/media/phone.gif" width="24%" alt="The game on a phone, with thumb controls">

</div>

## Controls

| Key | Action |
|---|---|
| `A` `D` or arrows | Steer |
| `Space` | Drift round sharp corners. Let go for a kick of speed |
| `S` | Brake |
| `Q` or `H` | Horn |
| `E` | Use your held upgrade |
| `R` | Restart |
| `N` | City map |
| `Esc` | Pause |

Gamepads and touch screens work too.

## Run it yourself

```
npm install        # Node 22.12 or newer
npm run dev        # http://localhost:5173
```

No key needed. For live AI writing, put an Adaption Labs key in `.env.local`:

```
ADAPTION_API_KEY=your-key
```

## Engineering at a glance

Every row can be checked in the code.

| Claim | How it works | Where |
|---|---|---|
| **AI never blocks play** | Two models: if the first fails or takes over 1.5 s, the second joins and the first valid answer wins. Hard stop at 6 s, then local writing | [`api/ai.ts`](api/ai.ts), [`src/ai/`](src/ai) |
| **AI output is not trusted** | Short JSON from fixed lists, validated in the browser and again on the server. Code decides stars, pay and tips | [`src/ai/schema.ts`](src/ai/schema.ts) |
| **AI changes play, not just text** | Grudges choose chaser tactics; order traits change how you must ride | [`docs/05-ai-design.md`](docs/05-ai-design.md) |
| **The key stays private** | The browser only talks to our own server function | [`api/ai.ts`](api/ai.ts) |
| **Our own physics** | Fixed 120 Hz arcade step, no physics engine | [`src/game/`](src/game) |
| **The city streams in** | 148 blocks, nearest first, so a ride starts without uploading the whole town | [`src/render/city-stream.ts`](src/render/city-stream.ts) |
| **No audio files** | Engine, siren, rain and music are synthesised with WebAudio | [`src/audio/`](src/audio) |
| **Tested** | 110 automated tests: `npm test` | [`src/`](src) |

**Measured on 22 December 2026** at 1080p on an integrated AMD Radeon: about
6 to 7 ms of GPU time per frame by day and 9 ms on a rainy night, with a median
of 101 to 111 draw calls and about 170k triangles. The first download is about
1.2 MB.

## Under the hood

TypeScript, Vite, three.js, pmndrs `postprocessing`, WebAudio and Blender. The
steering, collision and chase code is our own, on a fixed 120 Hz step with no
physics engine. The AI key stays on the server.

[Design docs](docs/README.md) · [Tech plan](docs/06-tech-plan.md) · [Deploying](docs/12-deploy.md) · [Credits and licences](docs/CREDITS.md)

---

<div align="center">

**Built from scratch for LARPATHON, 22 December 2026.**
<br>Sijjy and everyone in the game are fictional. Please tip your rider.

</div>
