import type { JSX } from 'react';

import { Field, FieldContent, FieldDescription, FieldLabel } from '@soba/ui/components/ui/field';
import { Switch } from '@soba/ui/components/ui/switch';
import { useId } from 'react';

interface SettingSwitchProps {
  readonly description?: string;
  readonly isOn: boolean;
  readonly label: string;
  readonly onChange: (isOn: boolean) => void;
}

export function SettingSwitch(props: SettingSwitchProps): JSX.Element {
  const { description, isOn, label, onChange } = props;
  const id = useId();
  const descriptionId = `${id}-description`;

  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>

        {description !== undefined && (
          <FieldDescription id={descriptionId}>{description}</FieldDescription>
        )}
      </FieldContent>

      <Switch
        aria-describedby={description === undefined ? undefined : descriptionId}
        checked={isOn}
        id={id}
        onCheckedChange={onChange}
      />
    </Field>
  );
}
