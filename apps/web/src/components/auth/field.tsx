'use client';

import { forwardRef, useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/**
 * Apple-style field: the label sits inside the box and floats up when the field
 * is focused or filled. CSS only (peer + :placeholder-shown), no JS state.
 */
const box =
  'peer w-full rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 text-[15px] text-zinc-50 ' +
  'placeholder-transparent transition-[border-color,background-color,box-shadow] duration-200 ' +
  'hover:border-white/[0.14] focus:border-accent/60 focus:bg-white/[0.06] focus:shadow-[0_0_0_4px_rgb(75_139_245/0.12)] focus:outline-none';

const floatingLabel =
  'pointer-events-none absolute left-4 text-zinc-500 transition-all duration-200 ' +
  // Resting (empty, unfocused): label sits where text would be.
  'top-1/2 -translate-y-1/2 text-[15px] ' +
  // Focused or filled: small label at the top of the box.
  'peer-focus:top-3 peer-focus:translate-y-0 peer-focus:text-xs peer-focus:text-zinc-400 ' +
  'peer-[:not(:placeholder-shown)]:top-3 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-xs';

export const Field = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }
>(function Field({ label, hint, className, id, ...props }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div>
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          // A placeholder is required for :placeholder-shown; it's visually hidden.
          placeholder={label}
          className={cn(box, 'h-14 pt-5', className)}
          {...props}
        />
        <label htmlFor={inputId} className={floatingLabel}>
          {label}
        </label>
      </div>
      {hint && <p className="mt-2 px-1 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
});

export const TextAreaField = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }
>(function TextAreaField({ label, className, id, ...props }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className="relative">
      <textarea
        ref={ref}
        id={inputId}
        placeholder={label}
        className={cn(box, 'min-h-40 resize-none pt-7 pb-3 leading-relaxed', className)}
        {...props}
      />
      <label
        htmlFor={inputId}
        className={cn(
          floatingLabel,
          // Textareas rest near the top, not vertically centred.
          'top-4 translate-y-0 peer-focus:top-2.5 peer-[:not(:placeholder-shown)]:top-2.5',
        )}
      >
        {label}
      </label>
    </div>
  );
});

/** Full-width primary action, Apple blue. */
export function PrimaryButton({
  loading,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={cn(
        'flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-medium text-white',
        'transition-[background-color,opacity,transform] duration-200 hover:bg-accent-hover active:scale-[0.99]',
        'disabled:pointer-events-none disabled:opacity-40',
        className,
      )}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      ) : (
        children
      )}
    </button>
  );
}
