
import {
  useId,
  useState,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  type ReactNode
} from 'react';

type SharedFieldProps = {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  wrapperClassName?: string;
  icon?: ReactNode;
};

type FieldProps =
  Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> &
  SharedFieldProps & {
    controlClassName?: string;
    showPasswordToggle?: boolean;
  };

type SelectFieldProps =
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'> &
  SharedFieldProps & {
    controlClassName?: string;
    children: ReactNode;
  };

type TextFieldProps =
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> &
  SharedFieldProps & {
    controlClassName?: string;
    showCounter?: boolean;
  };

function FieldMessage({
  id,
  hint,
  error
}: {
  id: string;
  hint?: string;
  error?: string;
}) {
  if (!hint && !error) return null;

  return (
    <span
      id={id}
      className={`field-message ${error ? 'field-error' : 'field-hint'}`}
      role={error ? 'alert' : undefined}
    >
      {error || hint}
    </span>
  );
}

function FieldLabel({
  htmlFor,
  label,
  required,
  optional
}: {
  htmlFor: string;
  label: string;
  required?: boolean;
  optional?: boolean;
}) {
  return (
    <span className="field-label">
      <label htmlFor={htmlFor}>{label}</label>

      {required && (
        <span className="field-required" aria-label="اجباری">
          *
        </span>
      )}

      {optional && (
        <span className="field-optional">اختیاری</span>
      )}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  optional,
  wrapperClassName = '',
  controlClassName = '',
  icon,
  showPasswordToggle = false,
  id,
  type = 'text',
  required,
  disabled,
  ...props
}: FieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const messageId = `${fieldId}-message`;

  const [passwordVisible, setPasswordVisible] = useState(false);

  const actualType =
    type === 'password' && showPasswordToggle
      ? passwordVisible
        ? 'text'
        : 'password'
      : type;

  const describedBy = [
    props['aria-describedby'],
    hint || error ? messageId : undefined
  ].filter(Boolean).join(' ') || undefined;

  return (
    <div
      className={`field field-enhanced ${error ? 'has-error' : ''} ${
        disabled ? 'is-disabled' : ''
      } ${wrapperClassName}`}
    >
      <FieldLabel
        htmlFor={fieldId}
        label={label}
        required={required}
        optional={optional}
      />

      <div className="field-control-wrap">
        {icon && (
          <span className="field-icon" aria-hidden="true">
            {icon}
          </span>
        )}

        <input
          {...props}
          id={fieldId}
          type={actualType}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`field-input ${icon ? 'has-icon' : ''} ${controlClassName}`}
        />

        {type === 'password' && showPasswordToggle && (
          <button
            type="button"
            className="field-password-toggle"
            onClick={() => setPasswordVisible(value => !value)}
            disabled={disabled}
            aria-label={
              passwordVisible ? 'مخفی کردن رمز' : 'نمایش رمز'
            }
          >
            {passwordVisible ? 'مخفی' : 'نمایش'}
          </button>
        )}
      </div>

      <FieldMessage
        id={messageId}
        hint={hint}
        error={error}
      />
    </div>
  );
}

export function SelectField({
  label,
  hint,
  error,
  optional,
  wrapperClassName = '',
  controlClassName = '',
  icon,
  id,
  required,
  disabled,
  children,
  ...props
}: SelectFieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const messageId = `${fieldId}-message`;

  const describedBy = [
    props['aria-describedby'],
    hint || error ? messageId : undefined
  ].filter(Boolean).join(' ') || undefined;

  return (
    <div
      className={`field field-enhanced ${error ? 'has-error' : ''} ${
        disabled ? 'is-disabled' : ''
      } ${wrapperClassName}`}
    >
      <FieldLabel
        htmlFor={fieldId}
        label={label}
        required={required}
        optional={optional}
      />

      <div className="field-control-wrap">
        {icon && (
          <span className="field-icon" aria-hidden="true">
            {icon}
          </span>
        )}

        <select
          {...props}
          id={fieldId}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`field-select ${icon ? 'has-icon' : ''} ${controlClassName}`}
        >
          {children}
        </select>
      </div>

      <FieldMessage
        id={messageId}
        hint={hint}
        error={error}
      />
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  optional,
  wrapperClassName = '',
  controlClassName = '',
  icon,
  showCounter = false,
  id,
  required,
  disabled,
  maxLength,
  value,
  defaultValue,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const messageId = `${fieldId}-message`;

  const currentLength =
    typeof value === 'string'
      ? value.length
      : typeof defaultValue === 'string'
        ? defaultValue.length
        : undefined;

  const describedBy = [
    props['aria-describedby'],
    hint || error ? messageId : undefined
  ].filter(Boolean).join(' ') || undefined;

  return (
    <div
      className={`field field-enhanced ${error ? 'has-error' : ''} ${
        disabled ? 'is-disabled' : ''
      } ${wrapperClassName}`}
    >
      <FieldLabel
        htmlFor={fieldId}
        label={label}
        required={required}
        optional={optional}
      />

      <div className="field-control-wrap">
        {icon && (
          <span className="field-icon" aria-hidden="true">
            {icon}
          </span>
        )}

        <textarea
          {...props}
          id={fieldId}
          value={value}
          defaultValue={defaultValue}
          maxLength={maxLength}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`field-textarea ${icon ? 'has-icon' : ''} ${controlClassName}`}
        />
      </div>

      <div className="field-footer">
        <FieldMessage
          id={messageId}
          hint={hint}
          error={error}
        />

        {showCounter && maxLength !== undefined && (
          <span className="field-counter">
            {currentLength ?? 0} / {maxLength}
          </span>
        )}
      </div>
    </div>
  );
}
