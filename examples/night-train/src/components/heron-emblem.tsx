import type { JSX } from 'react';

/** The bird that gives the train to Venice its name. */
export function HeronEmblem(): JSX.Element {
  return (
    <svg aria-hidden="true" className="size-16" fill="none" viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="30.500" stroke="currentColor" strokeWidth="1.500" />
      <circle cx="32" cy="32" r="27.500" stroke="currentColor" strokeWidth="0.750" />

      <path
        d="M27.500 13.500c-2.800-1.800-6.300-.9-7.200 1.600-1.200 3.500 2.300 5.700 4.700 8 2.300 2.200 2 4.900.4 7.200-1.900 2.800-2.200 6.300.7 9.200 3.700 3.700 10.800 4.300 16.900 2.700 2.800-.7 5.300-.4 8 .8-3.300-4.900-8.500-10.600-15-13.200-2.600-1-4.300-1.700-4.800-3.800-.7-2.900-3.600-5.300-5.900-7.500-1.300-1.200-.8-2.600.6-2.500l13 1.700z"
        fill="currentColor"
      />

      <path
        d="M21.500 13.400c-3.200-1-6.200-.7-9 .9M30.500 42l-1.500 7.500 1 8M35.500 42.500l1.500 7-1.500 8.500M20 52.500h9M38 51.500h8M16 55.500h11"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.250"
      />
    </svg>
  );
}
