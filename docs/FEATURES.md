# Habit Sparta — Feature Checklist

> **How to maintain this file:**
> - **Before building:** Pick a feature from **Planned / Backlog** (or add a new item) and move it to **In Progress** with a brief scope note.
> - **When shipped:** Check the item off (`[x]`), move it under **Shipped**, and update [`docs/SPEC.md`](./SPEC.md) if rules or schemas changed.
> - Only mark `[x]` after `npm run check` (`npm.cmd run check` on Windows PowerShell) passes.

---

## Shipped (v1)

### Onboarding & Customization
- [x] Empty-state onboarding card (`Create Your First Habit`) with 1-tap starter presets and `Load Pack (4)`
- [x] Custom habit creator & editor modal (`HabitFormModal`) with 15 Lucide icons + custom emoji
- [x] 8 OLED accent palettes (`crimson`, `emerald`, `amber`, `cyan`, `violet`, `magenta`, `lime`, `cobalt`)
- [x] Daily and custom-weekday (`Sun`–`Sat`) scheduling
- [x] Binary check-in and numeric targets (`target`, `unit`, quick unit chips, auto-suggested & editable `step`)
- [x] Predefined realistic `target`, `unit`, and `step` defaults for numeric unit presets (`steps`, `glasses`, `mins`, `pages`, `ml`, `reps`, `km`) in `HabitFormModal`

### Today Logging & Mobile UX
- [x] Scroll-free 7-day `DateStrip` with week navigation, completion dots, and `Today` quick-return button
- [x] Daily progress SVG ring (`DailyProgressCard`) showing `completed / scheduled` and active streak pill
- [x] Unified `HabitCard` design for binary check-ins and numeric habits (`- / value / +` stepper)
- [x] Expandable numeric precision tray (snapped range slider, direct numeric keyboard input, `±step`, `Hit <target>` / `Reset`) supporting small (`8`) to large (`10,000+`) goals
- [x] Collapsible off-day habits section supporting bonus completions without breaking scheduled streaks
- [x] Lightweight CSS/SVG micro-animations (`popCheck`, `toastEnter`, ring transitions)

### Streaks, Milestones & Heatmaps
- [x] Local-timezone-safe `YYYY-MM-DD` calendar math anchored at local noon (no UTC midnight / DST drift)
- [x] Smart custom-schedule streak engine (`currentStreak` preserved while today is pending; off-days never break streaks)
- [x] 30-day scheduled adherence percentage and total completions (including bonus off-days)
- [x] 6 permanent milestone badges (`3d`, `7d`, `14d`, `30d`, `66d`, `100d`) unlocked via `bestStreak` with unlock toast
- [x] 24-week GitHub-style `ConsistencyHeatmap` (overall + per-habit) with tap-to-inspect date readout and 0–4 intensity legend
- [x] `HabitDetailSheet` with stat tiles, per-habit heatmap, milestone grid, and quick edit
- [x] **Progress Sharing & Import All Shared Habits (`#share=` Preview)** — Client-side PNG heatmap card generator (`9:16` Status & `1:1` Square, unified top header + QR banner across both scopes, dynamic mobile-readable font fitting & Canvas illustrations including ring gauges, 7-dot weekday strips, glowing medallions, and privacy shield emblem, bold `2×2` stats on `9:16`, dynamic Activities/Heatmap height allocation for `1–12` habits, `12w`/`24w` heatmap toggle, optional display name, default-on active habits ranked by momentum including off-day habits with **Show Habits On / Off** privacy toggle), Share Card (always shown with PNG fallback) / PNG / Copy Link actions from Progress, Habit Detail, and Milestone Toast, plus compact view-only `#share=` modal with legacy 3-tuple compatibility, pre-selected selective/full import (**Import All / Selected**), paused-habit reactivation, active deduplication, per-row customize, atomic import `noticeToast`, and single-habit **Try This Habit** onboarding

### Storage, Backup, PWA & Deployment
- [x] `HabitStorageRepository` abstraction + `LocalStorageHabitRepository` (`habit-sparta:v1`)
- [x] Validated JSON backup Export (`habit-sparta-backup-YYYY-MM-DD.json`) and Import with summary preview
- [x] Library management (`SettingsView`): reorder active habits, 1-tap pause/resume, clickable paused habits, 2-step permanent delete, reset data
- [x] Habit lifecycle (`Pause` / `Resume` / 2-step `Delete`) preserving historical heatmaps, totals, badges, and paused-gap adherence math across Today, Progress, Detail Sheet, Library, and Edit modal
- [x] Installable PWA manifest + Workbox offline precaching scoped to `/habit-sparta/` (with `navigateFallbackDenylist` excluding `/dev/`)
- [x] GitHub Pages multi-environment deployment via `gh-pages` branch: automatic production deploy on `main` (`.github/workflows/deploy.yml`, preserving `/dev/`) and manual branch-selectable dev preview (`.github/workflows/deploy-dev.yml`) with isolated `habit-sparta:dev:v1` storage, `DEV` header pill, and PWA/service-worker disabled in dev

### Engineering Starter Kit & Quality Gates
- [x] Strict TypeScript + ESLint flat config + architecture boundary checks
- [x] Single `check` script (`typecheck` + `lint` + `test` + `build`)
- [x] GitHub Actions CI workflow on pull requests to `main` (`.github/workflows/ci.yml`, deduplicated from `main` push deploys)
- [x] Contributor & AI agent docs (`AGENTS.md`, `docs/SPEC.md`, `docs/FEATURES.md`, `README.md`)

---

## In Progress

- *(None yet — move the next planned item here when starting work.)*

---

## Planned / Backlog (Candidate Ideas)

> Ideas captured from planning sessions and natural next steps. Scope and agree on details before moving to **In Progress**.

### v1.x Polish & Insights
- [ ] Weekly / monthly completion trend charts in Progress view
- [ ] Optional light/dark theme toggle (while keeping dark OLED as default)
- [ ] Habit notes / daily reflection snippets per log entry
- [ ] Celebratory completion polish / confetti (parked from v1)
- [ ] Expanded component & UI test coverage (`DateStrip`, `HabitFormModal`, `SettingsView` JSON import round-trip)

### v2 Platform Expansion
- [ ] Optional habit reminders / notification prompts
- [ ] Cloud sync & optional accounts via a new `HabitStorageRepository` adapter (multi-device phone ↔ PC sync)
