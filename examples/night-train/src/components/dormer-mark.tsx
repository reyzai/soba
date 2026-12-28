import type { JSX } from 'react';

/** The mark of the product: a train window, with the sun of the arrival or the moon in it. */
export function DormerMark(): JSX.Element {
  return (
    <svg aria-hidden="true" className="h-8 w-6" fill="none" viewBox="0 0 24 32">
      <rect className="fill-frame" height="32" rx="8" width="24" />
      <path className="fill-dusk dark:fill-deep" d="M3 11h18v13a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z" />
      <path className="fill-dawn dark:fill-wall" d="M3 9V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v1z" />
      <path className="fill-linen dark:hidden" d="M6 24a6 6 0 0 1 12 0z" />
      <circle className="hidden fill-lamp dark:inline" cx="14" cy="17" r="4" />
      <path className="fill-frame" d="M3 24h18a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z" />
    </svg>
  );
}
