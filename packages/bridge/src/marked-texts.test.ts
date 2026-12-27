import { afterEach, expect, it } from 'vitest';

import { markMessage } from './mark-message.ts';
import { MarkedTexts } from './marked-texts.ts';

const SOURCE = { catalog: 'apps/web', key: 'cancel' };

const cancel = markMessage(() => 'Vazgeç', SOURCE);
const close = markMessage(() => 'Vazgeç', { catalog: 'apps/web', key: 'close' });

const heading = markMessage((inputs?: { readonly name: string }) => `Join ${inputs?.name}`, {
  catalog: 'packages/panels',
  key: 'heading',
});

const JOIN_EDIT = {
  catalog: 'packages/panels',
  key: 'heading',
  texts: [
    {
      from: 'Join {name}',
      placeholders: [{ isTag: false, text: '{name}' }],
      to: '{name} invites you',
    },
  ],
};

// Less than a whole mark.
const CUT_MARK_LENGTH = 5;

const texts = new MarkedTexts();

// An observer runs in a microtask, before the browser paints.
async function waitForObserver(): Promise<void> {
  await Promise.resolve();
}

function addButton(text: string): HTMLButtonElement {
  const button = document.createElement('button');

  button.append(text);
  document.body.append(button);

  return button;
}

afterEach(() => {
  texts.stop();
  texts.showEdits([]);
  document.body.replaceChildren();
});

it('tells two messages with the same text apart', () => {
  const first = addButton(cancel());
  const second = addButton(close());

  texts.watch(document);

  expect(texts.findMessages(first)).toStrictEqual([{ ...SOURCE, index: 0, segments: ['Vazgeç'] }]);

  expect(texts.findMessages(second)[0]?.key).toBe('close');
});

it('leaves the text of the page as the message wrote it', () => {
  const button = addButton(cancel());

  texts.watch(document);

  expect(button.textContent).toBe('Vazgeç');
});

it('finds each message of a text that joins two', () => {
  const button = addButton(`${cancel()} · ${close()}`);

  texts.watch(document);

  expect(button.textContent).toBe('Vazgeç · Vazgeç');
  expect(texts.findMessages(button).map(({ key }) => key)).toStrictEqual(['cancel', 'close']);
});

it('finds the message of a label and of a placeholder', () => {
  const input = document.createElement('input');

  input.setAttribute('aria-label', cancel());
  input.setAttribute('placeholder', close());
  document.body.append(input);
  texts.watch(document);

  expect(input.getAttribute('aria-label')).toBe('Vazgeç');
  expect(input.getAttribute('placeholder')).toBe('Vazgeç');
  expect(texts.findMessages(input).map(({ key }) => key)).toStrictEqual(['cancel', 'close']);
});

it('finds the message in the value of a field, which no attribute holds', async () => {
  const input = document.createElement('input');

  input.value = cancel();
  document.body.append(input);
  texts.watch(document);

  expect(input.value).toBe('Vazgeç');
  expect(texts.findMessages(input).map(({ key }) => key)).toStrictEqual(['cancel']);

  // React writes the value into the field, then into its attribute.
  input.value = close();
  input.defaultValue = close();
  await waitForObserver();

  expect(input.value).toBe('Vazgeç');
  expect(texts.findMessages(input).map(({ key }) => key)).toStrictEqual(['close']);
});

it('reads a text that the page changes later', async () => {
  const button = addButton('24');

  texts.watch(document);
  button.firstChild?.replaceWith(cancel());
  await waitForObserver();

  expect(button.textContent).toBe('Vazgeç');
  expect(texts.findMessages(button)[0]?.key).toBe('cancel');

  button.setAttribute('title', close());
  button.replaceChildren('24');
  await waitForObserver();

  expect(texts.findMessages(button).map(({ key }) => key)).toStrictEqual(['close']);
});

it('forgets the message of a text that is data now', async () => {
  const button = addButton(cancel());

  texts.watch(document);

  if (button.firstChild !== null) {
    button.firstChild.nodeValue = 'Elif';
  }

  await waitForObserver();

  expect(texts.findMessages(button)).toStrictEqual([]);
});

