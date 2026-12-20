import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from './App';
import { createEmptySnapshot } from './storage/localStorageAdapter';
import type { HabitStorageRepository } from './storage/repository';
import type { AppDataSnapshot } from './types/habit';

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
