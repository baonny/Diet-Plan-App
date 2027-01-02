# Dinner Plan

A small app for planning dinners by protein. You say how many days of each protein you want
this week (or month), pick dishes from your own recipes, and tick them off as you cook.

It is free, has no accounts, and keeps your data on your own devices.

## What it does

- **Plans.** A plan is a week (7 dinners) or a month (one dinner a day until the same date
  next month). You share its days out between protein groups: "1 day of beef, 1 day of
  chicken, 5 days of chicken or tofu or fish". The groups can still be changed after the
  plan is made.
- **Recipes.** Your own recipes, each under one main protein, with an optional photo,
  ingredients, steps, your own notes and a link to a video or web page. You can search them
  by name or ingredient, copy one, and see how often and when you cooked it.
- **Choose your food.** For each protein group you pick recipes until the group is full.
  "Surprise me" fills the rest, and prefers what you have not cooked for the longest.
- **Cooking through a plan.** Dishes are not tied to days: a plan is a list you tick off.
  A dish can also be swapped for leftovers or for another recipe, marked as "ate out or
  takeout", or taken off the plan. Dishes you never cooked can be carried over into the next
  plan.
- **Grocery list.** Built from the dishes you have not cooked yet, with the same ingredient
  on one line and its amounts added up where they are in the same measure. You can add your
  own items and mark what you already have at home. The app remembers what you usually have
  at home (salt, oil) and the shop you usually buy each thing at, so the list to buy is split
  up by shop.
- **Diary.** What you ate each day, latest first: the dinners you ticked off on your plans,
  and for any other day a line you write yourself. Each day can also hold how you felt, a
  stomach ache or bloating, and a note. A calendar beside the list marks the days with a
  dinner written down and the days that felt bad, to help you spot what caused it.
- **Removing things.** A removed recipe, protein or plan can be restored, or removed for
  good, which cannot be undone.
- **Mac and phone.** The app works offline and can be installed on both. Sync keeps them in
  step through a private GitHub repository that you own.

## Using it

Open the app at `https://<your-github-name>.github.io/Diet-Plan-App/` (see
[Publishing](#publishing)).

To install it, so it opens like any other app and works without a connection:

- **iPhone or iPad (Safari):** tap Share, then Add to Home Screen.
- **Mac (Safari):** choose File, then Add to Dock.
- **Chrome or Edge:** click the install icon in the address bar.

Install first and add your data afterwards: an installed app keeps its own data, separate
from the browser tab.

### Keeping two devices in step

Your data is saved on the device you are using. Sync also keeps a copy in a private GitHub
repository of yours and brings in what you changed on your other device.

In the app, open **Settings → Sync** and follow the three steps there:

1. Make a private repository (for example `dinner-plan-data`).
2. Make an access key for it: a fine-grained personal access token that may read and write
   the **Contents** of that one repository, and nothing else.
3. Paste the repository name and the key into the app.

Do the same on the other device, with the same repository and a new key.

Good to know:

- If you change the same thing on both devices before they have synced, the newer change
  wins. Changes to different things are all kept.
- The repository is also your backup. It holds `data.json` and a `photos` folder, and every
  sync is a commit, so earlier versions can be looked up on GitHub.
- Your diary, with the notes on how you felt, is saved like everything else: on your devices
  and in that private repository, and nowhere else. The app refuses to sync into a
  repository that is public.
- Removing a recipe for good also takes its photo off your devices and out of the `photos`
  folder. GitHub still keeps the photo in the repository's earlier versions.
- The key is saved only on the device. Other websites published under the same GitHub
  account share the app's web address and could read it, so use a key made for this one
  repository.
- Without sync, the data lives only in the browser. Browsers can clear it (Safari does after
  a week without use, unless the app is installed), so connect sync if you care about it.

## Working on it

You need [Node.js](https://nodejs.org) 26. With [mise](https://mise.jdx.dev) it is picked up
from `mise.toml`.

```sh
npm install
npm run dev      # the app at http://localhost:5173
npm run check    # types, lint, formatting and tests
npm run build    # the published files, in dist/
```

### How the code is laid out

| Folder        | What is in it                                                                 |
| ------------- | ----------------------------------------------------------------------------- |
| `src/core`    | The rules, as plain functions with tests. No browser, no network, no React.   |
| `src/data`    | Saving on the device (IndexedDB), the store the screens read from, photos.    |
| `src/sync`    | Sync through GitHub: the client and the engine that pulls, merges and pushes. |
| `src/ui`      | Reusable components and the design tokens (`src/index.css`).                  |
| `src/screens` | One file per screen.                                                          |
| `src/app`     | Start-up, routes and the frame around the screens.                            |

Three ideas hold it together:

- **Everything is a row.** Recipes, plans, dishes and so on are rows with a stamp that says
  when they last changed. Removing something only marks its row, so older plans keep working
  and the removal reaches the other device.
- **A change is a function.** Every change takes the data and returns new data
  (`src/core/types.ts`, `Command`). Nothing else writes rows, which is what makes the rules
  easy to test and Undo simple.
- **Sync is a merge.** Two copies are combined row by row, the newer copy of each row wins
  (`src/core/merge.ts`). The same merge keeps two open tabs from overwriting each other.
  It also tidies up: grocery ticks of plans that ended more than two months ago are dropped,
  by a rule every device applies the same way.

## Publishing

The app is plain files, published with GitHub Pages:

1. Push to `main`.
2. In the repository on GitHub: **Settings → Pages → Source: GitHub Actions**.

Every push to `main` then builds and publishes the app (`.github/workflows/deploy.yml`).
