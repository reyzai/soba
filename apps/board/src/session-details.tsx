import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Field, FieldContent, FieldDescription } from '@soba/ui/components/ui/field';
import { useId } from 'react';

import { capsuleVariants } from './capsule-variants.ts';
import { DetailRow } from './detail-row.tsx';
import { ExactTime } from './exact-time.tsx';
import { isDesktopApp } from './is-desktop-app.ts';
import { SettingGroup } from './setting-group.tsx';
import { startSignOut } from './sign-out.ts';

interface SessionDetailsProps {
  readonly expiresAt: string;
}

export function SessionDetails({ expiresAt }: SessionDetailsProps): JSX.Element {
  const noteId = useId();

  return (
    <SettingGroup title="Session">
      <DetailRow label="Signed in until">
        <ExactTime time={expiresAt} />
      </DetailRow>

      <Field orientation="horizontal">
        <FieldContent>
          <FieldDescription id={noteId}>
            {isDesktopApp()
              ? 'Signing out ends the session of the app. Your browser stays signed in.'
              : 'Signing out also ends your session in the other tools behind the same sign-in.'}
          </FieldDescription>
        </FieldContent>

        <Button
          aria-describedby={noteId}
          className={capsuleVariants()}
          size="sm"
          variant="outline"
          onClick={startSignOut}
        >
          Sign out
        </Button>
      </Field>
    </SettingGroup>
  );
}
