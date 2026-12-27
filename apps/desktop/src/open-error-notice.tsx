import type { JSX } from 'react';

import type { RecoveryAction, ServerError } from './describe-open-error.ts';
import type { Server } from './shell.gen.ts';

import { describeOpenError } from './describe-open-error.ts';
import { Notice } from './notice.tsx';
import { PushButton } from './push-button.tsx';
import { useIsOnline } from './use-is-online.ts';

const ACTION_LABELS = {
  openFirstBoard: 'Open First Board',
  remove: 'Remove…',
  signIn: 'Sign In',
  tryAgain: 'Try Again',
} as const satisfies Record<RecoveryAction, string>;

interface OpenErrorNoticeProps {
  readonly error: ServerError;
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

  // A removal is never the default button.
  const isRemoval = action === 'remove';

  const actionButton = (
    <PushButton
      isDefault={!isRemoval}
      isDestructive={isRemoval}
      onPress={() => {
        onAction(action);
      }}
    >
      {ACTION_LABELS[action]}
    </PushButton>
  );

  return (
    <Notice command={command} text={text} title={title}>
      {!isRemoval && actionButton}

      <PushButton isDefault={isRemoval} onPress={onLeave}>
        Show All Servers
      </PushButton>

      {isRemoval && actionButton}
    </Notice>
  );
}
