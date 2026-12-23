import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from './App';
import {
  buildHabitSharePayload,
  buildOverallSharePayload,
  decodeSharePayload,
  encodeSharePayload,
} from './domain/share';
import { createEmptySnapshot } from './storage/localStorageAdapter';
import type { HabitStorageRepository } from './storage/repository';
import {
  makeLogKey,
  type AppDataSnapshot,
  type Habit,
  type HabitLogEntry,
} from './types/habit';

class MemoryRepository implements HabitStorageRepository {
  private snapshot: AppDataSnapshot;

  constructor(initial?: AppDataSnapshot) {
    this.snapshot = initial ?? createEmptySnapshot();
  }

  load(): AppDataSnapshot {
    return this.snapshot;
  }

  save(snapshot: AppDataSnapshot): void {
    this.snapshot = snapshot;
  }

  clear(): void {
    this.snapshot = createEmptySnapshot();
  }
}

describe('Habit Sparta app flows', () => {
  afterEach(() => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    vi.restoreAllMocks();
  });
  it('renders empty state with Create First Habit and 1-tap starter presets', async () => {
    const user = userEvent.setup();
    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);

    expect(screen.getByText(/create your first habit/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /load pack \(4\)/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /10k daily steps/i }));
    expect(screen.getByText('10k Daily Steps')).toBeInTheDocument();
    expect(screen.getByText('0 / 10,000 steps')).toBeInTheDocument();
  });

  it('handles large numeric targets (10k steps) via stepper, slider, direct typing, and quick-hit', async () => {
    const user = userEvent.setup();
    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);

    await user.click(screen.getByRole('button', { name: /10k daily steps/i }));

    // Stepper +500
    await user.click(screen.getByRole('button', { name: /increase 10k daily steps by 500/i }));
    expect(screen.getByText('500 / 10,000 steps')).toBeInTheDocument();

    // Open inline precision tray
    await user.click(screen.getByRole('button', { name: /open quick input for 10k daily steps/i }));
    const slider = screen.getByRole('slider', { name: /10k daily steps slider/i });
    fireEvent.change(slider, { target: { value: '6500' } });
    expect(screen.getByText('6,500 / 10,000 steps')).toBeInTheDocument();

    // Type exact value 8420
    const exactInput = screen.getByLabelText(/10k daily steps exact value/i);
    await user.clear(exactInput);
    await user.type(exactInput, '8420');
    expect(screen.getByText('8,420 / 10,000 steps')).toBeInTheDocument();

    // Quick hit 10k target
    await user.click(screen.getByRole('button', { name: /hit 10k/i }));
    expect(screen.getByText('10,000 / 10,000 steps')).toBeInTheDocument();
    expect(screen.getByText('1 / 1 done')).toBeInTheDocument();
  });

  it('creates a custom habit, toggles check-in, and navigates across Today, Progress detail, and Library', async () => {
    const user = userEvent.setup();
    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);

    await user.click(screen.getByRole('button', { name: /create custom habit/i }));
    await user.type(screen.getByLabelText(/habit name/i), 'Cold Shower');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    expect(screen.getByText('Cold Shower')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /mark cold shower complete/i }));
    expect(screen.getByText('1d')).toBeInTheDocument();

    // Open Progress tab and inspect habit details
    await user.click(screen.getByRole('button', { name: /progress/i }));
    expect(screen.getByText(/overall consistency heatmap/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /cold shower/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/milestone badges/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close habit details/i }));

    // Open Library tab
    await user.click(screen.getByRole('button', { name: /library/i }));
    expect(screen.getByText(/backup & device transfer/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /export json/i })).toBeInTheDocument();
  });

  it('populates realistic target, unit, and step for every numeric preset while allowing custom overrides', async () => {
    const user = userEvent.setup();
    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);

    await user.click(screen.getByRole('button', { name: /create custom habit/i }));
    await user.click(screen.getByRole('button', { name: /numeric target/i }));

    const targetInput = screen.getByLabelText(/^target$/i);
    const unitInput = screen.getByLabelText(/^unit$/i);
    const stepInput = screen.getByLabelText(/step$/i);
    const presetGroup = screen.getByRole('group', { name: /numeric unit presets/i });

    // Default numeric preset is steps (10000 / steps / 500)
    expect(targetInput).toHaveValue('10000');
    expect(unitInput).toHaveValue('steps');
    expect(stepInput).toHaveValue('500');
    expect(within(presetGroup).getByRole('button', { name: 'steps' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const expectedPresets = [
      ['glasses', '8', '1'],
      ['mins', '30', '5'],
      ['pages', '20', '5'],
      ['ml', '2000', '250'],
      ['reps', '50', '10'],
      ['km', '5', '1'],
      ['steps', '10000', '500'],
    ] as const;

    for (const [presetUnit, expectedTarget, expectedStep] of expectedPresets) {
      const presetBtn = within(presetGroup).getByRole('button', { name: presetUnit });
      await user.click(presetBtn);
      expect(targetInput).toHaveValue(expectedTarget);
      expect(unitInput).toHaveValue(presetUnit);
      expect(stepInput).toHaveValue(expectedStep);
      expect(presetBtn).toHaveAttribute('aria-pressed', 'true');
    }

    // Manual step edit is reset when switching presets, so Target auto-suggestion keeps working
    await user.click(within(presetGroup).getByRole('button', { name: 'glasses' }));
    await user.clear(stepInput);
    await user.type(stepInput, '2');
    expect(stepInput).toHaveValue('2');

    await user.click(within(presetGroup).getByRole('button', { name: 'mins' }));
    expect(targetInput).toHaveValue('30');
    expect(stepInput).toHaveValue('5');

    // Overwriting Target after picking a preset updates step via suggestNumericStep
    await user.clear(targetInput);
    await user.type(targetInput, '120');
    expect(stepInput).toHaveValue('10');

    // Typing a custom unit directly does not clobber customized target/step
    await user.clear(unitInput);
    await user.type(unitInput, 'cups');
    expect(targetInput).toHaveValue('120');
    expect(stepInput).toHaveValue('10');

    // Re-pick mins preset (30 mins, +5) and overwrite Target to 45 before creating
    await user.click(within(presetGroup).getByRole('button', { name: 'mins' }));
    await user.clear(targetInput);
    await user.type(targetInput, '45');

    await user.type(screen.getByLabelText(/habit name/i), 'Meditation');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    expect(screen.getByText('Meditation')).toBeInTheDocument();
    expect(screen.getByText('0 / 45 mins')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /increase meditation by 5/i }));
    expect(screen.getByText('5 / 45 mins')).toBeInTheDocument();
  });

  it('pauses a habit while preserving Progress heatmap & stats, resumes it, and enforces 2-step delete confirmation', async () => {
    const user = userEvent.setup();
    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);

    // Create Cold Shower and log Yesterday (2026-12-04) + Today (2026-12-05)
    await user.click(screen.getByRole('button', { name: /create custom habit/i }));
    await user.type(screen.getByLabelText(/habit name/i), 'Cold Shower');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    await user.click(screen.getByRole('button', { name: '2026-12-04' }));
    await user.click(screen.getByRole('button', { name: /mark cold shower complete/i }));
    await user.click(screen.getByRole('button', { name: '2026-12-05' }));
    await user.click(screen.getByRole('button', { name: /mark cold shower complete/i }));

    // Pause from Library 1-tap Pause button
    await user.click(screen.getByRole('button', { name: /library/i }));
    await user.click(screen.getByRole('button', { name: /pause cold shower/i }));
    expect(screen.getByText(/paused habits \(1\)/i)).toBeInTheDocument();

    // Today shows "All habits are paused" instead of first-time onboarding
    await user.click(screen.getByRole('button', { name: /^today$/i }));
    expect(screen.getByText(/all habits are paused/i)).toBeInTheDocument();
    expect(screen.queryByText(/create your first habit/i)).not.toBeInTheDocument();

    // Progress preserves Total Check-ins (2), Overall Heatmap, and lists Cold Shower under Paused Habits
    await user.click(screen.getByRole('button', { name: /^progress$/i }));
    expect(screen.getByText(/overall consistency heatmap/i)).toBeInTheDocument();
    const checkinsCard = screen.getByText(/total check-ins/i).parentElement;
    expect(checkinsCard).not.toBeNull();
    expect(within(checkinsCard!).getByText('2')).toBeInTheDocument();

    const pausedSection = screen.getByLabelText(/paused habit history/i);
    expect(within(pausedSection).getByText('Cold Shower')).toBeInTheDocument();
    expect(within(pausedSection).getByText(/2 done/i)).toBeInTheDocument();

    // Open HabitDetailSheet from Progress Paused Habits and inspect + Resume
    await user.click(within(pausedSection).getByRole('button', { name: /cold shower/i }));
    const detailDialog = screen.getByRole('dialog');
    expect(within(detailDialog).getByText('Paused')).toBeInTheDocument();
    expect(within(detailDialog).getByText(/best streak/i)).toBeInTheDocument();
    await user.click(within(detailDialog).getByRole('button', { name: /resume habit/i }));
    expect(within(detailDialog).queryByText('Paused')).not.toBeInTheDocument();
    expect(within(detailDialog).getByRole('button', { name: /pause habit/i })).toBeInTheDocument();
    await user.click(within(detailDialog).getByRole('button', { name: /close habit details/i }));

    // Verify resumed on Today
    await user.click(screen.getByRole('button', { name: /^today$/i }));
    expect(screen.getByText('Cold Shower')).toBeInTheDocument();

    // Pause again from Library, test 2-step delete cancel & confirm
    await user.click(screen.getByRole('button', { name: /library/i }));
    await user.click(screen.getByRole('button', { name: /pause cold shower/i }));
    await user.click(screen.getByRole('button', { name: /delete cold shower permanently/i }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText(/all check-ins, heatmap history, and milestone badges will be erased/i)).toBeInTheDocument();

    // Cancel keeps habit intact
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.getByText('Cold Shower')).toBeInTheDocument();

    // Confirm Delete permanently removes habit and all logs
    await user.click(screen.getByRole('button', { name: /delete cold shower permanently/i }));
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));
    expect(screen.queryByText('Cold Shower')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^progress$/i }));
    expect(screen.getByText(/no progress data yet/i)).toBeInTheDocument();
  });

  it('supports 2-step delete from HabitDetailSheet and Edit Habit modal and resumes paused presets', async () => {
    const user = userEvent.setup();
    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);

    await user.click(screen.getByRole('button', { name: /load pack \(4\)/i }));

    // Delete from HabitDetailSheet with 2-step confirmation
    await user.click(screen.getByRole('button', { name: /^10k daily steps/i }));
    const detailDialog = screen.getByRole('dialog');
    await user.click(within(detailDialog).getByRole('button', { name: /delete 10k daily steps permanently/i }));
    expect(within(detailDialog).getByRole('alertdialog')).toBeInTheDocument();
    await user.click(within(detailDialog).getByRole('button', { name: /confirm delete/i }));
    expect(screen.queryByText('10k Daily Steps')).not.toBeInTheDocument();

    // Delete from Edit Habit modal with 2-step confirmation
    await user.click(screen.getByRole('button', { name: /^hydrate/i }));
    await user.click(screen.getByRole('button', { name: /edit hydrate/i }));
    const editDialog = screen.getAllByRole('dialog').at(-1)!;
    await user.click(within(editDialog).getByRole('button', { name: /delete hydrate permanently/i }));
    expect(within(editDialog).getByRole('alertdialog')).toBeInTheDocument();
    await user.click(within(editDialog).getByRole('button', { name: /confirm delete/i }));
    expect(screen.queryByText('Hydrate')).not.toBeInTheDocument();

    // Pause Deep Reading and resume it directly via Starter Presets without duplicating
    await user.click(screen.getByRole('button', { name: /library/i }));
    await user.click(screen.getByRole('button', { name: /pause deep reading/i }));
    expect(screen.getByText(/paused · tap to resume/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /deep reading paused · tap to resume/i }));
    expect(screen.queryByText(/paused habits/i)).not.toBeInTheDocument();
    expect(screen.getAllByText('Deep Reading').length).toBeGreaterThanOrEqual(1);
  });

  it('opens SharePreviewModal from Milestone Toast, HabitDetailSheet, and ProgressView with privacy & format controls', async () => {
    const user = userEvent.setup();
    const clipboardSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);

    await user.click(screen.getByRole('button', { name: /create custom habit/i }));
    await user.type(screen.getByLabelText(/habit name/i), 'Cold Shower');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    // Log 3 consecutive days (2026-12-03, 04, 05) to unlock the 3d Spark milestone toast
    await user.click(screen.getByRole('button', { name: '2026-12-03' }));
    await user.click(screen.getByRole('button', { name: /mark cold shower complete/i }));
    await user.click(screen.getByRole('button', { name: '2026-12-04' }));
    await user.click(screen.getByRole('button', { name: /mark cold shower complete/i }));
    await user.click(screen.getByRole('button', { name: '2026-12-05' }));
    await user.click(screen.getByRole('button', { name: /mark cold shower complete/i }));

    // Share straight from the unlocked milestone toast
    const toastShareBtn = screen.getByRole('button', { name: /share cold shower milestone/i });
    await user.click(toastShareBtn);

    const shareDialog = screen.getByRole('dialog', { name: /share cold shower/i });
    expect(within(shareDialog).queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument();
    expect(within(shareDialog).queryByRole('button', { name: /whatsapp/i })).not.toBeInTheDocument();
    expect(within(shareDialog).getByRole('button', { name: /status 9:16/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(shareDialog).getByRole('button', { name: /square 1:1/i }));
    await user.click(within(shareDialog).getByRole('button', { name: /12 weeks/i }));
    await user.type(within(shareDialog).getByLabelText(/your name/i), 'Suhas');

    await user.click(within(shareDialog).getByRole('button', { name: /copy link/i }));
    expect(clipboardSpy).toHaveBeenCalledTimes(1);
    const copiedHabitUrl = clipboardSpy.mock.calls[0]?.[0] ?? '';
    const decodedHabit = decodeSharePayload(`#${copiedHabitUrl.split('#')[1] ?? ''}`);
    expect(decodedHabit?.scope).toBe('habit');
    expect(decodedHabit?.weeks).toBe(12);
    expect(decodedHabit?.displayName).toBe('Suhas');
    expect(decodedHabit?.habit?.name).toBe('Cold Shower');
    expect(decodedHabit?.stats.primaryStreak).toBe(3);

    await user.click(within(shareDialog).getByRole('button', { name: /close share preview/i }));

    // Navigate to Progress tab and verify HabitDetailSheet Share & Overall Progress Share (privacy-safe by default)
    await user.click(screen.getByRole('button', { name: /^progress$/i }));
    await user.click(screen.getByRole('button', { name: /cold shower/i }));
    expect(screen.getByRole('button', { name: /share cold shower/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close habit details/i }));

    await user.click(screen.getByRole('button', { name: /share overall progress/i }));
    const overallDialog = screen.getByRole('dialog', { name: /share progress card/i });
    const highlightsSwitch = within(overallDialog).getByRole('switch', {
      name: /show habits on/i,
    });
    expect(highlightsSwitch).toHaveAttribute('aria-checked', 'true');

    await user.click(within(overallDialog).getByRole('button', { name: /copy link/i }));
    const publicOverallUrl = clipboardSpy.mock.calls[1]?.[0] ?? '';
    const decodedPublic = decodeSharePayload(`#${publicOverallUrl.split('#')[1] ?? ''}`);
    expect(decodedPublic?.scope).toBe('overall');
    expect(decodedPublic?.highlights).toHaveLength(1);
    const firstHighlight = decodedPublic?.highlights?.[0];
    expect(firstHighlight?.name).toBe('Cold Shower');
    expect(typeof firstHighlight?.icon).toBe('string');
    expect(firstHighlight?.icon).toBeTruthy();
    expect(firstHighlight?.schedule).toEqual({ kind: 'daily' });
    expect(firstHighlight?.target).toEqual({ kind: 'boolean' });
    expect(firstHighlight?.currentStreak).toBe(3);
    expect(typeof firstHighlight?.adherence30d).toBe('number');

    // Toggle Show Habits OFF to strip highlights for privacy
    await user.click(highlightsSwitch);
    expect(
      within(overallDialog).getByRole('switch', { name: /show habits off/i }),
    ).toHaveAttribute('aria-checked', 'false');
    await user.click(within(overallDialog).getByRole('button', { name: /copy link/i }));
    const privateOverallUrl = clipboardSpy.mock.calls[2]?.[0] ?? '';
    const decodedPrivate = decodeSharePayload(`#${privateOverallUrl.split('#')[1] ?? ''}`);
    expect(decodedPrivate?.scope).toBe('overall');
    expect(decodedPrivate?.highlights).toBeUndefined();
  });

  it('triggers Web Share API with a PNG image file when native file sharing is supported', async () => {
    const user = userEvent.setup();
    const shareSpy = vi.fn().mockResolvedValue(undefined);
    const canShareSpy = vi.fn().mockReturnValue(true);

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: shareSpy,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      writable: true,
      value: canShareSpy,
    });

    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'round',
      lineJoin: 'round',
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
      globalAlpha: 1,
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      arc: vi.fn(),
      rect: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn(() => ({ width: 40 })),
      fillText: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    } as unknown as CanvasRenderingContext2D;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob(['png-bytes'], { type: 'image/png' }));
    });

    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);
    await user.click(screen.getByRole('button', { name: /10k daily steps/i }));
    await user.click(screen.getByRole('button', { name: /^progress$/i }));
    await user.click(screen.getByRole('button', { name: /share overall progress/i }));

    await user.click(screen.getByRole('button', { name: /^share card$/i }));
    expect(shareSpy).toHaveBeenCalledTimes(1);
    const callArg = shareSpy.mock.calls[0]?.[0] as ShareData;
    expect(callArg.files).toHaveLength(1);
    expect(callArg.files?.[0]?.type).toBe('image/png');
    expect(callArg.text).toContain('#share=');

    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'canShare');
  });

  it('always renders Share Card when native file share is unavailable and falls back to PNG download', async () => {
    const user = userEvent.setup();
    const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const createObjectURL = vi.fn(() => 'blob:mock-share-card');
    const revokeObjectURL = vi.fn();

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });

    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'round',
      lineJoin: 'round',
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
      globalAlpha: 1,
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      arc: vi.fn(),
      rect: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn(() => ({ width: 40 })),
      fillText: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    } as unknown as CanvasRenderingContext2D;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob(['png-bytes'], { type: 'image/png' }));
    });
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);
      await user.click(screen.getByRole('button', { name: /10k daily steps/i }));
      await user.click(screen.getByRole('button', { name: /^progress$/i }));
      await user.click(screen.getByRole('button', { name: /share overall progress/i }));

      const dialog = screen.getByRole('dialog', { name: /share progress card/i });
      expect(within(dialog).getByRole('button', { name: /^share card$/i })).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: /^png$/i })).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: /copy link/i })).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: /download png/i })).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: /^share card$/i }));
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(within(dialog).getByRole('status')).toHaveTextContent(
        /direct image sharing is unavailable.*png saved/i,
      );
    } finally {
      if (originalCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
      } else {
        Reflect.deleteProperty(URL, 'createObjectURL');
      }
      if (originalRevokeObjectURL) {
        Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
      } else {
        Reflect.deleteProperty(URL, 'revokeObjectURL');
      }
    }
  });

  it('opens view-only SharedSnapshotModal from #share= without altering existing data and prefills Try This Habit', async () => {
    const user = userEvent.setup();
    const existingHabit: Habit = {
      id: 'h-existing',
      name: 'Hydrate',
      icon: 'droplets',
      color: 'cyan',
      schedule: { kind: 'daily' },
      target: { kind: 'numeric', target: 8, unit: 'glasses', step: 1 },
      createdAt: '2026-12-01',
      archived: false,
      order: 0,
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const repo = new MemoryRepository({
      schemaVersion: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      habits: [existingHabit],
      logs: {},
    });

    const sharedHabit: Habit = {
      id: 'shared-steps',
      name: '10k Daily Steps',
      icon: 'footprints',
      color: 'emerald',
      schedule: { kind: 'daily' },
      target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
      createdAt: '2026-12-01',
      archived: false,
      order: 0,
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const sharedLogs: Record<string, HabitLogEntry> = {
      [makeLogKey('shared-steps', '2026-12-03')]: { habitId: 'shared-steps', date: '2026-12-03', value: 10000, updatedAt: '' },
      [makeLogKey('shared-steps', '2026-12-04')]: { habitId: 'shared-steps', date: '2026-12-04', value: 10000, updatedAt: '' },
      [makeLogKey('shared-steps', '2026-12-05')]: { habitId: 'shared-steps', date: '2026-12-05', value: 10000, updatedAt: '' },
    };
    const payload = buildHabitSharePayload(sharedHabit, sharedLogs, '2026-12-05', {
      weeks: 12,
      displayName: 'Maya',
    });
    window.location.hash = `#share=${encodeSharePayload(payload)}`;

    render(<App repository={repo} initialToday="2026-12-05" />);

    const snapshotDialog = screen.getByRole('dialog', { name: /10k daily steps/i });
    expect(within(snapshotDialog).getByText(/shared · view only/i)).toBeInTheDocument();
    expect(within(snapshotDialog).getByText(/maya/i)).toBeInTheDocument();
    expect(within(snapshotDialog).getByText(/back to my habits/i)).toBeInTheDocument();
    expect(repo.load().habits).toHaveLength(1);
    expect(repo.load().habits[0]?.name).toBe('Hydrate');

    await user.click(within(snapshotDialog).getByRole('button', { name: /try this habit/i }));
    expect(window.location.hash).toBe('');

    const formDialog = screen.getByRole('dialog', { name: /new habit/i });
    expect(within(formDialog).getByLabelText(/habit name/i)).toHaveValue('10k Daily Steps');
    expect(within(formDialog).getByLabelText(/^target$/i)).toHaveValue('10000');
    expect(within(formDialog).getByLabelText(/^unit$/i)).toHaveValue('steps');

    await user.click(within(formDialog).getByRole('button', { name: /^create$/i }));
    expect(screen.getByText('Hydrate')).toBeInTheDocument();
    expect(screen.getByText('10k Daily Steps')).toBeInTheDocument();
    expect(repo.load().habits).toHaveLength(2);
  });

  it('supports selective import and paused-habit reactivation from an Overall #share= URL', async () => {
    const user = userEvent.setup();
    const existingHydrate: Habit = {
      id: 'h-local-hydrate',
      name: 'Hydrate',
      icon: 'droplets',
      color: 'cyan',
      schedule: { kind: 'daily' },
      target: { kind: 'numeric', target: 8, unit: 'glasses', step: 1 },
      createdAt: '2026-12-01',
      archived: false,
      order: 0,
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const pausedReading: Habit = {
      id: 'h-local-reading',
      name: 'Deep Reading',
      icon: 'book',
      color: 'violet',
      schedule: { kind: 'daily' },
      target: { kind: 'numeric', target: 20, unit: 'pages', step: 5 },
      createdAt: '2026-11-20',
      archived: true,
      pausedPeriods: [{ start: '2026-12-02' }],
      order: 1,
      updatedAt: '2026-12-02T00:00:00Z',
    };
    const existingReadingLog: HabitLogEntry = {
      habitId: 'h-local-reading',
      date: '2026-12-01',
      value: 20,
      updatedAt: '2026-12-01T12:00:00Z',
    };
    const repo = new MemoryRepository({
      schemaVersion: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      habits: [existingHydrate, pausedReading],
      logs: {
        [makeLogKey('h-local-reading', '2026-12-01')]: existingReadingLog,
      },
    });

    const senderHabits: Habit[] = [
      {
        id: 's-hydrate',
        name: 'Hydrate',
        icon: 'droplets',
        color: 'cyan',
        schedule: { kind: 'daily' },
        target: { kind: 'numeric', target: 8, unit: 'glasses', step: 1 },
        createdAt: '2026-12-01',
        archived: false,
        order: 0,
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 's-reading',
        name: 'Deep Reading',
        icon: 'book',
        color: 'violet',
        schedule: { kind: 'daily' },
        target: { kind: 'numeric', target: 30, unit: 'pages', step: 5 },
        createdAt: '2026-12-01',
        archived: false,
        order: 1,
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 's-steps',
        name: '10k Daily Steps',
        icon: 'footprints',
        color: 'emerald',
        schedule: { kind: 'daily' },
        target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
        createdAt: '2026-12-01',
        archived: false,
        order: 2,
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 's-strength',
        name: 'Strength Training',
        icon: 'dumbbell',
        color: 'amber',
        schedule: { kind: 'custom_days', days: [1, 3, 5] },
        target: { kind: 'boolean' },
        createdAt: '2026-12-01',
        archived: false,
        order: 3,
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];
    const senderLogs: Record<string, HabitLogEntry> = {
      [makeLogKey('s-hydrate', '2026-12-05')]: { habitId: 's-hydrate', date: '2026-12-05', value: 8, updatedAt: '' },
      [makeLogKey('s-reading', '2026-12-05')]: { habitId: 's-reading', date: '2026-12-05', value: 30, updatedAt: '' },
      [makeLogKey('s-steps', '2026-12-05')]: { habitId: 's-steps', date: '2026-12-05', value: 10000, updatedAt: '' },
      [makeLogKey('s-strength', '2026-12-04')]: { habitId: 's-strength', date: '2026-12-04', value: 1, updatedAt: '' },
    };
    const payload = buildOverallSharePayload(senderHabits, senderLogs, '2026-12-05', {
      weeks: 12,
      displayName: 'Alex',
    });
    window.location.hash = `#share=${encodeSharePayload(payload)}`;

    render(<App repository={repo} initialToday="2026-12-05" />);

    const snapshotDialog = screen.getByRole('dialog', { name: /alex's consistency/i });
    expect(within(snapshotDialog).getByText('Habit Sparta')).toBeInTheDocument();
    expect(within(snapshotDialog).getByText(/shared · view only/i)).toBeInTheDocument();
    expect(within(snapshotDialog).getByText(/local-first · offline pwa/i)).toBeInTheDocument();

    // Shared Habits section appears ABOVE Consistency Heatmap in DOM order
    const activitiesHeading = within(snapshotDialog).getByRole('heading', {
      name: /shared habits \(4\)/i,
    });
    const heatmapHeading = within(snapshotDialog).getByRole('heading', {
      name: /consistency heatmap/i,
    });
    expect(
      activitiesHeading.compareDocumentPosition(heatmapHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Status pills & checkbox defaults
    expect(within(snapshotDialog).getByText('On board')).toBeInTheDocument();
    expect(within(snapshotDialog).getByText('Paused · will resume')).toBeInTheDocument();

    const hydrateCheckbox = within(snapshotDialog).getByRole('checkbox', { name: /select hydrate/i });
    const readingCheckbox = within(snapshotDialog).getByRole('checkbox', { name: /select deep reading/i });
    const stepsCheckbox = within(snapshotDialog).getByRole('checkbox', { name: /select 10k daily steps/i });
    const strengthCheckbox = within(snapshotDialog).getByRole('checkbox', { name: /select strength training/i });

    expect(hydrateCheckbox).toBeDisabled();
    expect(hydrateCheckbox).not.toBeChecked();
    expect(readingCheckbox).toBeEnabled();
    expect(readingCheckbox).toBeChecked();
    expect(stepsCheckbox).toBeEnabled();
    expect(stepsCheckbox).toBeChecked();
    expect(strengthCheckbox).toBeEnabled();
    expect(strengthCheckbox).toBeChecked();
    expect(within(snapshotDialog).getByRole('button', { name: /import all \(3\)/i })).toBeInTheDocument();

    // Deselect Strength Training and import the remaining 2
    await user.click(strengthCheckbox);
    const importBtn = within(snapshotDialog).getByRole('button', { name: /import selected \(2\)/i });
    await user.click(importBtn);

    expect(window.location.hash).toBe('');
    expect(screen.queryByRole('dialog', { name: /alex's consistency/i })).not.toBeInTheDocument();

    const saved = repo.load();
    expect(saved.habits).toHaveLength(3);
    expect(saved.habits.filter((h) => h.name === 'Hydrate')).toHaveLength(1);
    expect(saved.habits.some((h) => h.name === 'Strength Training')).toBe(false);
    expect(saved.habits.some((h) => h.name === '10k Daily Steps')).toBe(true);

    const reactivatedReading = saved.habits.find((h) => h.name === 'Deep Reading');
    expect(reactivatedReading?.id).toBe('h-local-reading');
    expect(reactivatedReading?.archived).toBe(false);
    expect(saved.logs[makeLogKey('h-local-reading', '2026-12-01')]?.value).toBe(20);

    expect(screen.getByRole('status')).toHaveTextContent(/added 1 habit, resumed 1/i);
    expect(screen.getByText('Deep Reading')).toBeInTheDocument();
    expect(screen.getByText('10k Daily Steps')).toBeInTheDocument();
    expect(screen.getByText('Hydrate')).toBeInTheDocument();
  });

  it('opens prefilled HabitFormModal when clicking customize inside an Overall #share= modal', async () => {
    const user = userEvent.setup();
    const senderHabits: Habit[] = [
      {
        id: 's-steps',
        name: '10k Daily Steps',
        icon: 'footprints',
        color: 'emerald',
        schedule: { kind: 'daily' },
        target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
        createdAt: '2026-12-01',
        archived: false,
        order: 0,
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 's-strength',
        name: 'Strength Training',
        icon: 'dumbbell',
        color: 'amber',
        schedule: { kind: 'custom_days', days: [1, 3, 5] },
        target: { kind: 'boolean' },
        createdAt: '2026-12-01',
        archived: false,
        order: 1,
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];
    const payload = buildOverallSharePayload(senderHabits, {}, '2026-12-05', {
      weeks: 12,
      displayName: 'Sam',
    });
    window.location.hash = `#share=${encodeSharePayload(payload)}`;

    const repo = new MemoryRepository();
    render(<App repository={repo} initialToday="2026-12-05" />);

    const snapshotDialog = screen.getByRole('dialog', { name: /sam's consistency/i });
    await user.click(within(snapshotDialog).getByRole('button', { name: /customize 10k daily steps/i }));

    expect(window.location.hash).toBe('');
    const formDialog = screen.getByRole('dialog', { name: /new habit/i });
    expect(within(formDialog).getByLabelText(/habit name/i)).toHaveValue('10k Daily Steps');
    expect(within(formDialog).getByLabelText(/^target$/i)).toHaveValue('10000');
    expect(within(formDialog).getByLabelText(/^unit$/i)).toHaveValue('steps');
    expect(within(formDialog).getByLabelText(/step$/i)).toHaveValue('500');
  });

  it('ignores malformed #share= URL fragments cleanly', () => {
    window.location.hash = '#share=corrupted_token_123';
    render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/create your first habit/i)).toBeInTheDocument();
  });

  it('shows the DEV badge only when VITE_APP_ENV is dev', () => {
    vi.stubEnv('VITE_APP_ENV', 'production');
    const { unmount } = render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);
    expect(screen.queryByLabelText(/development environment/i)).not.toBeInTheDocument();
    unmount();

    vi.stubEnv('VITE_APP_ENV', 'dev');
    try {
      render(<App repository={new MemoryRepository()} initialToday="2026-12-05" />);
      expect(screen.getByLabelText(/development environment/i)).toHaveTextContent('DEV');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
