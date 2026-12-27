import { useSyncExternalStore } from 'react';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribe(onChange: () => void): () => void {
  const query = matchMedia(DARK_QUERY);

  query.addEventListener('change', onChange);

  return () => {
    query.removeEventListener('change', onChange);
  };
}

function readSystemTheme(): 'dark' | 'light' {
  return matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function useSystemTheme(): 'dark' | 'light' {
  return useSyncExternalStore(subscribe, readSystemTheme);
}
