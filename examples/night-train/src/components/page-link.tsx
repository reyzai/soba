import type { JSX, ReactNode } from 'react';

interface PageLinkProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly page:
    | 'breakfast'
    | 'cabin'
    | 'checkout'
    | 'route'
    | 'search'
    | 'ticket'
    | 'trips'
    | 'wake-up'
    | 'where';
}

// A story shows one page alone. `routes` in `soba.config.json` tells the board which page each link names.
export function PageLink({ children, className = '', page }: PageLinkProps): JSX.Element {
  return (
    <a
      className={`outline-offset-4 outline-action focus-visible:outline-2 ${className}`}
      href={`#${page}`}
    >
      {children}
    </a>
  );
}
