'use client';

import { MIN_PASSWORD_LENGTH } from '@asko/shared';
import { useState } from 'react';
import { Field } from './ui/field';

export function PasswordField({
  isNew = false,
  value,
  wrong,
  onChange,
}: {
  /** For choosing a password, not for typing one that exists. */
  isNew?: boolean;
  value: string;
  wrong: boolean;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Field
        label={isNew ? 'New password' : 'Password'}
        {...(isNew && { hint: `At least ${MIN_PASSWORD_LENGTH} characters.` })}
        error={
          wrong
            ? isNew
              ? `Use at least ${MIN_PASSWORD_LENGTH} characters.`
              : 'Enter your password.'
            : undefined
        }
      >
        <input
          className="input"
          type={visible ? 'text' : 'password'}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          value={value}
          maxLength={200}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-blue-700"
          checked={visible}
          onChange={(event) => setVisible(event.target.checked)}
        />
        Show password
      </label>
    </>
  );
}
