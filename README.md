# Dinner Plan

A small app for planning dinners by protein. You say how many days of each protein you want
this week (or month), pick dishes from your own recipes, and tick them off as you cook.

It is free, has no accounts, and keeps your data on your own devices.

## What it does

- **Plans.** A plan is a week (7 dinners) or a month (one dinner a day until the same date
  next month). You share its days out between protein groups: "1 day of beef, 1 day of
  chicken, 5 days of chicken or tofu or fish".
- **Recipes.** Your own recipes, each under one main protein, with an optional photo,
  ingredients, steps and a link to a video or web page.
- **Choose your food.** For each protein group you pick recipes until the group is full.
  "Surprise me" fills the rest at random.
- **Cooking through a plan.** Dishes are not tied to days: a plan is a list you tick off.
  If you ate leftovers instead, swap a dish for them. Dishes you never cooked can be carried
  over into the next plan.
- **Grocery list.** Built from the dishes you have not cooked yet, with the same ingredient
  merged into one line.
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

## Publishing

The app is plain files, published with GitHub Pages:

1. Push to `main`.
2. In the repository on GitHub: **Settings → Pages → Source: GitHub Actions**.

Every push to `main` then builds and publishes the app (`.github/workflows/deploy.yml`).
