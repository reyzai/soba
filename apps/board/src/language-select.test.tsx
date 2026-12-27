import { render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { user } from '#test/render/commands.ts';

import { LanguageSelect } from './language-select.tsx';

const LANGUAGES = [
  { label: 'TR', name: 'Türkçe', value: 'tr' },
  { label: 'EN', name: 'English', value: 'en' },
  { label: 'DE', name: 'Deutsch', value: 'de' },
  { label: 'FR', name: 'Français', value: 'fr' },
];

it('shows the code of the open language, and lists each one by its own name', async () => {
  render(<LanguageSelect languages={LANGUAGES} value="en" onValueChange={vi.fn()} />);

  const button = screen.getByRole('combobox', { name: 'Screen language' });

  expect(button.textContent).toBe('EN');

  await user.click(button);

  const options = within(await screen.findByRole('listbox')).getAllByRole('option');

  expect(options.map(({ textContent }) => textContent)).toStrictEqual([
    'TürkçeTR',
    'EnglishEN',
    'DeutschDE',
    'FrançaisFR',
  ]);

  expect(options.map((option) => option.getAttribute('aria-selected'))).toStrictEqual([
    'false',
    'true',
    'false',
    'false',
  ]);
});

it('jumps to a language with its first letter', async () => {
  const onValueChange = vi.fn();

  render(<LanguageSelect languages={LANGUAGES} value="tr" onValueChange={onValueChange} />);

  await user.click(screen.getByRole('combobox', { name: 'Screen language' }));
  await screen.findByRole('listbox');
  await user.keyboard('f');

  await waitFor(() => {
    expect(document.activeElement?.textContent).toBe('FrançaisFR');
  });

  await user.keyboard('{Enter}');

  expect(onValueChange).toHaveBeenCalledWith('fr');
});

it('is not there with one language', () => {
  render(<LanguageSelect languages={LANGUAGES.slice(0, 1)} value="tr" onValueChange={vi.fn()} />);

  expect(screen.queryByRole('combobox')).toBeNull();
});
