import type { JSX } from 'react';

import type { RecoveryAction } from './describe-open-error.ts';
import type { OpenError, Server } from './shell.gen.ts';

import { describeOpenError } from './describe-open-error.ts';
import { Notice } from './notice.tsx';
import { PushButton } from './push-button.tsx';
import { useIsOnline } from './use-is-online.ts';

const ACTION_LABELS = {
  openFirstBoard: 'Open First Board',
  signIn: 'Sign In',
  tryAgain: 'Try Again',
} as const satisfies Record<RecoveryAction, string>;

interface OpenErrorNoticeProps {
  readonly error: OpenError;
  readonly onAction: (action: RecoveryAction) => void;
  readonly onLeave: () => void;
  readonly server: Server;
}

export function OpenErrorNotice({
  error,
  onAction,
  onLeave,
  server,
}: OpenErrorNoticeProps): JSX.Element {
  const isOnline = useIsOnline();
  const { action, command, text, title } = describeOpenError(error, server, isOnline);

  return (
    <Notice command={command} text={text} title={title}>
      <PushButton
        isDefault
        onPress={() => {
          onAction(action);
        }}
      >
        {ACTION_LABELS[action]}
      </PushButton>

      <PushButton onPress={onLeave}>Show All Servers</PushButton>
    </Notice>
  );
}
