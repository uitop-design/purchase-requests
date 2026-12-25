import { centsToInput, parseMoney } from '@purchase-requests/shared';
import { type InputHTMLAttributes, useState } from 'react';
import { Input } from './ui';

interface MoneyInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur'> {
  value: number | null;
  onChange: (cents: number | null) => void;
}

/** Text input that accepts "1 250,50" or "1250.5" and reports cents, or null while invalid. */
export function MoneyInput({ value, onChange, ...props }: MoneyInputProps) {
  const [text, setText] = useState(value === null ? '' : centsToInput(value));
  return (
    <Input
      inputMode="decimal"
      placeholder="0.00"
      {...props}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        onChange(parseMoney(event.target.value));
      }}
      onBlur={() => {
        const cents = parseMoney(text);
        if (cents !== null) setText(centsToInput(cents));
      }}
    />
  );
}
