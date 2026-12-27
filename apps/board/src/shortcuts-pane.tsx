import type { JSX } from 'react';

import { Kbd, KbdGroup } from '@soba/ui/components/ui/kbd';

import { useBoard } from './board-context.ts';
import { SettingGroup } from './setting-group.tsx';
import { listShortcuts } from './shortcuts.ts';

export function ShortcutsPane(): JSX.Element {
  const { hasComments, hasTexts } = useBoard();

  return (
    <>
      {listShortcuts({ hasComments, hasTexts }).map(({ shortcuts, title }) => (
        <SettingGroup key={title} title={title}>
          {shortcuts.map(({ keys, label }) => (
            <dl className="flex items-center justify-between gap-4" key={label}>
              <dt>{label}</dt>

              <dd>
                <KbdGroup>
                  {keys.map((key) => (
                    <Kbd key={key}>{key}</Kbd>
                  ))}
                </KbdGroup>
              </dd>
            </dl>
          ))}
        </SettingGroup>
      ))}
    </>
  );
}
