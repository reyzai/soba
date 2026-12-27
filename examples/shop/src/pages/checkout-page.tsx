import type { JSX } from 'react';

import { useState } from 'react';

import { addUp, CART } from '#src/catalog.ts';
import { ActionButton } from '#src/components/action-button.tsx';
import { FormField } from '#src/components/form-field.tsx';
import { PageLayout } from '#src/components/page-layout.tsx';
import { formatPrice } from '#src/format.ts';
import { m } from '#src/paraglide/messages.js';

const FIELDS = [
  { autoComplete: 'name', label: m.checkoutName, name: 'name' },
  { autoComplete: 'street-address', label: m.checkoutStreet, name: 'street' },
  { autoComplete: 'address-level2', label: m.checkoutCity, name: 'city' },
  { autoComplete: 'cc-number', label: m.checkoutCard, name: 'card' },
] as const;

interface CheckoutPageProps {
  readonly isCardRefused?: boolean;
}

export function CheckoutPage({ isCardRefused = false }: CheckoutPageProps): JSX.Element {
  const [missingNames, setMissingNames] = useState<readonly string[]>([]);

  function findMissingFields(form: FormData): void {
    setMissingNames(FIELDS.map(({ name }) => name).filter((name) => form.get(name) === ''));
  }

  return (
    <PageLayout cartCount={3} title={m.checkoutTitle()}>
      <p className="-mt-6 text-quiet">{m.checkoutDescription()}</p>

      {isCardRefused && (
        <div className="rounded-xl border border-problem p-4" role="alert">
          <p className="font-medium text-problem">{m.checkoutRefusedTitle()}</p>
          <p>{m.checkoutRefusedDescription()}</p>
        </div>
      )}

      <form
        className="flex max-w-md flex-col gap-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          findMissingFields(new FormData(event.currentTarget));
        }}
      >
        {FIELDS.map(({ autoComplete, label, name }) => (
          <FormField
            autoComplete={autoComplete}
            isMissing={missingNames.includes(name)}
            key={name}
            label={label()}
            name={name}
          />
        ))}

        <ActionButton submitsForm>
          {m.checkoutPay({ total: formatPrice(addUp(CART)) })}
        </ActionButton>
      </form>
    </PageLayout>
  );
}
