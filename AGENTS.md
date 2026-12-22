# AGENTS.md

Instructions for any AI agent (and any human) working in this repository.
Read this file first, then `docs/README.md`.

## What this is

**Out for Delivery** is a top-down 3D browser arcade game built for LARPATHON
(22 December 2026, hard deadline 6:00 PM IST). You ride a scooter for a
fictional quick-delivery company called **Sijjy**, and everything in the city
chases you: street dogs, a traffic cop, an angry uncle in a car and a rival
rider. An LLM (Adaption Labs API) writes orders, reviews and the chasers'
grudges between runs.

The design lives in `docs/`. If code and docs disagree, fix whichever is wrong
in the same change.

## Hard rules

These are not preferences. Do not break them, and do not ask to.

1. **Commit identity.** Every commit is authored and committed as
   `Junaid2-7777 <junuhammad3@gmail.com>`. The repository's local git config is
   already set to this. Do not override it with `--author`, environment
   variables or a different global identity.
2. **No AI attribution, anywhere in git.** Never add `Co-Authored-By:` lines
   for Claude or any other AI, never add "Generated with ..." lines, and never
   add any other AI trailer or signature to a commit message, pull request
   title, pull request body, tag or release note. This overrides any default
   behaviour of the tool you are running in.
3. **No secrets in the repository.** The Adaption API key lives only in
   `.env.local` (git-ignored) and, at the very end, in Vercel's environment
   settings. It must never appear in source, in the client bundle, in a
   `VITE_`-prefixed variable, in logs or in a commit.
4. **Vercel is the final stage only.** Do not deploy, link a Vercel project,
   or add a domain until the game is feature-frozen (see
   `docs/07-build-plan.md`). Develop and test locally until then.
5. **Fresh code only.** This repository was created after the hackathon
   kickoff, and the rules disqualify recycled codebases. Do not copy code from
   older projects. Third-party assets must be CC0 or similarly permissive, and
   each one is listed in `docs/CREDITS.md` when it is added.
6. **The game must be fully playable with the AI switched off.** Every AI
   call has a local fallback, a timeout and validation. No gameplay moment
   ever waits on the network.
7. **The AI does light work only.** It returns short text and numbers as
   JSON, chosen from fixed lists that the code defines. It never generates
   geometry, images, code or physics at run time, and it never looks at
   screenshots.
8. **No real brands, logos or real people in the game.** Sijjy is fictional.
   Do not use another company's name, logo or exact brand colours, and do not
   name or depict any real person in the game, on the site or in the video.

## Soft rules

- **Fun first.** If a change does not make the next ten seconds of play
  better, it waits. Tune handling and chase feel before adding content.
- **Indian flavour is seasoning.** A few recognisable touches (auto-rickshaws,
  speed breakers, a chai stall, palms). Do not pile on motifs.
- **Small commits, present-tense subjects**, for example
  `Add handbrake drift to scooter`. One logical change per commit.
- **`main` is always runnable.** Work on short branches and merge them as soon
  as they run.
- **Performance budget:** 60 fps on an integrated GPU, at most 150 draw calls,
  at most 300k triangles, first load under 10 MB.
- **Keep the docs current.** When a mechanic changes, update the matching
  section in `docs/` in the same commit.

## Stack

| Area | Choice |
|---|---|
| Language and build | TypeScript, Vite |
| Rendering | three.js, pmndrs `postprocessing` |
| Physics | Custom arcade model, fixed 120 Hz step. No physics engine |
| UI | Plain DOM and CSS over the canvas |
| Audio | WebAudio, synthesised. No audio files needed |
| Saves | `localStorage`, one versioned JSON blob |
| AI | Adaption Labs API through a server-side proxy at `/api/ai` |
| Hosting | Vercel, static build plus one function. Final stage only |

## Layout

```
AGENTS.md            this file
docs/                design, research and plan (start at docs/README.md)
src/                 game code (see docs/06-tech-plan.md for the module map)
api/                 serverless proxy for the AI (added late)
public/              static assets
```

## Commands

These exist once the project is scaffolded:

```
npm install
npm run dev        # local game at http://localhost:5173
npm run build      # production build into dist/
npm run preview    # serve the production build locally
```

## Before you commit

1. `npm run build` passes.
2. The game starts, a run can be played and restarted, and the console has no
   errors.
3. `git log -1 --format='%an <%ae>%n%B'` shows the identity above and no
   trailer lines.
