import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { DEFAULT_SIDEBAR_WIDTH_PX, MIN_SIDEBAR_WIDTH_PX } from './sidebar-width.ts';

const STORAGE_KEY = 'soba-sidebar-width';

// The board reads the saved width once, when its page loads.
async function loadSidebarWidth(): Promise<number> {
  const { useSidebarWidth } = await import('./sidebar-width.ts');

  return renderHook(useSidebarWidth).result.current;
}

beforeEach(() => {
  vi.resetModules();
});

it('starts with the width that the person chose last', async () => {
  localStorage.setItem(STORAGE_KEY, String(MIN_SIDEBAR_WIDTH_PX));

  await expect(loadSidebarWidth()).resolves.toBe(MIN_SIDEBAR_WIDTH_PX);
});

it.each(['{', '"304"', '9000'])(
  'starts with the first width when the saved one is %s',
  async (saved) => {
    localStorage.setItem(STORAGE_KEY, saved);

    await expect(loadSidebarWidth()).resolves.toBe(DEFAULT_SIDEBAR_WIDTH_PX);
  },
);
