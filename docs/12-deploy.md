# 12. Deploy runbook

For the final stage only, after the feature freeze (see
[07-build-plan.md](07-build-plan.md)). Run the commands in Git Bash from the
repository root. The project owner does every step marked **Owner**, because
those need their account or their key.

What goes up: `npm run build` into `dist/`, plus one function, `api/ai.ts`.
`vercel.json` holds the settings, so nothing in the dashboard needs changing.

## 1. Before you deploy

| Command | Expected |
|---|---|
| `git status --short` | No changed files under `src`, `api`, `public` or `index.html` |
| `npm run build` | Ends with `built in ...`. The chunk size warning is fine |
| `npm test` | All tests pass |
| `grep -rlE "ADAPTION_API_KEY\|adaptionlabs" dist` | Prints nothing |
| `git ls-files .env.local` | Prints nothing |
| `git push origin main` | `main -> main` |
| `git status -sb` | First line is `## main...origin/main`, with no `ahead` |

## 2. Deploy (Owner)

Import from GitHub. It builds exactly what was pushed.

1. Open <https://vercel.com/new> and import `Junaid2-7777/Out-For-Delivery`.
2. Leave the framework as Vite and the root directory as `./`.
3. Open **Environment Variables**. Name: `ADAPTION_API_KEY`. Value: the owner
   pastes the key here, from their own copy. Never put it in chat, in a command
   or in a file that git tracks, and never add a `VITE_` prefix.
4. Press **Deploy**. Expect a green build in a minute or two, a function listed
   as `/api/ai`, and an address ending in `.vercel.app`.
5. For the custom domain: **Settings > Domains > Add**, then follow the DNS
   lines it shows.

From now on every push to `main` deploys by itself.

Do not run the `vercel` command inside this folder instead. It uploads the
folder as it is on disk, including unfinished work and `.claude/worktrees`.

**Key added or changed later?** Settings > Environment Variables, save it for
Production, then Deployments > the latest one > **Redeploy**. A running
deployment does not pick up a new value.

## 3. Check it

```
SITE=https://your-address.vercel.app
```

| Command | Expected |
|---|---|
| `curl -s $SITE/api/ai` | `{"live":true}`. `false` means the key is missing: see above |
| `curl -s -o /dev/null -w "%{http_code}\n" $SITE/` | `200`. `401` means Deployment Protection is on for this address: use the production address |
| `curl -s -X POST -H "Origin: https://other.example" -d "{}" $SITE/api/ai -w " %{http_code}\n"` | `{"fallback":true} 403` |
| `curl -s -X POST -H "Content-Type: application/json" -d '{"kind":"daily","condition":"dog_day","weekday":2}' $SITE/api/ai` | `{"ok":true,"source":"live",...}`. This uses one AI call |
| `curl -sI $SITE/ \| grep -i cache-control` | `public, max-age=0, must-revalidate` |
| `curl -sI $SITE$(curl -s $SITE/ \| grep -o '/assets/[^"]*\.js' \| head -1) \| grep -i cache-control` | `public, max-age=31536000, immutable` |

`{"live":true}` only says that a key is present. The daily call proves that it
works. If that one says `{"fallback":true}`, wait a minute and try once more: the
provider allows about 25 calls a minute.

Then, in a private window and on a phone: the title appears, a ride starts, an
order is delivered, `R` restarts, a review is marked `live`, and the browser
console has no errors.

## 4. Roll back

| Problem | Do this |
|---|---|
| The new version is broken | Project overview > **Instant Rollback** > confirm. It takes seconds. The Hobby plan can go back one version |
| The first deployment is broken | There is nothing to go back to. `git revert <commit>`, build, push |
| The AI misbehaves | Delete `ADAPTION_API_KEY` in the settings and redeploy. The game carries on with its own lines |
| The key leaked | Revoke it at the provider first, then add a new one and redeploy |

After an Instant Rollback, new pushes do **not** go live. To switch that back
on, open **Manage** on the production tile and promote the fixed deployment.
A rollback also brings back the environment values that version was built with.

## Good to know

- The function's limits live in memory: 16 calls at once per visitor, then one
  every four seconds, and about 22 calls a minute to the provider in total. Each
  running copy counts separately, so the provider's own limit is the real cap.
- A request from another website is refused. A script that sends no `Origin` is
  not, but it can only get game text, because the prompts stay on the server.
- There is one page. Settings travel in the query string, so `/?mode=rush` works
  and an unknown path is a plain 404.
