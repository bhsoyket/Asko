import { Field } from './ui/field';

export function EmailField({
  value,
  wrong,
  onChange,
}: {
  value: string;
  wrong: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Field
      label="Email"
      error={
        wrong ? 'Enter an email address, such as you@example.com.' : undefined
      }
    >
      <input
        className="input"
        type="email"
        autoComplete="email"
        value={value}
        maxLength={254}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}
