import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { config } from './config.ts';
import { OpenInSoba } from './open-in-soba.tsx';
import { opensInApp } from './opens-in-app.ts';

const DOWNLOAD_URL = 'https://example.com/soba';
const LOCAL_BOARD = new URL('http://localhost:6013/');
const SERVER_VIEW = new URL('https://design.example.com/?board=cards#screen=Cart');

afterEach(() => {
  cleanup();
  delete config.appDownloadUrl;
  delete document.documentElement.dataset['desktopApp'];
});

it.each([
  ['a server', SERVER_VIEW, true],
  ['this computer', LOCAL_BOARD, false],
])('leads from the browser to the app for a board of %s: %s', (_name, address, expected) => {
  config.appDownloadUrl = DOWNLOAD_URL;

  expect(opensInApp(address)).toBe(expected);
});

it('keeps the board of a server in the Mac app', () => {
  config.appDownloadUrl = DOWNLOAD_URL;
  document.documentElement.dataset['desktopApp'] = 'macos';

  expect(opensInApp(SERVER_VIEW)).toBe(false);
});

it('keeps each board in the browser while the team names no download', () => {
  expect(opensInApp(SERVER_VIEW)).toBe(false);
});

it('opens the same view in the app, or leads to the app', () => {
  render(<OpenInSoba downloadUrl={DOWNLOAD_URL} view={SERVER_VIEW} />);

  expect(screen.getByRole('heading', { name: config.name })).toBeDefined();

  expect(screen.getByRole('link', { name: 'Open in Soba' }).getAttribute('href')).toBe(
    'soba://design.example.com/?board=cards#screen=Cart',
  );

  expect(screen.getByRole('link', { name: 'Get Soba' }).getAttribute('href')).toBe(DOWNLOAD_URL);
});
