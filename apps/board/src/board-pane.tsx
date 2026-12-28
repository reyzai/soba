import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';

import { useBoard } from './board-context.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { LicenseNotices } from './license-notices.tsx';
import { RoomSettings } from './room-settings.tsx';
import { SettingGroup } from './setting-group.tsx';
import { resetSidebarWidth } from './sidebar-width.ts';

export function BoardPane(): JSX.Element {
  const { name: board, resetView } = useBoard();

  return (
    <>
      {/* A board with no server has no other people and no comments. */}
      {board !== undefined && <RoomSettings />}

      <SettingGroup title="Layout">
        <Field orientation="horizontal">
          <FieldContent>
            <FieldTitle>Sidebar and view</FieldTitle>

            <FieldDescription>
              The width of the sidebar, and the size, the theme and the language of the pages.
            </FieldDescription>
          </FieldContent>

          <Button
            className={capsuleVariants()}
            size="sm"
            variant="outline"
            onClick={() => {
              resetSidebarWidth();
              resetView();
            }}
          >
            Reset
          </Button>
        </Field>
      </SettingGroup>

      <LicenseNotices />
    </>
  );
}
