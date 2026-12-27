import type { JSX } from 'react';

import { useActionState } from 'react';

import type { Server } from './shell.gen.ts';

import { Notice } from './notice.tsx';
import { PushButton } from './push-button.tsx';

interface RemoveServerProps {
  readonly onCancel: () => void;
  /** Answers with `false` when the server is still in the list. */
  readonly onRemove: () => Promise<boolean>;
  readonly server: Server;
}

export function RemoveServer({ onCancel, onRemove, server }: RemoveServerProps): JSX.Element {
  const [fault, remove, isRemoving] = useActionState(async (): Promise<string | null> => {
    const isRemoved = await onRemove();

    return isRemoved
      ? null
      : 'Soba could not remove the server. Check the free space on this Mac, then try again.';
  }, null);

  return (
    <form action={remove}>
      <Notice
        fault={isRemoving ? null : fault}
        text="You sign in again when you add it later. The boards and comments stay on the server."
        title={`Remove ${server.name} from this Mac?`}
      >
        <PushButton isDestructive isDisabled={isRemoving}>
          Remove
        </PushButton>

        <PushButton onPress={onCancel}>Cancel</PushButton>
      </Notice>
    </form>
  );
}
