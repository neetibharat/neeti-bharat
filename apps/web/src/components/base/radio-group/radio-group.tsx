'use client';

import {
  Label,
  Radio as AriaRadio,
  RadioGroup as AriaRadioGroup,
  type RadioGroupProps as AriaRadioGroupProps,
} from 'react-aria-components';
import { cx } from '@/lib/utils/cx';

export interface RadioOption {
  id: string;
  label: string;
}

export interface RadioGroupProps extends Omit<
  AriaRadioGroupProps,
  'className' | 'children' | 'value' | 'onChange'
> {
  label: string;
  options: RadioOption[];
  /** Null while nothing is chosen. */
  value: string | null;
  onChange: (id: string) => void;
  className?: string;
}

/** One choice: a row that lights up when it is picked. */
function Choice({ option }: { option: RadioOption }) {
  return (
    <AriaRadio
      value={option.id}
      className={cx(
        'group flex cursor-pointer items-start gap-3 rounded-control border border-line bg-surface p-3 text-body text-fg',
        'data-[selected]:border-brand data-[selected]:bg-brand-soft data-[focus-visible]:focus-ring',
        'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60',
      )}
    >
      <span
        aria-hidden
        className={cx(
          'mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-line-strong ring-inset',
          'group-data-[selected]:bg-brand group-data-[selected]:ring-brand',
        )}
      >
        <span className="hidden size-1.5 rounded-full bg-on-brand group-data-[selected]:block" />
      </span>
      {option.label}
    </AriaRadio>
  );
}

/** A question with one answer, each choice a row. */
export function RadioGroup({
  label,
  options,
  value,
  onChange,
  className,
  ...props
}: RadioGroupProps) {
  return (
    <AriaRadioGroup
      {...props}
      value={value}
      onChange={onChange}
      className={cx('flex flex-col gap-2', className)}
    >
      <Label className="text-body font-semibold text-fg">{label}</Label>
      {options.map((option) => (
        <Choice key={option.id} option={option} />
      ))}
    </AriaRadioGroup>
  );
}
