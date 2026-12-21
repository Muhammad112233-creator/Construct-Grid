# CONSTRUCT GRID — Deploy to GitHub Pages

Publish your own working copy of CONSTRUCT GRID as a free public website (HTTPS included, which
also enables the offline PWA install). No backend or paid service is involved.

## Step 1 — Create a GitHub account and repository

1. Sign up at https://github.com (free).
2. Click **+** (top right) › **New repository**.
3. Name it e.g. `construct-grid`, keep it **Public**, tick **Add a README file**, press
   **Create repository**.

## Step 2 — Upload the project

**Easy way (no git needed):**
1. Open your repository page, click **Add file › Upload files**.
2. Drag the *contents* of the CONSTRUCT GRID folder into the page (so `index.html` sits at the
   repository root, not inside a subfolder).
3. Press **Commit changes**.

**Command-line way:**
```
cd CONSTRUCT-GRID
git init
git add .
git commit -m "CONSTRUCT GRID v1.0.0"
git branch -M main
git remote add origin https://github.com/Muhammad112233-creator/Construct-Grid.git
git push -u origin main
```

> The texture library is large. If GitHub warns about files over 50 MB, check
> `PACKAGE-MANIFEST.md` — all individual files are far below that limit, so a normal upload works.

## Step 3 — Enable GitHub Pages

1. On your repository page: **Settings** (tab at the top).
2. In the left sidebar click **Pages**.
3. Under **Build and deployment**: Source = **Deploy from a branch**.
4. Branch = **main**, folder = **/ (root)**. Press **Save**.
5. Wait ~1 minute. The green banner shows your URL:
   `https://YOUR-NAME.github.io/construct-grid/`

## Step 4 — Open and install

1. Visit the URL — the workspace loads.
2. Open `https://YOUR-NAME.github.io/construct-grid/tests/browser/index.html` to verify everything
   is green.
3. In Chrome/Edge, use the install icon in the address bar to install it as an app. It then runs
   fully offline.

## Notes

- **Offline mode / cache updates:** the service worker caches the app shell. After you push an
  update, visitors get it on the second visit (the cache name `construct-grid-v…` flips). You can
  bump the `APP_SHELL` version in `service-worker.js` to force refreshes.
- **Custom domain:** Settings › Pages › Custom domain (optional; a domain is not required).
- **Private repos:** GitHub Pages on private repositories requires GitHub Pro; use a public repo.
- The site is pure static files — no server code, no environment variables, no API keys.
