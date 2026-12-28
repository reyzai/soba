import type { JSX, ReactNode } from 'react';

interface ActionButtonProps {
  readonly children: ReactNode;
  readonly isDisabled?: boolean;
  readonly isQuiet?: boolean;
  readonly submitsForm?: boolean;
}

export function ActionButton({
  children,
  isDisabled = false,
  isQuiet = false,
  submitsForm = false,
}: ActionButtonProps): JSX.Element {
  return (
    <button
      className={`h-13 shrink-0 rounded-xl px-6 text-lg font-semibold outline-offset-3 outline-action focus-visible:outline-2 ${
        isQuiet
          ? 'border border-current/40 hover:bg-current/8'
          : 'bg-action text-on-action hover:opacity-90 disabled:bg-line disabled:text-ink'
      }`}
      disabled={isDisabled}
      type={submitsForm ? 'submit' : 'button'}
    >
      {children}
    </button>
  );
}
