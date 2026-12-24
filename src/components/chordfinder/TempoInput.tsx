import { useState } from 'react';

interface Props {
  value: number;
  onChange: (bpm: number) => void;
  min: number;
  max: number;
  label: string;
}

/**
 * A box for beats per minute. A number on the way to another one ("1" before
 * "120") is left alone; it's used once it's in range, and tidied up on leaving.
 */
export function TempoInput({ value, onChange, min, max, label }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const finish = () => {
    const n = Math.round(Number(draft));
    if (draft !== null && n > 0) onChange(Math.max(min, Math.min(max, n)));
    setDraft(null);
  };
  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (Number.isInteger(n) && n >= min && n <= max) onChange(n);
      }}
      onBlur={finish}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      aria-label={label}
    />
  );
}
