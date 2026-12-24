import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, PropsWithChildren, TextareaHTMLAttributes } from 'react';
import { LoaderCircle } from 'lucide-react';

export type ButtonTone = 'primary' | 'secondary' | 'destructive';

export function DsButton({ tone = 'primary', loading = false, className = '', children, disabled, ...props }: PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement>> & { tone?: ButtonTone; loading?: boolean }) {
  return <button className={`ds-button ds-button--${tone} ${className}`} disabled={disabled || loading} {...props}>
    {loading && <LoaderCircle aria-hidden="true" className="ds-spinner" />}{children}
  </button>;
}

export function DsIconButton({ className = '', children, ...props }: PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement>>) {
  return <button className={`ds-icon-button ${className}`} {...props}>{children}</button>;
}

export function DsSurface({ className = '', children, ...props }: PropsWithChildren<HTMLAttributes<HTMLDivElement>>) {
  return <section className={`ds-surface ${className}`} {...props}>{children}</section>;
}

export function DsField({ label, error, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return <label className={`ds-field ${className}`}>
    <span>{label}</span><input aria-invalid={Boolean(error)} {...props} />
    {error && <small role="alert">{error}</small>}
  </label>;
}

export function DsTextarea({ label, error, className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  return <label className={`ds-field ${className}`}><span>{label}</span><textarea aria-invalid={Boolean(error)} {...props} />{error && <small role="alert">{error}</small>}</label>;
}

export function DsDivider() { return <hr className="ds-divider" />; }

export function DsEmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="ds-empty-state"><strong>{title}</strong><p>{description}</p>{action}</div>;
}

export function DsToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="ds-toggle"><span>{label}</span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><i aria-hidden="true" /></label>;
}

export function DsPicker({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (value: string) => void }) {
  return <label className="ds-field"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select></label>;
}

export function DsAmount({ value, tone = 'default' }: { value: string; tone?: 'default' | 'income' | 'expense' }) {
  return <output className={`ds-amount ds-amount--${tone}`}>{value}</output>;
}

export function DsStatus({ children, tone = 'success' }: PropsWithChildren<{ tone?: 'success' | 'warning' | 'error' | 'info' }>) {
  return <span className={`ds-status ds-status--${tone}`}><i aria-hidden="true" />{children}</span>;
}

export function DsSegmentedControl({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: readonly string[] }) {
  return <div className="ds-segmented" role="group" aria-label="Preview segmented control">
    {options.map((option) => <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>{option}</button>)}
  </div>;
}
