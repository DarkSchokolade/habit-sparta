# Habit Sparta

Minimalist, mobile-first dark-mode Progressive Web App (PWA) for building daily and custom-weekday habits with streaks, permanent milestone badges, and GitHub-style consistency heatmaps.

- **Live App:** https://darkschokolade.github.io/habit-sparta/
- **Storage:** Local-first (`localStorage` + validated JSON export/import backup, zero login required)
- **Stack:** React 19 · TypeScript · Vite 8 · Tailwind CSS v4 · Vitest · ESLint

## Quick Start

```bash
npm install
npm run dev
```

> **Windows PowerShell note:** If PowerShell blocks `npm.ps1`, use `npm.cmd` instead (e.g. `npm.cmd run dev`, `npm.cmd run check`).

## Verification & Scripts

Run the full quality gate before committing or opening a pull request:

```bash
npm run check
```

| Script | Description |
| :--- | :--- |
| `npm run check` | Runs `typecheck`, `lint`, `test`, and `build` in sequence |
| `npm run dev` | Starts Vite local dev server |
| `npm run typecheck` | Strict TypeScript check (`tsc -b`) |
| `npm run lint` | ESLint check across the codebase |
| `npm test` | Runs Vitest unit & component tests |
| `npm run build` | Builds production PWA bundle to `dist/` |
| `npm run preview` | Serves the production build locally |

## Project Docs & Collaboration

To keep AI agents, chat sessions, and contributors aligned:

- [`AGENTS.md`](./AGENTS.md) — Shared rules, architecture boundaries, and our 5-step feature workflow.
- [`docs/SPEC.md`](./docs/SPEC.md) — Product behavior, streak/heatmap rules, and `schemaVersion: 1` data contract.
- [`docs/FEATURES.md`](./docs/FEATURES.md) — Live feature checklist (Shipped, In Progress, Backlog).

## CI & Deployment

- **Pull Requests (`.github/workflows/ci.yml`):** Automatically runs `npm run check` (typecheck, lint, tests, production build) on pull requests targeting `main` (and supports manual `workflow_dispatch`).
- **Dev Preview (`.github/workflows/deploy-dev.yml`):** Manual `workflow_dispatch` workflow. Pick any branch in GitHub's **Use workflow from** dropdown (or supply the optional `ref` input) to deploy to `https://darkschokolade.github.io/habit-sparta/dev/` on the `gh-pages` branch `/dev/` folder. Optional `skip_checks` runs Vite build only for fast WIP previews. Dev builds isolate `localStorage` (`habit-sparta:dev:v1`), show a `DEV` badge in the header, and disable service worker caching so updates show up immediately.
- **Production (`.github/workflows/deploy.yml`):** Runs `npm run check` and publishes `dist/` to the root of the `gh-pages` branch (`https://darkschokolade.github.io/habit-sparta/`) whenever code is merged to `main`, preserving `/dev/` untouched.
- **GitHub Pages setup (one-time):** In **Repo Settings → Pages → Build and deployment → Source**, select **Deploy from a branch** → **`gh-pages`** / **`/ (root)`**.
