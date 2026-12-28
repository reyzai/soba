import type { JSX } from 'react';

import type { MessageKey } from '#src/messages.ts';

import { ActionButton } from '#src/components/action-button.tsx';
import { FormField } from '#src/components/form-field.tsx';
import { OrderWindow } from '#src/components/order-window.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { formatPrice } from '#src/format.ts';
import { translate } from '#src/messages.ts';

const TOTAL = 101;

const BLINDS = { empty: 74, filled: 40, paying: 14, refused: 100 };

const TITLES = {
  empty: 'checkoutTitle',
  filled: 'checkoutTitle',
  paying: 'checkoutPayingTitle',
  refused: 'checkoutRefusedTitle',
} satisfies Record<string, MessageKey>;

const DESCRIPTIONS = {
  empty: 'checkoutDescription',
  filled: 'checkoutDescription',
  paying: 'checkoutPayingDescription',
  refused: 'checkoutRefusedDescription',
} satisfies Record<string, MessageKey>;

const NOTHING = { card: '', code: '', email: '', expiry: '', name: '' };

const DETAILS = {
  card: '4000 0027 6000 3184',
  code: '731',
  email: 'mila@example.com',
  expiry: '09 / 29',
  name: 'Mila Brandt',
};

interface CheckoutPageProps {
  readonly step: keyof typeof BLINDS;
}

export function CheckoutPage({ step }: CheckoutPageProps): JSX.Element {
  const details = step === 'empty' ? NOTHING : DETAILS;
  const isPaying = step === 'paying';
  const isRefused = step === 'refused';

  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <div className="flex grow flex-col max-xl:contents">
        <PageHeader />

        <main className="flex w-full max-w-3xl grow flex-col gap-7 px-5 pt-8 pb-10 max-xl:order-last md:px-10 xl:justify-center xl:px-14 xl:pb-24">
          <div aria-live="polite" className="flex flex-col gap-2">
            <h1
              className={`text-4xl font-semibold tracking-tight text-balance md:text-6xl ${isRefused ? 'text-signal' : ''}`}
            >
              {translate(TITLES[step])}
            </h1>

            <p className="text-lg text-pretty text-quiet md:text-xl">
              {translate(DESCRIPTIONS[step])}
            </p>
          </div>

          <form
            className="flex flex-col gap-7"
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <fieldset className="grid grid-cols-2 gap-5" disabled={isPaying}>
              <FormField
                autoComplete="name"
                className="max-md:col-span-2"
                label={translate('checkoutName')}
                name="name"
                value={details.name}
              />

              <FormField
                autoComplete="email"
                className="max-md:col-span-2"
                label={translate('checkoutEmail')}
                name="email"
                value={details.email}
              />

              <FormField
                autoComplete="cc-number"
                className="col-span-2"
                error={isRefused ? translate('checkoutRefusedField') : undefined}
                inputMode="numeric"
                label={translate('checkoutCard')}
                name="card"
                value={details.card}
              />

              <FormField
                autoComplete="cc-exp"
                inputMode="numeric"
                label={translate('checkoutExpiry')}
                name="expiry"
                value={details.expiry}
              />

              <FormField
                autoComplete="cc-csc"
                inputMode="numeric"
                label={translate('checkoutCode')}
                name="code"
                value={details.code}
              />
            </fieldset>

            <ActionButton isDisabled={isPaying} submitsForm>
              {isPaying
                ? translate('checkoutPaying')
                : translate('checkoutPay', { total: formatPrice(TOTAL) })}
            </ActionButton>
          </form>
        </main>
      </div>

      <OrderWindow closedPercent={BLINDS[step]} />
    </div>
  );
}
