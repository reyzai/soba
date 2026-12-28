import type { JSX } from 'react';

import { useActionState, useState } from 'react';

import type { AddressCheck, Server } from './shell.gen.ts';
import type { AddressSource } from './use-start-view.ts';

import { describeAddressCheck } from './describe-address-check.ts';
import { Notice } from './notice.tsx';
import { PushButton } from './push-button.tsx';
import { ServerForm } from './server-form.tsx';
import { checkAddress } from './shell.ts';

interface AddServerProps {
  /** The address that stands in the field first. */
  readonly host: string;
  /** Answers with `false` when the app cannot save the server. */
  readonly onAdd: (address: string) => Promise<boolean>;
  readonly onCancel: () => void;
  readonly onOpen: (server: Server) => void;
  readonly servers: readonly Server[];
  readonly source: AddressSource;
}

type NewServer = Extract<AddressCheck, { readonly kind: 'new' }>;

export function AddServer({
  host,
  onAdd,
  onCancel,
  onOpen,
  servers,
  source,
}: AddServerProps): JSX.Element {
  const [text, setText] = useState(host);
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
    source === 'notSoba' ? 'This is not a Soba server.' : null,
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

  const hint =
    source === 'invitation'
      ? 'This address came with a link. Continue only when you know it.'
      : 'Ask your team for this address.';

  return (
    <ServerForm
      onSubmit={check}
      example="design.example.com"
      fault={isChecking ? null : fault}
      hint={isChecking ? 'Looking for the server…' : hint}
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
