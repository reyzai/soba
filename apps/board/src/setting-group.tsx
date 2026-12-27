import type { JSX, ReactNode } from 'react';

import { useId } from 'react';

interface SettingGroupProps {
  readonly children: ReactNode;
  readonly title: string;
}

export function SettingGroup({ children, title }: SettingGroupProps): JSX.Element {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId}>
      <h3 className="px-3 pb-1.5 text-xs font-medium text-muted-foreground" id={titleId}>
        {title}
      </h3>

      <div className="divide-y divide-border rounded-xl bg-raised shadow-raised *:px-3 *:py-2.5">
        {children}
      </div>
    </section>
  );
}
