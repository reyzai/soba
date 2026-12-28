import { forwardAgentRuns } from '@soba/desktop/scripts/forward-agent-runs';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { closeOpenPin, dropNewPin } from '#src/open-comment.ts';

import { WIDE_WINDOW_PX } from './record-layout.ts';
import { renderBoard } from './render-board.tsx';

// The smallest window of the Mac app.
const SMALLEST_WINDOW_PX = 820;

const FIELD = page.getByRole('textbox', { name: 'Add a comment' });
const LIST = page.getByRole('listbox', { name: 'Suggestions' });
const NEW_COMMENT = page.getByRole('dialog', { name: 'New comment' });
const REPLY = page.getByRole('textbox', { name: 'Reply' });

// The part of the Mac app that the page asks. It has two agents, and starts none.
forwardAgentRuns({
  changeRun: (_request, onAnswer) => {
    onAnswer(false);
  },
  claimRuns: (_request, onAnswer) => {
    onAnswer(null);
  },
  getRunAgents: (onAnswer) => {
    onAnswer([
      { agent: 'claudeCode', isTooOld: false },
      { agent: 'codex', isTooOld: false },
    ]);
  },
  getRuns: (onAnswer) => {
    onAnswer([]);
  },
  openAccess: () => undefined,
  startRuns: (_request, onAnswer) => {
    onAnswer(false);
  },
});

async function openField(windowWidth: number): Promise<void> {
  await renderBoard(windowWidth);
  await userEvent.keyboard('c');
  await page.getByRole('button', { name: 'Comment on Full' }).click();
  await expect.element(FIELD).toHaveFocus();
}

// The row that a screen reader hears while the focus is in the field.
function readActiveRow(): string | undefined {
  const id = FIELD.element().getAttribute('aria-activedescendant') ?? '';

  return document.querySelector(`[id="${id}"]`)?.textContent;
}

beforeEach(() => {
  document.documentElement.dataset['agentRuns'] = '';
});

afterEach(() => {
  delete document.documentElement.dataset['agentRuns'];
  closeOpenPin();
  dropNewPin();
});

it('picks an agent with the arrow keys, and the focus stays in the field', async () => {
  await openField(WIDE_WINDOW_PX);
  await userEvent.keyboard('Ask @');
  await expect.element(page.getByRole('option', { name: 'Claude Code' })).toBeVisible();
  await expect.poll(readActiveRow).toBe('Claude Code');

  await userEvent.keyboard('{ArrowDown}');
  await expect.poll(readActiveRow).toBe('Codex');
  await expect.element(FIELD).toHaveFocus();

  await userEvent.keyboard('{Enter}now');
  await expect.element(FIELD).toHaveTextContent('Ask @Codex now');
  await expect.element(LIST).not.toBeInTheDocument();
});

it('takes the whole mention away with one Backspace', async () => {
  await openField(WIDE_WINDOW_PX);
  await userEvent.keyboard('Ask @cod{Enter}{Backspace}{Backspace}');

  await expect.poll(() => FIELD.element().textContent).toBe('Ask ');
});

it('closes only the list with Escape, and the comment with the next one', async () => {
  await openField(WIDE_WINDOW_PX);
  await userEvent.keyboard('@');
  await expect.element(LIST).toBeVisible();
  await userEvent.keyboard('{Escape}');

  await expect.element(LIST).not.toBeInTheDocument();
  await expect.element(NEW_COMMENT).toBeVisible();

  await userEvent.keyboard('{Escape}');
  await expect.element(NEW_COMMENT).not.toBeInTheDocument();
});

it('keeps the list as wide as the field, and in the smallest window', async () => {
  await openField(SMALLEST_WINDOW_PX);
  await userEvent.keyboard('@');
  await expect.element(LIST).toBeVisible();

  const field = FIELD.element().closest('[data-slot=input-group]');
  const list = LIST.element().closest('[data-slot=popover-content]');

  // Both grow for a moment when they open.
  await expect
    .poll(() => {
      const { width = 0 } = list?.getBoundingClientRect() ?? {};

      return width - (field?.getBoundingClientRect().width ?? 0);
    })
    .toBeCloseTo(0);

  const { bottom = 0, left = 0, right = 0 } = list?.getBoundingClientRect() ?? {};

  expect(left).toBeGreaterThanOrEqual(0);
  expect(right).toBeLessThanOrEqual(window.innerWidth);
  expect(bottom).toBeLessThanOrEqual(window.innerHeight);
});

it('keeps the caret in the field through a send, for the next reply', async () => {
  await openField(WIDE_WINDOW_PX);
  await userEvent.keyboard('Too dark{Enter}');
  await REPLY.click();
  await userEvent.keyboard('First{Enter}');

  await expect
    .element(page.getByRole('region', { name: 'Comment' }).getByText('First'))
    .toBeVisible();

  await expect.poll(() => REPLY.element().textContent).toBe('');
  await expect.element(REPLY).toHaveFocus();
  await userEvent.keyboard('Second');
  await expect.element(REPLY).toHaveTextContent('Second');
});
