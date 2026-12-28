import { afterEach, expect, it } from 'vitest';

import { markText } from './mark-text.ts';
import { MarkedTexts } from './marked-texts.ts';

const SOURCE = { catalog: 'apps/web', key: 'cancel' };

function cancel(): string {
  return markText('Vazgeç', SOURCE);
}

function close(): string {
  return markText('Vazgeç', { catalog: 'apps/web', key: 'close' });
}

function writeHeading(name: string): string {
  return markText(`Join ${name}`, { catalog: 'packages/panels', key: 'heading' });
}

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
  const title = addButton(`1 · ${writeHeading('Acme')}`);
  const button = addButton(cancel());

  texts.watch(document);
  texts.showEdits([JOIN_EDIT]);

  expect(title.textContent).toBe('1 · Acme invites you');
  expect(button.textContent).toBe('Vazgeç');
});

it('shows a new text in what the page writes later, and in labels and fields', async () => {
  const input = document.createElement('input');

  input.setAttribute('aria-label', writeHeading('Acme'));
  input.value = writeHeading('Acme');
  document.body.append(input);
  texts.watch(document);
  texts.showEdits([JOIN_EDIT]);

  const title = addButton(writeHeading('Ada'));

  await waitForObserver();

  expect(title.textContent).toBe('Ada invites you');
  expect(input.getAttribute('aria-label')).toBe('Acme invites you');
  expect(input.value).toBe('Acme invites you');
});

it('brings the text of the message back', () => {
  const title = addButton(writeHeading('Acme'));

  texts.watch(document);
  texts.showEdits([JOIN_EDIT]);
  texts.showEdits([]);

  expect(title.textContent).toBe('Join Acme');
});

it('leaves the text that a person typed into a field', () => {
  const input = document.createElement('input');

  input.value = writeHeading('Acme');
  document.body.append(input);
  texts.watch(document);
  input.value = 'Ada';
  texts.showEdits([JOIN_EDIT]);

  expect(input.value).toBe('Ada');
});

it('shows a new text inside another message', () => {
  const app = markText('Claude', { catalog: 'apps/web', key: 'claude' });
  const title = addButton(writeHeading(app));

  texts.watch(document);

  texts.showEdits([
    JOIN_EDIT,
    { catalog: 'apps/web', key: 'claude', texts: [{ from: 'Claude', placeholders: [], to: 'AI' }] },
  ]);

  expect(title.textContent).toBe('AI invites you');
});

it('shows a new text around a tag', () => {
  const button = addButton('');

  // The component of a library reads the tag out of the text, and makes an element of it.
  button.innerHTML = markText('Sign in as <b>bob@example.com</b>', {
    catalog: 'apps/web',
    key: 'signIn',
  });

  texts.watch(document);

  expect(button.innerHTML).toBe('Sign in as <b>bob@example.com</b>');

  texts.showEdits([
    {
      catalog: 'apps/web',
      key: 'signIn',
      texts: [
        {
          from: 'Sign in as <b>{email}</b>',
          placeholders: [
            { isTag: true, text: '<b>' },
            { isTag: false, text: '{email}' },
            { isTag: true, text: '</b>' },
          ],
          to: '<b>{email}</b> signs in',
        },
      ],
    },
  ]);

  expect(button.innerHTML).toBe('<b>bob@example.com</b> signs in');
});

it('gives the same text for the same message, so a story finds it', () => {
  expect(writeHeading('Acme')).toBe(writeHeading('Acme'));
});

it('keeps the message of a label that an element gets right after it is added', async () => {
  texts.watch(document);

  const button = addButton('Cancel');

  button.title = cancel();
  await waitForObserver();

  expect(texts.findLabels(button).map(({ key }) => key)).toStrictEqual(['cancel']);
});

it('lists each message of the page once, also those of its labels', async () => {
  texts.watch(document);
  addButton(cancel());
  addButton(cancel()).setAttribute('aria-label', writeHeading('Acme'));
  addButton('Not a message');
  await waitForObserver();

  expect(texts.listAddresses()).toStrictEqual([
    SOURCE,
    { catalog: 'packages/panels', key: 'heading' },
  ]);
});
