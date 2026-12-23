# Habit Sparta (`habit-sparta`) — Product & Data Schema Spec

> **Status:** v1 (Local-first PWA) · **Hosting:** GitHub Pages (`/habit-sparta/`) · **Schema:** `schemaVersion: 1`

This document is the source of truth for **what Habit Sparta does**, **how domain calculations behave**, and **how data is stored and validated**. Update this file whenever product rules, UI contracts, or persisted data schemas change.

---

## 1. Product Identity & Goals

- **Purpose:** A minimalist, mobile-first Progressive Web App (PWA) for building daily and scheduled habits with strong motivational feedback (streaks, permanent milestones, and consistency heatmaps).
- **Target UX:** Thumb-friendly phone usage first (`max-w-lg`), expanding cleanly on desktop (`max-w-3xl` on Progress heatmaps).
- **Visual System:** OLED-friendly dark theme (`#09090B` canvas, `#121216` cards, `#1A1A21` elevated controls) paired with vivid per-habit accent colors (`crimson`, `emerald`, `amber`, `cyan`, `violet`, `magenta`, `lime`, `cobalt`).
- **Privacy & Cost Model (v1):** Strictly client-side (`localStorage` + manual JSON backup). Zero backend, zero login, \$0 hosting on GitHub Pages (`https://darkschokolade.github.io/habit-sparta/`).

---

## 2. Core Domain Rules

### 2.1 Local Calendar Dates (`DateKey`)
- All dates in state, streaks, heatmaps, and logs use local calendar strings (`'YYYY-MM-DD'`), represented by `DateKey`.
- **No UTC drift:** Always construct and format dates with `src/utils/dates.ts` (`toDateKey`, `getTodayDateKey`, `parseDateKey`). Never use `date.toISOString().slice(0, 10)`.
- **DST safety:** `parseDateKey` constructs `Date` objects at **local noon (`12:00:00`)** so daylight-saving transitions never shift calendar dates.
- **No future logging:** Users cannot select or log completions on dates after `todayKey`.

### 2.2 Habit Schedules & Targets
- **Schedules (`HabitSchedule`):**
  - `daily`: scheduled every day (`Sun`–`Sat`).
  - `custom_days`: scheduled on one or more selected weekdays (`Weekday`: `0 = Sun` .. `6 = Sat`; empty day arrays are invalid).
- **Targets (`HabitTarget`):**
  - `boolean`: single check-in (`value >= 1` completes the habit).
  - `numeric`: integer `target >= 1`, `unit` label (defaults to `'units'` if blank), and quick-increment `step >= 1`.
- **Large Numeric Ergonomics (`src/utils/numbers.ts`):**
  - `suggestNumericStep(target)` recommends intuitive defaults in the habit form: `>= 5000 -> 500`, `>= 1000 -> 100`, `>= 100 -> 10`, `>= 25 -> 5`, else `1`.
  - `getSliderStep(target, configuredStep)` keeps range sliders thumb-friendly on mobile (if `target / configuredStep > 120`, snaps to a clean `1 / 2 / 5 × 10^n` step around `target / 100`, never smaller than `configuredStep`).
  - Direct numeric input (`inputMode="numeric"`) accepts any exact non-negative integer (e.g., `8420`).

### 2.3 Streaks, Adherence & Bonus Off-Days (`src/domain/streaks.ts`)
- **Effective start date:** `min(habit.createdAt, earliest logged date with value > 0)`.
- **Completion rule:** A habit is completed on a date when `getCompletionRatio >= 1` (`value >= 1` for boolean, `value >= target` for numeric).
- **Scheduled-day streak counting:**
  - `currentStreak` walks backward from `todayKey` to `effectiveStart` across **scheduled days only**.
  - **Pending Today rule:** If `todayKey` is scheduled and not yet completed, `currentStreak` is **not** reset to `0`; it preserves the unbroken streak through the previous scheduled day until midnight.
  - `bestStreak` is the longest consecutive run of completed scheduled days from `effectiveStart` through `todayKey`.
