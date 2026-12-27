import type { JSX, ReactNode } from 'react';

interface ActionButtonProps {
  readonly children: ReactNode;
  readonly onClick?: () => void;
  readonly submitsForm?: boolean;
}

export function ActionButton({
  children,
  onClick,
  submitsForm = false,
}: ActionButtonProps): JSX.Element {
  return (
    <button
      className="h-11 rounded-full bg-action px-6 font-medium text-on-action outline-offset-2 outline-action hover:opacity-90 focus-visible:outline-2"
      onClick={onClick}
      type={submitsForm ? 'submit' : 'button'}
    >
      {children}
    </button>
  );
}