it('takes the rest of a mark away from a text that the page cut', () => {
  const button = addButton(cancel().slice(0, 'Vazgeç'.length + CUT_MARK_LENGTH));

  texts.watch(document);

  expect(button.textContent).toBe('Vazgeç');
  expect(texts.findMessages(button)).toStrictEqual([]);
});

it('keeps a joined emoji', () => {
  const button = addButton(`👩‍💻 ${cancel()}`);

  texts.watch(document);

  expect(button.textContent).toBe('👩‍💻 Vazgeç');
});

it('shows a new text at once, with the values of the shown one', () => {
  const title = addButton(`1 · ${heading({ name: 'Acme' })}`);
  const button = addButton(cancel());

  texts.watch(document);
  texts.showEdits([JOIN_EDIT]);

  expect(title.textContent).toBe('1 · Acme invites you');
  expect(button.textContent).toBe('Vazgeç');
});

it('shows a new text in what the page writes later, and in labels and fields', async () => {
  const input = document.createElement('input');

  input.setAttribute('aria-label', heading({ name: 'Acme' }));
  input.value = heading({ name: 'Acme' });
  document.body.append(input);
  texts.watch(document);
  texts.showEdits([JOIN_EDIT]);

  const title = addButton(heading({ name: 'Ada' }));

  await waitForObserver();

  expect(title.textContent).toBe('Ada invites you');
  expect(input.getAttribute('aria-label')).toBe('Acme invites you');
  expect(input.value).toBe('Acme invites you');
});

it('brings the text of the message back', () => {
  const title = addButton(heading({ name: 'Acme' }));

  texts.watch(document);
  texts.showEdits([JOIN_EDIT]);
  texts.showEdits([]);

  expect(title.textContent).toBe('Join Acme');
});

it('leaves the text that a person typed into a field', () => {
  const input = document.createElement('input');

  input.value = heading({ name: 'Acme' });
  document.body.append(input);
  texts.watch(document);
  input.value = 'Ada';
  texts.showEdits([JOIN_EDIT]);

  expect(input.value).toBe('Ada');
});

it('shows a new text inside another message', () => {
  const app = markMessage(() => 'Claude', { catalog: 'apps/web', key: 'claude' });
  const title = addButton(heading({ name: app() }));

  texts.watch(document);

  texts.showEdits([
    JOIN_EDIT,
    { catalog: 'apps/web', key: 'claude', texts: [{ from: 'Claude', placeholders: [], to: 'AI' }] },
  ]);

  expect(title.textContent).toBe('AI invites you');
});

it('shows a new text around a tag', () => {
  const signIn = markMessage(
    Object.assign(() => 'Sign in as bob@example.com', {
      parts: () => [
        { type: 'text', value: 'Sign in as ' },
        { name: 'address', type: 'markup-start' },
        { type: 'text', value: 'bob@example.com' },
        { name: 'address', type: 'markup-end' },
      ],
    }),
    { catalog: 'apps/web', key: 'signIn' },
  );

  const [before, , address, , after] = signIn.parts?.() ?? [];
  const button = addButton(before?.value ?? '');
  const bold = document.createElement('b');

  bold.append(address?.value ?? '');
  button.append(bold, after?.value ?? '');
  texts.watch(document);

  expect(button.innerHTML).toBe('Sign in as <b>bob@example.com</b>');
  expect(texts.findMessages(bold)[0]?.key).toBe('signIn');

  texts.showEdits([
    {
      catalog: 'apps/web',
      key: 'signIn',
      texts: [
        {
          from: 'Sign in as {#address}{email}{/address}',
          placeholders: [
            { isTag: true, text: '{#address}' },
            { isTag: false, text: '{email}' },
            { isTag: true, text: '{/address}' },
          ],
          to: '{#address}{email}{/address} signs in',
        },
      ],
    },
  ]);

  expect(button.innerHTML).toBe('<b>bob@example.com</b> signs in');
});

it('gives the same text for the same message, so a story finds it', () => {
  expect(heading({ name: 'Acme' })).toBe(heading({ name: 'Acme' }));
});
