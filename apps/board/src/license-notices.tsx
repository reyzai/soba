import type { JSX } from 'react';

import { NOTICES_FILE } from '@soba/notices/notices-file';
import { buttonVariants } from '@soba/ui/components/ui/button';
import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';
import { SettingGroup } from './setting-group.tsx';

// The canvas itself shows no mark of React Flow, so this names it.
export function LicenseNotices(): JSX.Element {
  return (
    <SettingGroup title="Licenses">
      <Field orientation="horizontal">
        <FieldContent>
          <FieldTitle>Third-party software</FieldTitle>

          <FieldDescription>
            <a href="https://reactflow.dev" rel="noreferrer" target="_blank">
              React Flow
            </a>

            {' draws the canvas of the board.'}
          </FieldDescription>
        </FieldContent>

        <a
          aria-label="Show all licenses"
          className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), capsuleVariants())}
          href={`/${NOTICES_FILE}`}
          rel="noreferrer"
          target="_blank"
        >
          Show all
        </a>
      </Field>
    </SettingGroup>
  );
}
