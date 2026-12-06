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
- **Off-days & bonus completions:**
  - Unscheduled days on `custom_days` schedules never break a streak.
  - Completing a habit on an unscheduled off-day counts toward `totalCompletions` and lights up the heatmap as an off-day bonus (`isBonus`), without inflating scheduled streak length.
- **30-day adherence (`adherence30d`):** Percentage of scheduled days completed within `[max(effectiveStart, todayKey - 29), todayKey]`, rounded to an integer (`0` if `scheduledDays30d === 0`).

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
- `isFuture` cells (`date > endDateKey`) and unlogged `isBeforeCreation` cells (`date < habit.createdAt`) are flagged for dimmed rendering.
- **Overall heatmap:** For each day, averages completion ratios across active habits that existed by that date and are scheduled that day. If no active habits are scheduled, any completed habit counts as a bonus (`level: 2`).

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

export interface Habit {
  id: string;
  name: string;
  icon: string; // Lucide icon id or custom emoji
  color: HabitColorId;
  schedule: HabitSchedule;
  target: HabitTarget;
  createdAt: DateKey;
  archived: boolean;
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
  - Rejects duplicate habit IDs, invalid schedules (e.g., empty `custom_days`), non-positive numeric targets, invalid `DateKey` values, or negative/non-finite log values.
  - Normalizes missing `step` values via `suggestNumericStep(target)`, strips zero-value logs and orphaned logs referencing unknown `habitId`s, and sorts habits by `order`.
  - Returns an `ImportSummary` preview before replacing local state.

---

## 4. Screen & Interaction Architecture

- **Navigation (`BottomNav`):** 3 tabs (`Today`, `Progress`, `Library`) + sticky header `New` button and quick `Today` jump when viewing a past date.
- **Today (`TodayView`):**
  - Empty state: **Create Your First Habit** card + **1-Tap Starter Presets** (`10k Daily Steps`, `Hydrate`, `Strength Training`, `Deep Reading`, `No Added Sugar`) + `Load Pack (4)`.
  - Active state: 7-day `DateStrip` (with week paging and completion indicator dots), `DailyProgressCard` SVG ring, scheduled `HabitCard` list, and collapsible `Off-day habits` section.
  - Unified `HabitCard`: shared minimal row height, left color accent bar, subtitle streak badge, `3px` bottom progress bar. Binary cards have a single `44×44px` check toggle; numeric cards have a `- | value | +` stepper that expands an inline precision tray (range slider, `inputMode="numeric"` exact input, `±step`, `Hit <target>` / `Reset`).
- **Progress (`ProgressView` + `HabitDetailSheet`):**
  - Summary stat grid (`Top Active Streak`, `30d Consistency`, `Total Check-ins`, `Badges Unlocked`).
  - 24-week Overall Consistency Heatmap with tap-to-inspect cell readout (no hover-only dependency on mobile).
  - Per-habit breakdown rows opening `HabitDetailSheet` (4 stat tiles, 24-week per-habit heatmap, 6-badge `MilestoneGrid`, quick Edit button).
- **Library (`SettingsView`):**
  - Reorder active habits, edit/restore/delete archived habits, add starter presets (deduplicated by active habit name), Export/Import JSON backup, PWA install instructions, and double-confirmed Clear Local Data.
- **Habit Modal (`HabitFormModal`):**
  - Create or edit name, Lucide icon / custom emoji, accent color, schedule (`Every day` vs `Custom days`), goal type (`Check-in` vs `Numeric Target` with target/unit/step + unit-only quick preset chips that prefill realistic `target`, `unit`, and `step` defaults while remaining editable), plus Archive and double-confirmed Delete in edit mode.

---

## 5. Non-Goals & Deferred Decisions (v2+)

- **Celebration Confetti:** Explicitly parked for v1; lightweight CSS/SVG animations (`popCheck`, `toastEnter`, SVG stroke sweep) are used instead.
- **Cloud Sync & Accounts:** Deferred to v2+. When added, implement a new `HabitStorageRepository` adapter and conflict-resolution rules without coupling UI components to backend SDKs.
- **PWA Subpath Config:** `vite.config.ts` sets `base: '/habit-sparta/'`, `start_url`, `scope`, and Workbox `navigateFallback` for GitHub Pages project hosting.
