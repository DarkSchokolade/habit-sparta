import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  calculateHabitStats,
  detectNewlyUnlockedMilestone,
  isHabitCompletedOn,
  type MilestoneDefinition,
} from '../domain/streaks';
import { decodeSharePayload, extractShareTokenFromHash } from '../domain/share';
import {
  LocalStorageHabitRepository,
  createEmptySnapshot,
} from '../storage/localStorageAdapter';
import type { HabitStorageRepository } from '../storage/repository';
import {
  makeLogKey,
  type AppDataSnapshot,
  type DateKey,
  type Habit,
  type HabitColorId,
  type HabitDraft,
  type HabitLogEntry,
  type PausedPeriod,
} from '../types/habit';
import type { ShareSnapshotPayload } from '../types/share';
import { addDays, getTodayDateKey } from '../utils/dates';
import { clampNonNegativeInt } from '../utils/numbers';
import type { HabitPreset } from '../utils/presets';

export type AppTab = 'today' | 'progress' | 'settings';

export interface MilestoneToastData {
  habitId: string;
  habitName: string;
  color: HabitColorId;
  milestone: MilestoneDefinition;
}

interface DataState {
  habits: Habit[];
  logs: Record<string, HabitLogEntry>;
}

type DataAction =
  | { type: 'SET_SNAPSHOT'; snapshot: AppDataSnapshot }
  | { type: 'SET_LOG_VALUE'; habitId: string; date: DateKey; value: number; nowIso: string }
  | { type: 'CREATE_HABIT'; habit: Habit }
  | { type: 'CREATE_MANY_HABITS'; habits: Habit[] }
  | {
      type: 'IMPORT_SHARED_HABITS';
      resumeHabitIds: string[];
      newHabits: Habit[];
      todayKey: DateKey;
      nowIso: string;
    }
  | { type: 'UPDATE_HABIT'; habitId: string; draft: HabitDraft; nowIso: string }
  | { type: 'PAUSE_HABIT'; habitId: string; todayKey: DateKey; nowIso: string }
  | { type: 'RESUME_HABIT'; habitId: string; todayKey: DateKey; nowIso: string }
  | { type: 'DELETE_HABIT'; habitId: string }
  | { type: 'REORDER_HABIT'; habitId: string; direction: 'up' | 'down' }
  | { type: 'RESET_ALL' };

function resumeHabitInList(
  habits: Habit[],
  habitId: string,
  todayKey: DateKey,
  nowIso: string,
): Habit[] {
  return habits.map((h) => {
    if (h.id !== habitId) return h;
    const existing = h.pausedPeriods ?? [];
    const nextPeriods: PausedPeriod[] = [];
    for (const period of existing) {
      if (period.end === undefined) {
        if (todayKey > period.start) {
          nextPeriods.push({ start: period.start, end: todayKey });
        }
      } else {
        nextPeriods.push(period);
      }
    }
    return {
      ...h,
      archived: false,
      pausedPeriods: nextPeriods.length > 0 ? nextPeriods : undefined,
      updatedAt: nowIso,
    };
  });
}

