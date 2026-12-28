import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { scoreLabel } from '../src/lib/api';

vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('Not signed in'))));

describe('DF Optimize frontend', () => {
  it('renders the manager-facing scanner and optimization choices', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /make wordpress feel instant/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Paste your website link here')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /1\. audit website — find mistakes/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /2\. optimize now/i }).length).toBeGreaterThan(0);
    expect(screen.getByText(/compress images to webp/i)).toBeInTheDocument();
    expect(screen.getByText(/backup first, always/i)).toBeInTheDocument();
  });

  it('labels scores consistently', () => {
    expect(scoreLabel(95)).toBe('Excellent');
    expect(scoreLabel(72)).toBe('Good');
    expect(scoreLabel(55)).toBe('Needs work');
    expect(scoreLabel(30)).toBe('Critical');
  });
});