- **Pause & resume rules (`archived`, `pausedPeriods`):**
  - Pausing removes a habit from the active daily checklist without erasing logs, heatmaps, `bestStreak`, `totalCompletions`, or unlocked badges.
  - Each pause records a half-open `[start, end)` `PausedPeriod` (`start` is `todayKey + 1` if already completed today, otherwise `todayKey`; `end` is `todayKey` when resumed on a later day, or omitted while paused). Same-day pause + resume (or resuming before `start`) cancels the period with zero paused days.
  - While paused (`archived === true`), `currentStreak` is `0`. Resuming after skipping at least one scheduled paused day starts `currentStreak` fresh at `0` (and paused gaps do not bridge `bestStreak` runs).
  - Unlogged paused days are excluded from `scheduledDays30d` so pausing never penalizes `adherence30d`.
- **Off-days & bonus completions:**
  - Unscheduled days on `custom_days` schedules never break a streak.
  - Completing a habit on an unscheduled off-day counts toward `totalCompletions` and lights up the heatmap as an off-day bonus (`isBonus`), without inflating scheduled streak length.
- **30-day adherence (`adherence30d`):** Percentage of active scheduled days completed within `[max(effectiveStart, todayKey - 29), todayKey]`, rounded to an integer (`0` if `scheduledDays30d === 0`).

### 2.4 Permanent Milestone Badges
- Fixed milestone tiers (`MILESTONES`):
  - `3d` — **Spark** (*First momentum locked*)
  - `7d` — **Week Warrior** (*7 scheduled sessions*)
  - `14d` — **Fortnight** (*14 sessions strong*)
  - `30d` — **Spartan Month** (*30 sessions unbroken*)
  - `66d` — **Automatic** (*Habit wired deep*)
  - `100d` — **Centurion** (*100-session mastery*)
- **Permanent unlock rule:** Milestones unlock via `bestStreak >= milestone.days` so earned badges stay unlocked even if `currentStreak` later breaks.
- Crossing a higher threshold during a check-in triggers a transient toast (`milestoneToast`, auto-dismissed after `4.2s`).

### 2.5 Consistency Heatmaps (`src/domain/heatmap.ts`)
- Grid layout: Sunday–Saturday rows (`7` cells per week column), 24 weeks in UI views (`buildHabitHeatmap`, `buildOverallHeatmap`).
- Intensity levels (`0..4`):
  - `0`: `0%`
  - `1`: `> 0%` and `< 33%`
  - `2`: `33%` to `< 66%`
  - `3`: `66%` to `< 100%`
  - `4`: `>= 100%` or completed
- `isFuture` cells (`date > endDateKey`), unlogged `isBeforeCreation` cells (`date < habit.createdAt`), and unlogged `isPaused` cells (`isHabitPausedOn(habit, date)`) are flagged for distinct dimmed rendering.
- **Overall heatmap:** For each day, averages completion ratios across habits that existed by that date, were not paused on that date (unless logged on that date), and are scheduled that day. Historical active days of currently paused habits remain preserved; if all existing habits were paused on a day with no logs, the cell is flagged `isPaused`. If no active habits are scheduled, any completed habit counts as a bonus (`level: 2`).

### 2.6 Progress Sharing & View-Only Snapshots (`src/domain/share.ts`)
- **Share scopes:**
  - `overall`: Shares Top Active Streak, 30-day Consistency %, Total Check-ins, Badges Unlocked, the `12`- or `24`-week Overall Consistency Heatmap (crimson accent), and active habits **enabled by default** (`includeHighlights = true`; toggleable off via **Show Habits On / Off**). Includes all active (`!archived`) habits — including off-day habits — ranked by momentum (`currentStreak desc → adherence30d desc → bestStreak desc → order asc`), capped at `MAX_SHARED_HABITS = 12` with `moreHabitsCount` recording any overflow beyond 12. Each full entry carries `name`, `icon`, `color`, `schedule`, `target`, `currentStreak`, and `adherence30d`.
  - `habit`: Shares an individual habit's name, icon, accent color, schedule & target summary, Current Streak, Best Streak, 30d Rate, Total Done, `12`- or `24`-week per-habit heatmap, and unlocked milestone badges.
