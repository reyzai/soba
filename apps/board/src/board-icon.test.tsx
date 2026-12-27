import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

const PICTURE = 'url("data:image/svg+xml,")';
const root = document.documentElement;

afterEach(() => {
  root.style.removeProperty('--symbol-chevron-right');
  root.style.removeProperty('--symbol-macwindow');
});

it('shows the symbol that the Mac app gives', () => {
  root.style.setProperty('--symbol-chevron-right', PICTURE);

  const { container } = render(<BoardIcon symbol="chevron.right" />);
  const [symbol] = container.children;

  expect(symbol && getComputedStyle(symbol).mask).toContain(PICTURE);
});

it.each(['no.such.symbol', 'two words', 'house);'])(
  'shows the fallback when macOS has no symbol of the name %s',
  (name) => {
    root.style.setProperty('--symbol-macwindow', PICTURE);

    const { container } = render(<BoardIcon fallback="macwindow" symbol={name} />);
    const [symbol] = container.children;

    expect(symbol && getComputedStyle(symbol).mask).toContain(PICTURE);
  },
);

it('draws nothing where nobody gives the symbol, and its button keeps its name', () => {
  render(
    <button aria-label="Open" type="button">
      <BoardIcon symbol="chevron.right" />
    </button>,
  );

  const [symbol] = screen.getByRole('button', { name: 'Open' }).children;

  // Without a picture, a mask would show the whole box in the colour of the text.
  expect(symbol && getComputedStyle(symbol).mask).toContain('linear-gradient(transparent');
});