function formatImportNoticeToast(added: number, resumed: number, skipped: number): string | null {
  const habitWord = (n: number) => (n === 1 ? 'habit' : 'habits');

  if (added === 0 && resumed === 0) {
    if (skipped === 0) return null;
    return skipped === 1
      ? 'Selected habit is already on your board'
      : 'Selected habits are already on your board';
  }
  if (resumed === 0 && skipped === 0) {
    return `Imported ${added} ${habitWord(added)} onto your board`;
  }
  if (added === 0 && skipped === 0) {
    return `Resumed ${resumed} paused ${habitWord(resumed)}`;
  }

  const parts: string[] = [];
  if (added > 0) {
    parts.push(`Added ${added} ${habitWord(added)}`);
  }
  if (resumed > 0) {
    parts.push(
      added > 0 ? `resumed ${resumed}` : `Resumed ${resumed} paused ${habitWord(resumed)}`,
    );
  }
  const base = parts.join(', ');
  return skipped > 0 ? `${base} (${skipped} already on board)` : base;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `habit_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function dataReducer(state: DataState, action: DataAction): DataState {
  switch (action.type) {
    case 'SET_SNAPSHOT':
      return {
        habits: [...action.snapshot.habits].sort((a, b) => a.order - b.order),
        logs: { ...action.snapshot.logs },
      };

    case 'SET_LOG_VALUE': {
      const key = makeLogKey(action.habitId, action.date);
      const nextLogs = { ...state.logs };
      const cleanValue = clampNonNegativeInt(action.value);
      if (cleanValue <= 0) {
        delete nextLogs[key];
      } else {
        nextLogs[key] = {
          habitId: action.habitId,
          date: action.date,
          value: cleanValue,
          updatedAt: action.nowIso,
        };
      }
      return { ...state, logs: nextLogs };
    }

    case 'CREATE_HABIT':
      return {
        ...state,
        habits: [...state.habits, action.habit].sort((a, b) => a.order - b.order),
      };

    case 'CREATE_MANY_HABITS':
      return {
        ...state,
        habits: [...state.habits, ...action.habits].sort((a, b) => a.order - b.order),
      };

    case 'IMPORT_SHARED_HABITS': {
      let nextHabits = state.habits;
      for (const habitId of action.resumeHabitIds) {
        nextHabits = resumeHabitInList(nextHabits, habitId, action.todayKey, action.nowIso);
      }
      if (action.newHabits.length > 0) {
        nextHabits = [...nextHabits, ...action.newHabits];
      }
      return {
        ...state,
        habits: [...nextHabits].sort((a, b) => a.order - b.order),
      };
    }

    case 'UPDATE_HABIT':
      return {
        ...state,
        habits: state.habits.map((h) =>
          h.id === action.habitId
            ? {
                ...h,
                name: action.draft.name.trim(),
                icon: action.draft.icon,
                color: action.draft.color,
                schedule: action.draft.schedule,
                target: action.draft.target,
                updatedAt: action.nowIso,
              }
            : h,
        ),
      };

    case 'PAUSE_HABIT':
      return {
        ...state,
        habits: state.habits.map((h) => {
          if (h.id !== action.habitId || h.archived) return h;
          const todayEntry = state.logs[makeLogKey(h.id, action.todayKey)];
          const pauseStart = isHabitCompletedOn(h, todayEntry)
            ? addDays(action.todayKey, 1)
            : action.todayKey;
          const existing = h.pausedPeriods ?? [];
          const hasOpen = existing.some((p) => p.end === undefined);
          return {
            ...h,
            archived: true,
            pausedPeriods: hasOpen ? existing : [...existing, { start: pauseStart }],
            updatedAt: action.nowIso,
          };
        }),
      };

    case 'RESUME_HABIT':
      return {
        ...state,
        habits: resumeHabitInList(state.habits, action.habitId, action.todayKey, action.nowIso),
      };

    case 'DELETE_HABIT': {
      const prefix = `${action.habitId}::`;
      const nextLogs: Record<string, HabitLogEntry> = {};
      for (const [k, entry] of Object.entries(state.logs)) {
        if (!k.startsWith(prefix)) {
          nextLogs[k] = entry;
        }
      }
      const remaining = state.habits
        .filter((h) => h.id !== action.habitId)
        .map((h, idx) => ({ ...h, order: idx }));
      return { habits: remaining, logs: nextLogs };
    }

    case 'REORDER_HABIT': {
      const active = state.habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order);
      const archived = state.habits.filter((h) => h.archived);
      const index = active.findIndex((h) => h.id === action.habitId);
      if (index === -1) return state;
      const swapIdx = action.direction === 'up' ? index - 1 : index + 1;
      if (swapIdx < 0 || swapIdx >= active.length) return state;

      const reordered = [...active];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(swapIdx, 0, moved);
      const normalized = [...reordered, ...archived].map((h, i) => ({ ...h, order: i }));
      return { ...state, habits: normalized };
    }

    case 'RESET_ALL': {
      const empty = createEmptySnapshot();
      return { habits: empty.habits, logs: empty.logs };
    }
  }
}

export type ShareModalState =
  | { scope: 'overall' }
  | { scope: 'habit'; habitId: string }
  | null;

export interface FormModalState {
  open: boolean;
  editingHabit?: Habit;
  prefillDraft?: HabitDraft;
}

interface HabitContextValue {
  habits: Habit[];
  activeHabits: Habit[];
  pausedHabits: Habit[];
  logs: Record<string, HabitLogEntry>;
  todayKey: DateKey;
  selectedDate: DateKey;
  setSelectedDate: (date: DateKey) => void;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  selectedHabitId: string | null;
  setSelectedHabitId: (id: string | null) => void;
  formModal: FormModalState | null;
  openCreateModal: () => void;
  openCreateModalWithDraft: (draft: HabitDraft) => void;
  openEditModal: (habit: Habit) => void;
  closeFormModal: () => void;
  shareModal: ShareModalState;
  openShareOverall: () => void;
  openShareHabit: (habitId: string) => void;
  closeShareModal: () => void;
  incomingShare: ShareSnapshotPayload | null;
  dismissIncomingShare: () => void;
  trySharedHabit: (draft: HabitDraft) => void;
  importSharedHabits: (drafts: HabitDraft[]) => {
    added: number;
    resumed: number;
    skipped: number;
  };
  milestoneToast: MilestoneToastData | null;
  dismissMilestoneToast: () => void;
  noticeToast: string | null;
  dismissNoticeToast: () => void;
  storageError: string | null;
  toggleBooleanHabit: (habitId: string, date?: DateKey) => void;
  incrementNumericHabit: (habitId: string, delta: number, date?: DateKey) => void;
  setNumericHabitValue: (habitId: string, value: number, date?: DateKey) => void;
  createHabit: (draft: HabitDraft) => Habit;
  updateHabit: (habitId: string, draft: HabitDraft) => void;
  pauseHabit: (habitId: string) => void;
  resumeHabit: (habitId: string) => void;
  deleteHabit: (habitId: string) => void;
  reorderHabit: (habitId: string, direction: 'up' | 'down') => void;
  applyPresetHabits: (presets: HabitPreset[]) => number;
  importSnapshot: (snapshot: AppDataSnapshot) => void;
  resetAllData: () => void;
  getSnapshot: () => AppDataSnapshot;
}

const HabitContext = createContext<HabitContextValue | null>(null);

interface HabitProviderProps {
  children: ReactNode;
  repository?: HabitStorageRepository;
  initialToday?: DateKey;
}

export function HabitProvider({
  children,
  repository,
  initialToday,
}: HabitProviderProps) {
  const repo = useMemo(
    () => repository ?? new LocalStorageHabitRepository(),
    [repository],
  );

  const [todayKey, setTodayKey] = useState<DateKey>(() => initialToday ?? getTodayDateKey());
  const [selectedDate, setSelectedDateState] = useState<DateKey>(
    () => initialToday ?? getTodayDateKey(),
  );
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [formModal, setFormModal] = useState<FormModalState | null>(null);
  const [shareModal, setShareModal] = useState<ShareModalState>(null);
  const [incomingShare, setIncomingShare] = useState<ShareSnapshotPayload | null>(() => {
    if (typeof window === 'undefined') return null;
    const token = extractShareTokenFromHash(window.location.hash);
    return token ? decodeSharePayload(token) : null;
  });
  const [milestoneToast, setMilestoneToast] = useState<MilestoneToastData | null>(null);
  const [noticeToast, setNoticeToast] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [state, setState] = useState<DataState>(() => {
    const initial = repo.load();
    return {
      habits: [...initial.habits].sort((a, b) => a.order - b.order),
      logs: initial.logs,
    };
  });
  const stateRef = useRef(state);

  const commitAction = useCallback(
    (action: DataAction) => {
      const next = dataReducer(stateRef.current, action);
      stateRef.current = next;
      setState(next);

      if (action.type === 'RESET_ALL') {
        repo.clear();
        setStorageError(null);
        return;
      }

      try {
        repo.save({
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          habits: next.habits,
          logs: next.logs,
        });
        setStorageError(null);
      } catch {
        setStorageError('Unable to save changes locally (browser storage full or blocked).');
      }
    },
    [repo],
  );

  // Keep todayKey fresh if app stays open past midnight
  useEffect(() => {
    if (initialToday) return;
    const syncToday = () => {
      const current = getTodayDateKey();
      setTodayKey((prev) => {
        if (prev !== current) {
          setSelectedDateState((sel) => (sel === prev ? current : sel));
        }
        return current;
      });
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncToday();
    };
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [initialToday]);

  // Auto-dismiss milestone toast after 4.2s
  useEffect(() => {
    if (!milestoneToast) return;
    const timer = window.setTimeout(() => setMilestoneToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [milestoneToast]);

  // Auto-dismiss notice toast after 3.8s
  useEffect(() => {
    if (!noticeToast) return;
    const timer = window.setTimeout(() => setNoticeToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [noticeToast]);

  // Listen for incoming #share= URL hash changes
  useEffect(() => {
    const handleHashChange = () => {
      const token = extractShareTokenFromHash(window.location.hash);
      if (token) {
        const decoded = decodeSharePayload(token);
        if (decoded) setIncomingShare(decoded);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const clearShareHashFromUrl = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (extractShareTokenFromHash(window.location.hash)) {
      const cleanUrl = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', cleanUrl);
    }
  }, []);

  const dismissIncomingShare = useCallback(() => {
    setIncomingShare(null);
    clearShareHashFromUrl();
  }, [clearShareHashFromUrl]);

  const trySharedHabit = useCallback(
    (draft: HabitDraft) => {
      setIncomingShare(null);
      clearShareHashFromUrl();
      setActiveTab('today');
      setFormModal({ open: true, prefillDraft: draft });
    },
    [clearShareHashFromUrl],
  );

  const importSharedHabits = useCallback(
    (drafts: HabitDraft[]): { added: number; resumed: number; skipped: number } => {
      const existingActive = new Set<string>();
      const existingPaused = new Map<string, string>();
      for (const habit of stateRef.current.habits) {
        const key = habit.name.trim().toLowerCase();
        if (!habit.archived) {
          existingActive.add(key);
        } else if (!existingPaused.has(key)) {
          existingPaused.set(key, habit.id);
        }
      }

      let nextOrder =
        stateRef.current.habits.reduce((m, h) => Math.max(m, h.order), -1) + 1;
      const nowIso = new Date().toISOString();
      const seenNames = new Set<string>();
      const resumeHabitIds: string[] = [];
      const newHabits: Habit[] = [];
      let added = 0;
      let resumed = 0;
      let skipped = 0;

      for (const draft of drafts) {
        const trimmedName = draft.name.trim();
        const key = trimmedName.toLowerCase();
        if (!key || seenNames.has(key)) continue;
        seenNames.add(key);

        if (existingActive.has(key)) {
          skipped += 1;
          continue;
        }

        const pausedId = existingPaused.get(key);
        if (pausedId !== undefined) {
          resumeHabitIds.push(pausedId);
          resumed += 1;
          continue;
        }

        newHabits.push({
          id: createId(),
          name: trimmedName,
          icon: draft.icon || 'flame',
          color: draft.color,
          schedule:
            draft.schedule.kind === 'custom_days'
              ? { kind: 'custom_days', days: [...draft.schedule.days] }
              : { kind: 'daily' },
          target:
            draft.target.kind === 'numeric'
              ? { ...draft.target }
              : { kind: 'boolean' },
          createdAt: todayKey,
          archived: false,
          order: nextOrder++,
          updatedAt: nowIso,
        });
        added += 1;
      }

      if (resumeHabitIds.length > 0 || newHabits.length > 0) {
        commitAction({
          type: 'IMPORT_SHARED_HABITS',
          resumeHabitIds,
          newHabits,
          todayKey,
          nowIso,
        });
      }

      setIncomingShare(null);
      clearShareHashFromUrl();
      setActiveTab('today');

      const message = formatImportNoticeToast(added, resumed, skipped);
      if (message) {
        setNoticeToast(message);
      }

      return { added, resumed, skipped };
    },
    [clearShareHashFromUrl, commitAction, todayKey],
  );

  const dismissNoticeToast = useCallback(() => {
    setNoticeToast(null);
  }, []);

  const setSelectedDate = useCallback(
    (date: DateKey) => {
      setSelectedDateState(date > todayKey ? todayKey : date);
    },
    [todayKey],
  );

  const updateLogAndCheckMilestone = useCallback(
    (habit: Habit, date: DateKey, nextValue: number) => {
      const cleanNext = clampNonNegativeInt(nextValue);
      const prevLogs = stateRef.current.logs;
      const prevStats = calculateHabitStats(habit, prevLogs, todayKey);
      const nowIso = new Date().toISOString();

      const key = makeLogKey(habit.id, date);
      const simulatedLogs = { ...prevLogs };
      if (cleanNext <= 0) {
        delete simulatedLogs[key];
      } else {
        simulatedLogs[key] = { habitId: habit.id, date, value: cleanNext, updatedAt: nowIso };
      }

      const nextStats = calculateHabitStats(habit, simulatedLogs, todayKey);
      const unlocked = detectNewlyUnlockedMilestone(prevStats.bestStreak, nextStats.bestStreak);

      commitAction({
        type: 'SET_LOG_VALUE',
        habitId: habit.id,
        date,
        value: cleanNext,
        nowIso,
      });

      if (unlocked) {
        setMilestoneToast({
          habitId: habit.id,
          habitName: habit.name,
          color: habit.color,
          milestone: unlocked,
        });
      }
    },
    [commitAction, todayKey],
  );

  const toggleBooleanHabit = useCallback(
    (habitId: string, date: DateKey = selectedDate) => {
      const habit = stateRef.current.habits.find((h) => h.id === habitId);
      if (!habit || habit.archived || date > todayKey) return;
      const current = stateRef.current.logs[makeLogKey(habitId, date)]?.value ?? 0;
      const next = current >= 1 ? 0 : 1;
      updateLogAndCheckMilestone(habit, date, next);
    },
    [selectedDate, todayKey, updateLogAndCheckMilestone],
  );

  const setNumericHabitValue = useCallback(
    (habitId: string, value: number, date: DateKey = selectedDate) => {
      const habit = stateRef.current.habits.find((h) => h.id === habitId);
      if (!habit || habit.archived || date > todayKey) return;
      updateLogAndCheckMilestone(habit, date, value);
    },
    [selectedDate, todayKey, updateLogAndCheckMilestone],
  );

  const incrementNumericHabit = useCallback(
    (habitId: string, delta: number, date: DateKey = selectedDate) => {
      const habit = stateRef.current.habits.find((h) => h.id === habitId);
      if (!habit || habit.archived || date > todayKey) return;
      const current = stateRef.current.logs[makeLogKey(habitId, date)]?.value ?? 0;
      updateLogAndCheckMilestone(habit, date, Math.max(0, current + delta));
    },
    [selectedDate, todayKey, updateLogAndCheckMilestone],
  );

  const createHabit = useCallback(
    (draft: HabitDraft): Habit => {
      const maxOrder = stateRef.current.habits.reduce((m, h) => Math.max(m, h.order), -1);
      const nowIso = new Date().toISOString();
      const habit: Habit = {
        id: createId(),
        name: draft.name.trim(),
        icon: draft.icon || 'flame',
        color: draft.color,
        schedule: draft.schedule,
        target: draft.target,
        createdAt: todayKey,
        archived: false,
        order: maxOrder + 1,
        updatedAt: nowIso,
      };
      commitAction({ type: 'CREATE_HABIT', habit });
      return habit;
    },
    [commitAction, todayKey],
  );

  const updateHabit = useCallback(
    (habitId: string, draft: HabitDraft) => {
      commitAction({
        type: 'UPDATE_HABIT',
        habitId,
        draft,
        nowIso: new Date().toISOString(),
      });
    },
    [commitAction],
  );

  const pauseHabit = useCallback(
    (habitId: string) => {
      commitAction({
        type: 'PAUSE_HABIT',
        habitId,
        todayKey,
        nowIso: new Date().toISOString(),
      });
    },
    [commitAction, todayKey],
  );

  const resumeHabit = useCallback(
    (habitId: string) => {
      commitAction({
        type: 'RESUME_HABIT',
        habitId,
        todayKey,
        nowIso: new Date().toISOString(),
      });
    },
    [commitAction, todayKey],
  );

  const deleteHabit = useCallback(
    (habitId: string) => {
      commitAction({ type: 'DELETE_HABIT', habitId });
      setSelectedHabitId((prev) => (prev === habitId ? null : prev));
    },
    [commitAction],
  );

  const reorderHabit = useCallback(
    (habitId: string, direction: 'up' | 'down') => {
      commitAction({ type: 'REORDER_HABIT', habitId, direction });
    },
    [commitAction],
  );

  const applyPresetHabits = useCallback(
    (presets: HabitPreset[]): number => {
      const existingNames = new Set(
        stateRef.current.habits
          .filter((h) => !h.archived)
          .map((h) => h.name.trim().toLowerCase()),
      );
      let nextOrder =
        stateRef.current.habits.reduce((m, h) => Math.max(m, h.order), -1) + 1;
      const nowIso = new Date().toISOString();
      const newHabits: Habit[] = [];

      for (const preset of presets) {
        const key = preset.draft.name.trim().toLowerCase();
        if (existingNames.has(key)) continue;
        existingNames.add(key);
        newHabits.push({
          id: createId(),
          name: preset.draft.name,
          icon: preset.draft.icon,
          color: preset.draft.color,
          schedule: preset.draft.schedule,
          target: preset.draft.target,
          createdAt: todayKey,
          archived: false,
          order: nextOrder++,
          updatedAt: nowIso,
        });
      }

      if (newHabits.length > 0) {
        commitAction({ type: 'CREATE_MANY_HABITS', habits: newHabits });
      }
      return newHabits.length;
    },
    [commitAction, todayKey],
  );

  const importSnapshot = useCallback(
    (snapshot: AppDataSnapshot) => {
      commitAction({ type: 'SET_SNAPSHOT', snapshot });
      setSelectedHabitId(null);
      setMilestoneToast(null);
      setNoticeToast(null);
    },
    [commitAction],
  );

  const resetAllData = useCallback(() => {
    commitAction({ type: 'RESET_ALL' });
    setSelectedHabitId(null);
    setMilestoneToast(null);
    setNoticeToast(null);
  }, [commitAction]);

  const getSnapshot = useCallback(
    (): AppDataSnapshot => ({
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      habits: state.habits,
      logs: state.logs,
    }),
    [state.habits, state.logs],
  );

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order),
    [state.habits],
  );

  const pausedHabits = useMemo(
    () => state.habits.filter((h) => h.archived).sort((a, b) => a.order - b.order),
    [state.habits],
  );

  const value: HabitContextValue = useMemo(
    () => ({
      habits: state.habits,
      activeHabits,
      pausedHabits,
      logs: state.logs,
      todayKey,
      selectedDate,
      setSelectedDate,
      activeTab,
      setActiveTab,
      selectedHabitId,
      setSelectedHabitId,
      formModal,
      openCreateModal: () => setFormModal({ open: true }),
      openCreateModalWithDraft: (draft: HabitDraft) =>
        setFormModal({ open: true, prefillDraft: draft }),
      openEditModal: (habit: Habit) => setFormModal({ open: true, editingHabit: habit }),
      closeFormModal: () => setFormModal(null),
      shareModal,
      openShareOverall: () => setShareModal({ scope: 'overall' }),
      openShareHabit: (habitId: string) => setShareModal({ scope: 'habit', habitId }),
      closeShareModal: () => setShareModal(null),
      incomingShare,
      dismissIncomingShare,
      trySharedHabit,
      importSharedHabits,
      milestoneToast,
      dismissMilestoneToast: () => setMilestoneToast(null),
      noticeToast,
      dismissNoticeToast,
      storageError,
      toggleBooleanHabit,
      incrementNumericHabit,
      setNumericHabitValue,
      createHabit,
      updateHabit,
      pauseHabit,
      resumeHabit,
      deleteHabit,
      reorderHabit,
      applyPresetHabits,
      importSnapshot,
      resetAllData,
      getSnapshot,
    }),
    [
      state.habits,
      state.logs,
      activeHabits,
      pausedHabits,
      todayKey,
      selectedDate,
      setSelectedDate,
      activeTab,
      selectedHabitId,
      formModal,
      shareModal,
      incomingShare,
      dismissIncomingShare,
      trySharedHabit,
      importSharedHabits,
      milestoneToast,
      noticeToast,
      dismissNoticeToast,
      storageError,
      toggleBooleanHabit,
      incrementNumericHabit,
      setNumericHabitValue,
      createHabit,
      updateHabit,
      pauseHabit,
      resumeHabit,
      deleteHabit,
      reorderHabit,
      applyPresetHabits,
      importSnapshot,
      resetAllData,
      getSnapshot,
    ],
  );

  return <HabitContext.Provider value={value}>{children}</HabitContext.Provider>;
}

export function useHabits(): HabitContextValue {
  const ctx = useContext(HabitContext);
  if (!ctx) {
    throw new Error('useHabits must be used inside HabitProvider');
  }
  return ctx;
}
