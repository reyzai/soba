import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { user } from '#test/render/commands.ts';

// The board reads the settings when it loads, so the menu loads again after them.
async function renderCardMenu(): Promise<void> {
  Object.assign(globalThis, {
    sobaConfig: {
      name: 'Shop',
      storybooks: [{ prefix: 'web' }],
      viewports: [{ height: 844, label: 'Phone', value: 'phone', width: 390 }],
    },
  });

  vi.resetModules();

  const { CardMenu } = await import('./card-menu.tsx');

  render(
    <CardMenu
      hasVersions
      isInPresentation={false}
      name="Full"
      onPresentationChange={vi.fn()}
      onSideBySide={vi.fn()}
    />,
  );
}

it('offers no comparison to a team with a single language and a single size', async () => {
  await renderCardMenu();
  await user.click(screen.getByRole('button', { name: 'More for Full' }));
  await screen.findByRole('menuitem', { name: 'Themes' });

  expect(screen.getAllByRole('menuitem').map(({ textContent }) => textContent)).toStrictEqual([
    'Themes',
    'Versions',
  ]);
});
