import type { JSX } from 'react';

interface PushButtonProps {
  readonly children: string;
  readonly isDefault?: boolean;
  readonly isDestructive?: boolean;
  readonly isDisabled?: boolean;
  /** Without it, the button sends its form. */
  readonly onPress?: () => void;
}

export function PushButton({
  children,
  isDefault = false,
  isDestructive = false,
  isDisabled = false,
  onPress,
}: PushButtonProps): JSX.Element {
  return (
    <button
      className="h-8 rounded-full bg-raised px-4 text-body font-semibold shadow-raised outline-offset-2 outline-accent-ring hover:bg-raised-hover focus-visible:outline-2 active:bg-raised-pressed disabled:opacity-50 data-default:bg-accent-fill data-default:text-white data-default:hover:brightness-90 data-default:active:brightness-80 data-destructive:text-destructive"
      data-default={isDefault ? '' : undefined}
      data-destructive={isDestructive ? '' : undefined}
      disabled={isDisabled}
      onClick={onPress}
      type={onPress === undefined ? 'submit' : 'button'}
    >
      {children}
    </button>
  );
}