- **Share Card PNG generation (`9:16` & `1:1`):**
  - Renders locally on HTML5 Canvas with OLED dark styling (`#09090B` / `#121216`) and per-habit accent glow.
  - Supports **Status (`9:16`, `1080×1920`)** default and **Square (`1:1`, `1080×1080`)** format toggle, `12w` / `24w` heatmap toggle, and optional display name (blank by default, max 24 chars).
  - Uses a **unified top header banner** across both formats (`9:16` and `1:1`) and both scopes (`overall` and `habit`) combining the Habit Sparta mark, concise tagline (`Offline · Local · Free`), readable URL pill, and optional low-density QR code (`SCAN`) encoding `?ref=share` (enabled by default; toggleable off), replacing the separate bottom footer banner. The heatmap timeframe badge renders inside the heatmap card header.
  - **Mobile-readable dynamic sizing & illustrations:** Uses dynamic font fitting (`fitFontSize`), bold `2×2` stat tiles on `9:16` (with a circular `30d` ring gauge), glowing icon medallions, `7`-dot weekday schedule pills for `custom_days` habits, circular `30d` ring gauges on sparse (`1–2` habit) hero cards, a shield emblem illustration for privacy cards (`Show Habits Off`), and dynamic vertical height allocation between the **Activities** and **Heatmap** cards (`1` through `12` habits) so cards fill the frame cleanly with readable text on `390px` mobile screens without zooming.
- **Sharing channels:**
  - **Share Card** is always shown and invokes the Web Share API (`navigator.share({ files, title, text })`) to open the device share sheet with both the PNG image and snapshot link across installed apps; when a browser does not support native image sharing, it saves the PNG with a clear status message.
  - **PNG** (direct download) and **Copy Link** (copies `#share=...` snapshot URL) remain available alongside **Share Card** across desktop and mobile browsers.
