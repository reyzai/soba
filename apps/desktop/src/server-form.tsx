import type { JSX, ReactNode } from 'react';

import { useId } from 'react';

interface ServerFormProps {
  /** The buttons, with the default one first. */
  readonly children: ReactNode;
  readonly example: string;
  /** What is wrong with the text. It takes the place of the hint. */
  readonly fault?: string | null;
  readonly hint: string;
  readonly label: string;
  readonly maxLength?: number;
  readonly onCancel: () => void;
  readonly onChange: (text: string) => void;
  readonly onSubmit: () => void;
  readonly text: string;
  readonly title: string;
}

// Focuses the only field of a form that the person just opened, and selects its text.
function focusField(field: HTMLInputElement | null): void {
  field?.focus();
  field?.select();
}

/** A form with one field. In the field, Return sends the form and Escape cancels it. */
export function ServerForm({
  children,
  example,
  fault = null,
  hint,
  label,
  maxLength,
  onCancel,
  onChange,
  onSubmit,
  text,
  title,
}: ServerFormProps): JSX.Element {
  const hintId = useId();

  return (
    <form action={onSubmit} className="flex w-full max-w-80 flex-col motion-safe:animate-appear">
      <h1 className="text-center text-xl font-semibold text-balance">{title}</h1>

      <label className="mt-4 flex flex-col gap-1.5 text-body font-medium">
        {label}

        <input
          ref={focusField}
          aria-describedby={hintId}
          aria-invalid={fault !== null}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="h-8 w-full rounded-lg bg-raised px-2.5 text-body font-normal text-text shadow-raised -outline-offset-1 outline-accent-ring placeholder:text-text-quiet/70 focus:outline-2 aria-invalid:outline-2 aria-invalid:outline-destructive"
          maxLength={maxLength}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              onCancel();
            }
          }}
          name="text"
          placeholder={example}
          spellCheck={false}
          type="text"
          value={text}
        />
      </label>

      <p
        aria-live="polite"
        className="mt-2 text-xs text-pretty wrap-anywhere text-text-quiet data-fault:text-destructive"
        data-fault={fault === null ? undefined : ''}
        id={hintId}
      >
        {fault ?? hint}
      </p>

      <div className="mt-6 flex flex-row-reverse justify-center gap-2">{children}</div>
    </form>
  );
}
