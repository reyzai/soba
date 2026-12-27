import type { VariantProps } from 'class-variance-authority';
import type { ReactElement, ReactNode } from 'react';

import { Button as ButtonPrimitive } from '@base-ui/react/button';

import { Spinner } from '#components/ui/spinner';
import { cn } from '#lib/utils';

import { buttonVariants } from './button-variants';

interface ButtonProps extends ButtonPrimitive.Props, VariantProps<typeof buttonVariants> {
  leftIcon?: ReactNode;
  loading?: boolean;
  rightIcon?: ReactNode;
}

export function Button({
  children,
  className,
  disabled,
  leftIcon,
  loading = false,
  rightIcon,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonProps): ReactElement {
  return (
    <ButtonPrimitive
      data-slot="button"
      {...props}
      aria-busy={loading ? true : props['aria-busy']}
      className={cn(buttonVariants({ className, size, variant }))}
      disabled={loading || disabled}
    >
      {loading && <Spinner data-icon="inline-start" />}

      {!loading && leftIcon !== undefined && leftIcon !== null && leftIcon !== false && (
        <span aria-hidden className="inline-flex shrink-0" data-icon="inline-start">
          {leftIcon}
        </span>
      )}

      {children}

      {!loading && rightIcon !== undefined && rightIcon !== null && rightIcon !== false && (
        <span aria-hidden className="inline-flex shrink-0" data-icon="inline-end">
          {rightIcon}
        </span>
      )}
    </ButtonPrimitive>
  );
}
