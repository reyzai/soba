import type { JSX } from 'react';

import { useState } from 'react';

import type { Server } from './shell.gen.ts';

import { PushButton } from './push-button.tsx';
import { ServerForm } from './server-form.tsx';

/** The app cuts a longer name. */
const LONGEST_NAME = 40;

interface RenameServerProps {
  readonly onCancel: () => void;
  readonly onRename: (name: string) => void;
  readonly server: Server;
}

export function RenameServer({ onCancel, onRename, server }: RenameServerProps): JSX.Element {
  const [name, setName] = useState(server.name);

  return (
    <ServerForm
      example={server.defaultName}
      hint={`Only you see this name. Leave it empty to use “${server.defaultName}”.`}
      label="Name"
      maxLength={LONGEST_NAME}
      text={name}
      title={`Rename ${server.name}`}
      onCancel={onCancel}
      onChange={setName}
      onSubmit={() => {
        onRename(name);
      }}
    >
      <PushButton isDefault>Rename</PushButton>
      <PushButton onPress={onCancel}>Cancel</PushButton>
    </ServerForm>
  );
}
