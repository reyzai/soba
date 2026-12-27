import { expect, it } from 'vitest';

import { watchApp } from '#test/render/mac-app.ts';

import { findPageIcon, requestPageIcons } from './find-page-icon.ts';

it('asks the Mac app once for the symbol of each page', () => {
  const calls = watchApp();

  requestPageIcons();

  const names = calls.map((call) => (call.command === 'draw_symbol' ? call.name : null));

  expect(names).toContain(findPageIcon('Shop / Orders / Orders'));
  expect(new Set(names).size).toBe(names.length);
});
