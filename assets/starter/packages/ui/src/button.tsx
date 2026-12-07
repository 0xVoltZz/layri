// Button in the theme's three tones; takes every native button prop.
import { clsx } from 'clsx';
import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'quiet' | 'danger' };

const tones = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  quiet: 'border border-line bg-sheet text-ink hover:bg-tint',
  danger: 'bg-bad text-on-primary hover:opacity-90',
};

export function Button({ tone = 'primary', type = 'button', className, onClick, 'aria-disabled': ariaDisabled, ...rest }: Props) {
  const inactive = ariaDisabled === true || ariaDisabled === 'true';
  return (
    <button
      type={type}
      aria-disabled={ariaDisabled}
      onClick={(event) => {
        if (inactive) { event.preventDefault(); return; }
        onClick?.(event);
      }}
      className={clsx(
        'inline-flex min-h-10 max-w-full shrink-0 items-center justify-center gap-2 wrap-anywhere rounded-control px-4 py-1 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-wait aria-disabled:opacity-50',
        tones[tone],
        className,
      )}
      {...rest}
    />
  );
}
