import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('App scaffold', () => {
  it('renders the Habit Sparta workspace shell', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', { name: /habit sparta/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/workspace scaffold ready/i)).toBeInTheDocument();
  });
});
