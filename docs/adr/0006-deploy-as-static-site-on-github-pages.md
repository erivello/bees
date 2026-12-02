# 0006. Deploy as a static site on GitHub Pages

- Status: Accepted
- Date: 2026-12-02
- Supersedes: —
- Superseded by: —

## Context
Bees has no accounts, saves or server logic: everything runs in the browser. The repository already lives on GitHub. The user asked for GitHub Pages or Cloudflare Pages, and wants every merge to `main` published automatically.

## Decision
We will build Bees as a static site with Vite and publish it to GitHub Pages (`erivello.github.io/bees`) from a GitHub Actions workflow on every push to `main`.

## Alternatives considered
- **Cloudflare Pages** — equally suitable; kept as a compatible alternative that can be added later without code changes.
- **Vercel or Netlify** — PR previews, but another service to manage for no current need.
- **A backend server** — nothing needs one.

## Consequences
- The site is served under the `/bees/` sub-path, so Vite's `base` and every asset URL must respect it.
- Models and audio are fetched as static files; their size directly affects mobile load time.
- Any future feature needing a server (accounts, saved inspections) needs its own decision.
