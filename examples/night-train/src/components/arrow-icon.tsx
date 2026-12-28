import type { JSX } from 'react';

interface ArrowIconProps {
  readonly className?: string;
}

export function ArrowIcon({ className = 'h-3 w-5' }: ArrowIconProps): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.75"
      viewBox="0 0 20 12"
    >
      <path d="M1 6h17M13.5 1.5 18 6l-4.500 4.500" />
    </svg>
  );
}
