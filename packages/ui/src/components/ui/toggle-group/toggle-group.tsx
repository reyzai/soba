import type { VariantProps } from 'class-variance-authority';
import type { CSSProperties, ReactElement } from 'react';

import { Toggle as TogglePrimitive } from '@base-ui/react/toggle';
import { ToggleGroup as ToggleGroupPrimitive } from '@base-ui/react/toggle-group';
import { createContext, useContext, useMemo } from 'react';

import { toggleVariants } from '#components/ui/toggle';
import { cn } from '#lib/utils';

type ToggleVariantProps = VariantProps<typeof toggleVariants>;

interface ToggleGroupContextValue extends ToggleVariantProps {
  readonly orientation: 'horizontal' | 'vertical';
  readonly spacing: number;
}

interface ToggleGroupProps extends ToggleGroupPrimitive.Props, ToggleVariantProps {
  orientation?: 'horizontal' | 'vertical';
  spacing?: number;
}

type GapStyle = CSSProperties & { '--gap': string };

const ToggleGroupContext = createContext<ToggleGroupContextValue>({
  orientation: 'horizontal',
  size: 'default',
  spacing: 2,
  variant: 'default',
});

export function ToggleGroup({
  children,
  className,
  orientation = 'horizontal',
  size,
  spacing = 2,
  variant,
  ...props
}: ToggleGroupProps): ReactElement {
  const gapStyle: GapStyle = { '--gap': `calc(var(--spacing) * ${spacing})` };

  const context = useMemo(
    () => ({ orientation, size, spacing, variant }),
    [orientation, size, spacing, variant],
  );

  return (
    <ToggleGroupPrimitive
      data-slot="toggle-group"
      {...props}
      className={cn(
        'group/toggle-group flex w-fit flex-row items-center gap-(--gap) rounded-lg data-[size=sm]:rounded-md data-vertical:flex-col data-vertical:items-stretch',
        // The segmented track: its choices sit edge to edge on the muted fill.
        'data-[variant=segmented]:gap-0 data-[variant=segmented]:bg-muted data-[variant=segmented]:p-0.5 data-[variant=segmented]:data-[size=sm]:rounded-lg',
        className,
      )}
      data-size={size}
      data-spacing={spacing}
      data-variant={variant}
      orientation={orientation}
      style={gapStyle}
    >
      <ToggleGroupContext value={context}>{children}</ToggleGroupContext>
    </ToggleGroupPrimitive>
  );
}

export function ToggleGroupItem({
  children,
  className,
  size = 'default',
  variant = 'default',
  ...props
}: TogglePrimitive.Props & ToggleVariantProps): ReactElement {
  const context = useContext(ToggleGroupContext);
  const itemSize = context.size ?? size;
  const itemVariant = context.variant ?? variant;

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      {...props}
      className={cn(
        'shrink-0 group-data-[spacing=0]/toggle-group:rounded-none group-data-[spacing=0]/toggle-group:px-2 focus:z-10 focus-visible:z-10',
        'group-data-[spacing=0]/toggle-group:has-data-[icon=inline-end]:pr-1.5 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-start]:pl-1.5',
        'group-data-horizontal/toggle-group:data-[spacing=0]:first:rounded-l-lg group-data-vertical/toggle-group:data-[spacing=0]:first:rounded-t-lg',
        'group-data-horizontal/toggle-group:data-[spacing=0]:last:rounded-r-lg group-data-vertical/toggle-group:data-[spacing=0]:last:rounded-b-lg',
        'group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0',
        'group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-l group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-t',
        toggleVariants({ size: itemSize, variant: itemVariant }),
        className,
      )}
      data-size={itemSize}
      data-spacing={context.spacing}
      data-variant={itemVariant}
    >
      {children}
    </TogglePrimitive>
  );
}
