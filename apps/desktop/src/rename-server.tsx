import type { JSX } from 'react';

import { useActionState, useState } from 'react';

import type { Server } from './shell.gen.ts';

import { PushButton } from './push-button.tsx';
import { ServerForm } from './server-form.tsx';

/** The app cuts a longer name. */
const LONGEST_NAME = 40;

interface RenameServerProps {
  readonly onCancel: () => void;
  /** Answers with `false` when the app cannot save the name. */
  readonly onRename: (name: string) => Promise<boolean>;
  readonly server: Server;
}

export function RenameServer({ onCancel, onRename, server }: RenameServerProps): JSX.Element {
  const [name, setName] = useState(server.name);

  const [fault, rename, isRenaming] = useActionState(async (): Promise<string | null> => {
    const isRenamed = await onRename(name);

    return isRenamed
      ? null
      : 'Soba could not save the name. Check the free space on this Mac, then try again.';
  }, null);

  return (
    <ServerForm
      example={server.defaultName}
      fault={isRenaming ? null : fault}
      hint={`Only you see this name. Leave it empty to use “${server.defaultName}”.`}
      label="Name"
      maxLength={LONGEST_NAME}
      text={name}
      title={`Rename ${server.name}`}
      onCancel={onCancel}
      onChange={setName}
      onSubmit={rename}
    >
      <PushButton isDefault isDisabled={isRenaming}>
        Rename
      </PushButton>

      <PushButton onPress={onCancel}>Cancel</PushButton>
    </ServerForm>
  );
}