- **View-only `#share=` snapshot contract & import:**
  - Encodes a compact, backward-compatible versioned (`v: 1`) UTF-8 JSON payload (with run-length-encoded heatmap cell states) in the URL hash `#share=<token>`—requiring zero backend and never altering `schemaVersion: 1` `localStorage`. Malformed or invalid payloads are safely ignored.
  - Highlight wire encoding stays `v: 1` compatible: encodes full items as 7-tuples `[name, icon, color, schedule, target, currentStreak, adherence30d]` with optional positive-integer `mc` (`moreHabitsCount`), while still decoding **legacy 3-tuples** `[name, color, currentStreak]` as read-only items without import controls.
  - Opening `#share=` displays a compact read-only **Shared Progress** modal with a combined top brand / `Shared · View Only` / 1-line subtitle (`Local-first · Offline PWA · No sign-up`) header banner and interactive heatmap cell inspection:
    - **Overall shares** place the **Shared Habits** section prominently **above** the heatmap and classify each highlight against local habits by trimmed lowercase name: active matches show **On board** (unchecked & disabled), paused matches show **Paused · will resume** (pre-checked when importable and reactivated in place preserving history, logs, and badges), unmatched importable habits start pre-checked, and legacy 3-tuples render read-only without checkboxes. Each importable row includes a per-row customize action opening prefilled `HabitFormModal`.
    - Bottom action bar offers **Import All (N)** / **Import Selected (N)** (or disabled **Select Habits to Import** / **All On Your Board**) committing all creations and reactivations atomically in a single save with a summary `noticeToast` and switching to `Today`, plus **Start My Own Habits** (or **Back to My Habits**).
    - **Single-habit shares** offer **Try This Habit** (opens `HabitFormModal` prefilled with the shared habit's template so recipients can adjust or save in 1 tap) and **Start My Own Habits** (or **Back to My Habits**).
    - Dismissing or completing an import clears `#share=` from the URL via `history.replaceState`.

---

## 3. Data Schema & Persistence (`schemaVersion: 1`)

### 3.1 Storage Boundary
- `HabitStorageRepository` (`src/storage/repository.ts`) defines `{ load(), save(snapshot), clear() }`.
- Current v1 implementation: `LocalStorageHabitRepository` (`src/storage/localStorageAdapter.ts`) storing JSON under key `'habit-sparta:v1'`.
- UI components must read and mutate data through `HabitContext` (`src/state/HabitContext.tsx`), never by reading/writing `localStorage` directly.

### 3.2 Canonical Types (`src/types/habit.ts`)

```ts
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun .. 6 = Sat
export type DateKey = string; // Local calendar date 'YYYY-MM-DD'

export type HabitColorId =
  | 'crimson'
  | 'emerald'
  | 'amber'
  | 'cyan'
  | 'violet'
  | 'magenta'
  | 'lime'
  | 'cobalt';

export type HabitSchedule =
  | { kind: 'daily' }
  | { kind: 'custom_days'; days: Weekday[] };

export type HabitTarget =
  | { kind: 'boolean' }
  | { kind: 'numeric'; target: number; unit: string; step: number };

export interface PausedPeriod {
  start: DateKey; // Inclusive local pause start
  end?: DateKey;  // Exclusive local resume date; omitted while paused
}

export interface Habit {
  id: string;
  name: string;
  icon: string; // Lucide icon id or custom emoji
  color: HabitColorId;
  schedule: HabitSchedule;
  target: HabitTarget;
  createdAt: DateKey;
  archived: boolean; // True while habit is paused (retained for schemaVersion: 1 compatibility)
  pausedPeriods?: PausedPeriod[];
  order: number;
  updatedAt: string; // ISO timestamp
}

export interface HabitLogEntry {
  habitId: string;
  date: DateKey;
  value: number; // >= 1 for boolean; accumulated non-negative integer for numeric
  updatedAt: string; // ISO timestamp
}

export interface AppDataSnapshot {
  schemaVersion: 1;
  exportedAt: string; // ISO timestamp
  habits: Habit[];
  logs: Record<string, HabitLogEntry>; // Keyed by `${habitId}::${date}` via makeLogKey()
}
```

### 3.3 JSON Backup & Validation Rules
- **Export:** Downloads `habit-sparta-backup-YYYY-MM-DD.json` containing the full `AppDataSnapshot`.
- **Import (`parseAndValidateImportJson`):**
  - Requires valid JSON object with `schemaVersion === 1`, `habits` array, and `logs` object.
  - Rejects duplicate habit IDs, invalid schedules (e.g., empty `custom_days`), non-positive numeric targets, invalid `DateKey` values, malformed `pausedPeriods` (`end <= start` or invalid dates), or negative/non-finite log values.
  - Normalizes missing `step` values via `suggestNumericStep(target)`, reconciles legacy `archived: true` backups lacking `pausedPeriods`, strips zero-value logs and orphaned logs referencing unknown `habitId`s, and sorts habits by `order`.
  - Returns an `ImportSummary` preview before replacing local state.

---

## 4. Screen & Interaction Architecture

- **Navigation (`BottomNav`):** 3 tabs (`Today`, `Progress`, `Library`) + sticky header `New` button and quick `Today` jump when viewing a past date.
- **Today (`TodayView`):**
  - Empty state (`0` total habits): **Create Your First Habit** card + **1-Tap Starter Presets** (`10k Daily Steps`, `Hydrate`, `Strength Training`, `Deep Reading`, `No Added Sugar`) + `Load Pack (4)`.
  - All-paused state (`0` active habits, `>= 1` paused habits): **All habits are paused** card with 1-tap **Resume** actions plus **Create Custom Habit**.
  - Active state: 7-day `DateStrip` (with week paging and historically accurate completion indicator dots), `DailyProgressCard` SVG ring, scheduled `HabitCard` list, and collapsible `Off-day habits` section.
  - Unified `HabitCard`: shared minimal row height, left color accent bar, subtitle streak badge, `3px` bottom progress bar. Binary cards have a single `44×44px` check toggle; numeric cards have a `- | value | +` stepper that expands an inline precision tray (range slider, `inputMode="numeric"` exact input, `±step`, `Hit <target>` / `Reset`).
- **Progress (`ProgressView` + `HabitDetailSheet`):**
  - Summary stat grid (`Top Active Streak` across active habits; `30d Consistency`, `Total Check-ins`, and `Badges Unlocked` preserving paused habit history).
  - 24-week Overall Consistency Heatmap preserving historical active days of paused habits, with tap-to-inspect cell readout (no hover-only dependency on mobile) and a **Share** button launching `SharePreviewModal` in `overall` mode.
  - Per-habit breakdown rows for active habits plus a collapsible **Paused Habits** section below (auto-expanded when no active habits exist), each opening `HabitDetailSheet` (4 stat tiles, 24-week per-habit heatmap with `Paused` state, 6-badge `MilestoneGrid`, quick **Share**, **Edit**, **Pause** / **Resume**, and 2-step **Delete**).
- **Library (`SettingsView`):**
  - Reorder active habits, 1-tap **Pause** on active rows, clickable **Paused Habits** rows opening `HabitDetailSheet` alongside **Resume** and 2-step **Delete**, add starter presets (resuming matching paused habits or deduplicating active names), Export/Import JSON backup, PWA install instructions, and double-confirmed Clear Local Data.
- **Habit Modal (`HabitFormModal`):**
  - Create (optionally prefilled via `prefillDraft` from **Try This Habit**) or edit name, Lucide icon / custom emoji, accent color, schedule (`Every day` vs `Custom days`), goal type (`Check-in` vs `Numeric Target` with target/unit/step + unit-only quick preset chips that prefill realistic `target`, `unit`, and `step` defaults while remaining editable), plus **Pause** (or **Resume** if paused) and 2-step **Delete** with permanent data-loss warning in edit mode.
- **Toasts (`AppShell`) & Share Modals (`SharePreviewModal`, `SharedSnapshotModal`):**
  - `milestoneToast` includes a quick **Share** button opening `SharePreviewModal` for that habit's milestone celebration; `noticeToast` displays transient import/status confirmations when no milestone toast is active.
  - `SharePreviewModal` previews the live Canvas PNG card (unified top header + QR on both `9:16` Status and `1:1` Square across both scopes, dynamic mobile-readable sizing & visual illustrations, `12w` / `24w` heatmap, optional display name, **Show Habits On / Off** switch defaulting to On for Overall shares, QR code toggle) with **Share Card** (always shown, falling back to PNG download when unsupported), **PNG**, and **Copy Link** actions.
  - `SharedSnapshotModal` renders incoming `#share=` URL snapshots read-only with a compact combined header banner, shared activities above the heatmap with pre-selected selective/full import (`Import All` / `Import Selected`), paused-habit reactivation (`Paused · will resume`), active deduplication (`On board`), per-row customize action, legacy 3-tuple compatibility, interactive heatmap cell readout, **Try This Habit** (for single-habit shares), and **Start My Own Habits** / **Back to My Habits**.

---

## 5. Non-Goals & Deferred Decisions (v2+)

- **Celebration Confetti:** Explicitly parked for v1; lightweight CSS/SVG animations (`popCheck`, `toastEnter`, SVG stroke sweep) are used instead.
- **Cloud Sync & Accounts:** Deferred to v2+. When added, implement a new `HabitStorageRepository` adapter and conflict-resolution rules without coupling UI components to backend SDKs.
- **PWA Subpath & Environment Config:** `vite.config.ts` defaults to `base: '/habit-sparta/'` with matching `start_url`, `scope`, Workbox `navigateFallback`, and `navigateFallbackDenylist` excluding `/dev/` for GitHub Pages production hosting. Dev preview builds pass `VITE_BASE_PATH=/habit-sparta/dev/`, `VITE_APP_ENV=dev`, and `VITE_STORAGE_KEY=habit-sparta:dev:v1` (omitting `VitePWA` entirely so dev never registers a service worker or clears production's origin caches) and isolate dev `localStorage`.
