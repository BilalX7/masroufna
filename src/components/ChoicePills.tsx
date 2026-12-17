export function ChoicePills<Value extends string>({ label, name, value, choices, onChange, invalid }: {
  label: string;
  name: string;
  value: Value | "";
  choices: { value: Value; label: string; accessibleLabel?: string }[];
  onChange: (value: Value) => void;
  invalid?: boolean;
}) {
  return <fieldset className="min-w-0" aria-invalid={invalid || undefined}>
    <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
    <div className="expense-choices flex gap-1">
      {choices.map(choice => <label key={choice.value} className="min-w-0 flex-1">
        <input type="radio" className="peer sr-only" name={name} value={choice.value} checked={value === choice.value}
          onChange={() => onChange(choice.value)} aria-label={choice.accessibleLabel} />
        <span className="expense-choice"><bdi>{choice.label}</bdi></span>
      </label>)}
    </div>
  </fieldset>;
}
