import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
});
