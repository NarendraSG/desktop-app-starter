interface RangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Text shown next to the label, e.g. "+10" or "1.2x". */
  display?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function RangeField({ label, value, min, max, step, display, disabled, onChange }: RangeFieldProps) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[11px] text-text-secondary mb-1">
        <span>{label}</span>
        <span className="text-text-muted tabular-nums">{display ?? value}</span>
      </span>
      <input
        type="range"
        className="w-full accent-accent disabled:opacity-50"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
