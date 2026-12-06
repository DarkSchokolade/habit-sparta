# Habit Sparta — Agent & Contributor Guide

Read this file first before planning, designing, or writing code. It is the shared contract for every AI agent, chat session, and human contributor working on **Habit Sparta**.

## 1. Project Snapshot & Source of Truth

- **What this is:** A minimalist, mobile-first, local-first Progressive Web App (PWA) for habit tracking, deployed to GitHub Pages at `/habit-sparta/`.
- **Tech stack:** React 19, TypeScript (strict), Vite 8, Tailwind CSS v4, Vitest + Testing Library, ESLint (flat config).
- **Authoritative docs:**
  - [`docs/SPEC.md`](./docs/SPEC.md) — Product rules, streak/heatmap math, `schemaVersion: 1` data contract, and screen specs.
  - [`docs/FEATURES.md`](./docs/FEATURES.md) — Live checklist of what is Shipped, In Progress, and Planned.

## 2. Commands & Verification

> **Windows PowerShell note:** If PowerShell blocks `npm.ps1`, run `npm.cmd` (e.g. `npm.cmd run check`).

| Command | Purpose |
| :--- | :--- |
| `npm run check` | **Single quality gate** — runs `typecheck`, `lint`, `test`, and `build`. |
| `npm run dev` | Start Vite dev server locally. |
| `npm run typecheck` | Run strict TypeScript check (`tsc -b`). |
| `npm run lint` | Run ESLint across the repository (`eslint .`). |
| `npm test` | Run Vitest unit & component tests once (`vitest run`). |
| `npm run build` | Typecheck and build production PWA bundle into `dist/`. |
| `npm run preview` | Preview the production `dist/` bundle locally. |

## 3. Architecture Boundaries

Dependencies flow strictly downward in one direction (enforced by ESLint `no-restricted-imports`):

`types` → `utils` → `domain` → `storage` → `state` → `components`

- **`src/types/`**: Shared domain and schema types (`habit.ts`). Must not import from other `src/` folders or React.
- **`src/utils/`**: Pure formatting, color, preset, icon, and date helpers (`dates.ts`, `numbers.ts`, `colors.ts`, `presets.ts`, `icons.ts`). Must not import from `domain`, `storage`, `state`, `components`, or React.
- **`src/domain/`**: Pure habit calculations (`streaks.ts`, `heatmap.ts`). **Zero React, DOM, or storage imports.** Everything here must be deterministic and unit-tested.
- **`src/storage/`**: Persistence interface (`repository.ts`) and `LocalStorageHabitRepository` + JSON backup validation (`localStorageAdapter.ts`). **Zero React, `domain`, `state`, or `components` imports.**
- **`src/state/`**: React state orchestration (`HabitContext.tsx`) connecting `domain` and `storage`. Must not import from `components`.
- **`src/components/`**: UI views (`today/`, `progress/`, `habits/`, `settings/`, `layout/`). Read and mutate state through `useHabits()`; **never read or write `localStorage` directly** in components.

### Critical Invariants (Do Not Break)
1. **Local dates only:** Always use `src/utils/dates.ts` (`'YYYY-MM-DD'` local `DateKey`s parsed at local noon `12:00:00`). Never use `toISOString().slice(0, 10)`.
2. **Backup schema safety:** Do not break `schemaVersion: 1` JSON import/export compatibility without a migration path, validation tests, and a `docs/SPEC.md` update.
3. **Mobile-first numeric UX:** Keep `HabitCard` unified and clean across binary and numeric habits; numeric controls must scale smoothly from small (`8`) to large (`10,000+`) goals via `src/utils/numbers.ts`.
4. **GitHub Pages subpath:** Preserve `base: '/habit-sparta/'` and matching PWA `start_url`/`scope`/`navigateFallback` in `vite.config.ts`.

## 4. How We Plan & Implement Features

Follow this 5-step loop in every chat, PR, or AI tool session:

1. **Orient:** Read `AGENTS.md`, `docs/SPEC.md`, and `docs/FEATURES.md`. Check existing code before proposing changes.
2. **Plan & Align:** Pick or add the feature in `docs/FEATURES.md` under **In Progress**. If product behavior, UX contracts, or data schemas change, agree on acceptance criteria and update `docs/SPEC.md` before coding. Keep each feature scoped cleanly.
3. **Implement Within Boundaries:** Place pure rules in `domain/` or `utils/`, storage behind `HabitStorageRepository`, and UI in `components/`. Add or update Vitest tests alongside your changes.
4. **Sync Live Docs:** Move the completed feature to **Shipped** (`[x]`) in `docs/FEATURES.md` and keep `docs/SPEC.md` accurate.
5. **Verify:** Run `npm run check` (`npm.cmd run check` on Windows) and confirm zero errors across TypeScript, ESLint, Vitest, and the Vite build. For UI changes, verify mobile (`390×844`) and desktop (`1280×800`) layouts.
