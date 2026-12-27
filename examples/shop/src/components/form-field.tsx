import type { JSX } from 'react';

import { useId } from 'react';

import { translate } from '#src/messages.ts';

interface FormFieldProps {
  readonly autoComplete: string;
  readonly isMissing: boolean;
  readonly label: string;
  readonly name: string;
}

export function FormField({ autoComplete, isMissing, label, name }: FormFieldProps): JSX.Element {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>

      <input
        aria-describedby={isMissing ? errorId : undefined}
        aria-invalid={isMissing}
        autoComplete={autoComplete}
        className="h-11 rounded-lg border border-line bg-surface px-3 outline-action focus-visible:outline-2 aria-invalid:border-problem"
        id={id}
        name={name}
      />

      {isMissing && (
        <p className="text-sm text-problem" id={errorId}>
          {translate('checkoutFieldMissing')}
        </p>
      )}
    </div>
  );
}
