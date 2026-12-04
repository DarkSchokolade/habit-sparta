import { fireEvent, render, screen } from '@testing-library/react';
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
});
