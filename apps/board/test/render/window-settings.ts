import { act } from '@testing-library/react';
import { DetachedWindowAPI } from 'happy-dom';

// The `render` project's environment puts happy-dom's API on the global object.
declare global {
  var happyDOM: unknown;
}

function readWindowApi(): DetachedWindowAPI {
  const api = globalThis.happyDOM;

  if (!(api instanceof DetachedWindowAPI)) {
    throw new TypeError('The render project runs on happy-dom.');
  }

  return api;
}

export function changeSystemTheme(theme: 'dark' | 'light'): void {
  readWindowApi().settings.device.prefersColorScheme = theme;

  // A media query of happy-dom reads the settings again when the window gets a new size.
  act(() => {
    globalThis.dispatchEvent(new Event('resize'));
  });
}

export function changeWindowWidth(width: number): void {
  act(() => {
    readWindowApi().setViewport({ width });
  });
}
