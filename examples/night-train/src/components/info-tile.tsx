import type { ComponentProps, JSX } from 'react';

import { PageLink } from './page-link.tsx';

interface InfoTileProps {
  readonly isLit?: boolean;
  readonly label: string;
  readonly page: ComponentProps<typeof PageLink>['page'];
  readonly time: string;
}

export function InfoTile({ isLit = false, label, page, time }: InfoTileProps): JSX.Element {
  return (
    <PageLink
      className={`flex flex-col justify-between rounded-2xl p-4 ${
        isLit ? 'bg-lamp text-on-lamp' : 'bg-wall'
      }`}
      page={page}
    >
      <span className="font-medium">{label}</span>
      <span className="text-4xl font-semibold tabular-nums">{time}</span>
    </PageLink>
  );
}
