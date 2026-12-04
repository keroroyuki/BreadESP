// Shared Button — the single visual language for every control surface
// (Tailwind v4; no preflight needed since classes are self-contained).
// Variants map onto the bb-* design tokens from styles/global.css; `busy`
// shows a spinner and disables interaction without moving the layout.
//
// forwardRef is required, not cosmetic: Radix triggers (`<Popover.Trigger
// asChild>`, `Tooltip.Trigger asChild`) clone their child with a ref and anchor
// the floating panel to it. A plain function component drops that ref, so the
// popover opened with no anchor and rendered off-screen.
import { forwardRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'danger' | 'ghost';
  /** While true: spinner + disabled, keeps its width (no layout jump). */
  busy?: boolean;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  default:
    'bg-white/90 text-bb-ink border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:bg-white hover:border-slate-300 active:bg-slate-100 disabled:bg-slate-100 disabled:text-bb-muted disabled:border-bb-line',
  primary:
    'bg-bb-primary text-white border border-bb-primary-strong shadow-[0_2px_8px_rgba(79,70,229,0.2)] hover:bg-bb-primary-strong active:bg-indigo-900 disabled:bg-slate-300 disabled:border-slate-300 disabled:text-slate-500 disabled:shadow-none',
  danger:
    'bg-white text-bb-danger border border-red-300 hover:bg-red-50 active:bg-red-100 disabled:bg-slate-100 disabled:text-bb-muted disabled:border-bb-line',
  ghost:
    'bg-transparent text-bb-ink border border-transparent hover:bg-slate-100 active:bg-slate-200 disabled:text-bb-muted',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'default', busy = false, disabled, className = '', children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled === true || busy}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 h-8 text-[11px] font-medium cursor-pointer select-none
        transition-all duration-100 disabled:cursor-not-allowed disabled:active:scale-100
        focus:outline-none focus-visible:ring-2 focus-visible:ring-bb-primary/40 focus-visible:ring-offset-1
        active:scale-[0.98] ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {busy && (
        <span
          aria-hidden
          className="inline-block w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin"
        />
      )}
      {children}
    </button>
  );
});
