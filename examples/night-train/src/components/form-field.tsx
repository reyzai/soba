import type { JSX } from 'react';

import { useId } from 'react';

interface FormFieldProps {
  readonly autoComplete: string;
  readonly className?: string;
  readonly error?: string | undefined;
  readonly inputMode?: 'numeric' | 'text';
  readonly label: string;
  readonly name: string;
  readonly value: string;
}

export function FormField({
  autoComplete,
  className = '',
  error,
  inputMode = 'text',
  label,
  name,
  value,
}: FormFieldProps): JSX.Element {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label className="font-medium xl:text-lg" htmlFor={id}>
        {label}
      </label>

      <input
        aria-describedby={error === undefined ? undefined : errorId}
        aria-invalid={error !== undefined}
        autoComplete={autoComplete}
        className="h-13 w-full rounded-xl border-2 border-quiet bg-panel px-4 text-lg tabular-nums outline-offset-2 outline-action focus-visible:outline-2 disabled:text-quiet aria-invalid:border-signal xl:h-16"
        defaultValue={value}
        id={id}
        inputMode={inputMode}
        name={name}
      />

      {error !== undefined && (
        <p className="text-signal" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}
