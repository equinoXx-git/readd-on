# Audiophile Optimizer for ReChord

A ReChord HTTP/JSON add-on (`AddonSource`) hosted on the **Cloudflare Pages Free Plan**. It resolves the highest genuine lossy audio stream (Opus / AAC) from YouTube Music and reports actual codec, bitrate, and sample rate without fabricated lossless claims.

> **Note:** ReChord add-ons cannot read Android output devices or modify ReChord's internal equalizer/DSP settings.

## Project Structure

```text
audiophile-optimizer/
├── public/
│   ├── manifest.json          # Static AddonManifest (served at /manifest.json)
│   └── _headers               # Cloudflare Pages static headers (JSON Content-Type, CORS, 10m cache)
├── functions/
│   ├── search.js              # Pages Function: GET /search
│   └── stream/
│       └── [id].js            # Pages Function: GET /stream/:id
└── README.md
```

## Cloudflare Pages Deployment (Free Plan)

Cloudflare Pages serves `public/` as static files over **HTTPS** (`https://<project>.pages.dev`) and automatically deploys `functions/` on the free tier (`100,000` requests/day, no paid services or external backends required).

### Option 1: Git Integration (Recommended)
1. Push this repository to GitHub or GitLab.
2. In the Cloudflare Dashboard, go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Configure the build settings:
   * **Framework preset:** `None`
   * **Build command:** *(leave empty)*
   * **Build output directory:** `public`
   * **Root directory:** `audiophile-optimizer` (if deploying from the `Add-ons` repo root)
4. Deploy. Cloudflare Pages automatically provisions HTTPS on `https://<project>.pages.dev`.

### Option 2: Direct CLI Upload (Wrangler)
From inside `audiophile-optimizer/`:
```bash
npx wrangler pages deploy public --project-name=audiophile-optimizer
```
*(Run only when you are ready to publish; requires Cloudflare login.)*

### Cloudflare Security Setting
* Ensure **Bot Fight Mode** / Under Attack challenges are **not** blocking `User-Agent: ReChord/v...`, as ReChord requires direct JSON responses (`<= 4 MiB`, no HTML challenge pages).

## Setup in ReChord

1. Open ReChord → **Settings → Sources → Add source**.
2. Paste your Cloudflare Pages URL:
   * `https://<project>.pages.dev` (or `https://<project>.pages.dev/manifest.json`)
3. ReChord validates `/manifest.json` over HTTPS and adds **Audiophile Optimizer (YouTube Music)**.
4. Optionally open the source's **Quality** picker to choose between `Highest Available (Opus / AAC)`, `Opus`, or `AAC`.

## Updating

1. Edit `public/manifest.json` (bump `"version"`) or `functions/*.js`.
2. Push to Git (or re-run `wrangler pages deploy public`).
3. ReChord caches manifests for **10 minutes** (`MANIFEST_TTL_MS`), so updates propagate automatically without reinstalling the app or re-adding the source.
