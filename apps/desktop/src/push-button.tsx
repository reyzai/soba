import type { JSX } from 'react';

interface PushButtonProps {
  readonly children: string;
  readonly isDefault?: boolean;
  readonly onPress: () => void;
}

export function PushButton({ children, isDefault = false, onPress }: PushButtonProps): JSX.Element {
  return (
    <button
      className="h-8 rounded-full bg-raised px-4 text-body font-semibold shadow-raised outline-offset-2 outline-accent-ring hover:bg-raised-hover focus-visible:outline-2 active:bg-raised-pressed data-default:bg-accent-fill data-default:text-white data-default:hover:brightness-90 data-default:active:brightness-80"
      data-default={isDefault ? '' : undefined}
      onClick={onPress}
      type="button"
    >
      {children}
    </button>
  );
}
