import type { JSX } from 'react';

import { useActionState, useState } from 'react';

import type { AddressCheck, Server } from './shell.gen.ts';

import { describeAddressCheck } from './describe-address-check.ts';
import { Notice } from './notice.tsx';
import { PushButton } from './push-button.tsx';
import { ServerForm } from './server-form.tsx';
import { checkAddress } from './shell.ts';

interface AddServerProps {
  /** The host of the last sign-in, when it turned out to be a website of something else. */
  readonly notSoba: string | null;
  /** Answers with `false` when the app cannot save the server. */
  readonly onAdd: (address: string) => Promise<boolean>;
  readonly onCancel: () => void;
  readonly onOpen: (server: Server) => void;
  readonly servers: readonly Server[];
}

type NewServer = Extract<AddressCheck, { readonly kind: 'new' }>;

export function AddServer({
  notSoba,
  onAdd,
  onCancel,
  onOpen,
  servers,
}: AddServerProps): JSX.Element {
  const [text, setText] = useState(notSoba ?? '');
  const [found, setFound] = useState<NewServer | null>(null);

  const [fault, check, isChecking] = useActionState(
    async (): Promise<string | null> => {
      const answer = await checkAddress(text);

      if (answer.kind === 'new') {
        setFound(answer);
      }

      if (answer.kind === 'known') {
        const known = servers.find(({ address }) => address === answer.address);

        if (known !== undefined) {
          onOpen(known);
        }
      }

      return describeAddressCheck(answer);
    },
    notSoba === null ? null : 'This is not a Soba server.',
  );

  const [addFault, add, isAdding] = useActionState(async (): Promise<string | null> => {
    const isAdded = found === null || (await onAdd(found.address));

    return isAdded
      ? null
      : 'Soba could not save the server. Check the free space on this Mac, then try again.';
  }, null);

  if (found !== null) {
    return (
      <form action={add}>
        <Notice
          fault={isAdding ? null : addFault}
          text={`You sign in with ${found.teamHost}.
Add this server only when you know this team. It can see your email address.`}
          title={new URL(found.address).host}
        >
          <PushButton isDefault isDisabled={isAdding}>
            Add
          </PushButton>

          <PushButton onPress={onCancel}>Cancel</PushButton>
        </Notice>
      </form>
    );
  }

  return (
    <ServerForm
      onSubmit={check}
      example="design.example.com"
      fault={isChecking ? null : fault}
      hint={isChecking ? 'Looking for the server…' : 'Ask your team for this address.'}
      label="Address"
      text={text}
      title="Add Server"
      onCancel={onCancel}
      onChange={setText}
    >
      <PushButton isDefault isDisabled={isChecking}>
        Continue
      </PushButton>

      <PushButton onPress={onCancel}>Cancel</PushButton>
    </ServerForm>
  );
}
