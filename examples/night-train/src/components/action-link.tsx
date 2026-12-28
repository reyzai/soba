import type { ComponentProps, JSX, ReactNode } from 'react';

import type { PageLink } from './page-link.tsx';

interface ActionLinkProps {
  readonly children: ReactNode;
  readonly page: ComponentProps<typeof PageLink>['page'];
}

export function ActionLink({ children, page }: ActionLinkProps): JSX.Element {
  return (
    <a
      className="flex h-13 shrink-0 items-center justify-center rounded-xl bg-action px-6 text-lg font-semibold text-on-action outline-offset-3 outline-action hover:opacity-90 focus-visible:outline-2"
      href={`#${page}`}
    >
      {children}
    </a>
  );
}
