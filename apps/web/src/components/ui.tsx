import { X } from 'lucide-react';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { cn } from '../lib/cn';
import { initials } from '../lib/format';

const VARIANTS = {
  primary: 'bg-orange-700 text-white hover:bg-orange-800 disabled:bg-stone-300',
  secondary:
    'border border-stone-400 bg-white text-stone-800 hover:border-stone-900 disabled:border-stone-200 disabled:text-stone-400',
  ghost: 'text-stone-600 hover:bg-stone-200 hover:text-stone-900 disabled:text-stone-300',
  danger:
    'border border-red-300 bg-white text-red-700 hover:border-red-700 disabled:border-stone-200 disabled:text-stone-400',
};

const SIZES = { md: 'px-3.5 py-2', sm: 'px-2.5 py-1', icon: 'p-2' };

export const buttonClass = (
  variant: keyof typeof VARIANTS = 'secondary',
  size: keyof typeof SIZES = 'md',
) =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-sm text-sm font-semibold transition-colors disabled:cursor-not-allowed',
    VARIANTS[variant],
    SIZES[size],
  );

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

export function Button({ variant, size, className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonClass(variant, size), className)} {...props} />;
}

export function Panel({
  title,
  aside,
  className,
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn('border border-stone-300 bg-white', className)}>
      {title && (
        <header className="flex items-baseline justify-between gap-4 border-b border-stone-200 px-5 py-3">
          <h2 className="font-display text-base font-bold">{title}</h2>
          {aside && <div className="text-xs text-stone-500">{aside}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b-2 border-stone-900 pb-4">
      <div>
        {eyebrow && <div className="mb-1 text-sm text-stone-500">{eyebrow}</div>}
        <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
        {description && <div className="mt-1.5 text-sm text-stone-600">{description}</div>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

const TONES = {
  neutral: 'border-stone-300 bg-stone-100 text-stone-700',
  blue: 'border-sky-300 bg-sky-50 text-sky-800',
  green: 'border-green-300 bg-green-50 text-green-800',
  amber: 'border-amber-300 bg-amber-50 text-amber-800',
  red: 'border-red-300 bg-red-50 text-red-800',
  solid: 'border-stone-800 bg-stone-800 text-white',
};
export type Tone = keyof typeof TONES;

export function Tag({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-block rounded-sm border px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-200 text-[11px] font-bold text-stone-700',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed in as children
    <label className={cn('block', className)}>
      <span className="mb-1 block text-sm font-semibold text-stone-800">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

const controlClass =
  'block w-full rounded-sm border border-stone-400 bg-white px-2.5 py-2 text-sm placeholder:text-stone-400 focus:border-orange-700 focus:ring-1 focus:ring-orange-700 focus:outline-none';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(controlClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(controlClass, className)} rows={3} {...props} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(controlClass, className)} {...props} />;
}

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-stone-900/50 p-4 pt-24">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg border-t-4 border-orange-700 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 pt-5">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="px-6 pt-4 pb-6">{children}</div>
      </div>
    </div>
  );
}

export const headCell = 'px-5 py-2.5 text-left text-xs font-semibold text-stone-500';
export const cell = 'px-5 py-3 align-top text-sm';

export function Loading() {
  return <p className="py-20 text-center text-sm text-stone-500">Loading…</p>;
}

export function ErrorState({ error }: { error: unknown }) {
  return (
    <p className="my-4 border-l-4 border-red-700 bg-red-50 px-4 py-3 text-sm text-red-800">
      {error instanceof Error ? error.message : 'Something went wrong'}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-stone-500">{children}</p>;
}
