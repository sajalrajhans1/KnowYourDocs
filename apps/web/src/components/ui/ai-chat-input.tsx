'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Morphing prompt input: a slim pill that springs open into a writing card on
 * focus, and settles back when it is empty again. Adapted from a community
 * "AI chat input" component for KnowYourDocs: model/effort pickers, voice input
 * and image attachments were removed; colours use the app's palette.
 */

// Spring for open/close, a quick ease while typing so growth never lags the text.
const SPRING = 'cubic-bezier(0.175, 0.885, 0.32, 1.275)';
const SPRING_TRANSITION = `max-width 0.4s ${SPRING}, height 0.4s ${SPRING}`;
const TYPING_TRANSITION = `max-width 0.4s ${SPRING}, height 0.15s ease-out`;

const COLLAPSED_HEIGHT = 52;
const MIN_TEXTAREA = 68;
const MAX_TEXTAREA = 200;
const ACTIONS_HEIGHT = 48;

export interface PromptInputProps {
  onSubmit: (value: string) => void;
  /** While an answer streams, the button becomes Stop. */
  onStop?: () => void;
  isStreaming?: boolean;
  placeholder?: string;
  className?: string;
  /** Bottom-left of the open card: controls such as the model picker, or a short hint. */
  hint?: React.ReactNode;
  /**
   * Always-visible control at the left (e.g. an attach "+"). Anchored to the
   * bottom-left corner, which sits at the pill's vertical centre when collapsed
   * and stays put while the card grows open.
   */
  leading?: React.ReactNode;
  collapsedWidth?: number;
  expandedWidth?: number;
  maxLength?: number;
  /** Start open (e.g. under an existing conversation). */
  defaultExpanded?: boolean;
  /** Pre-filled text (e.g. a suggested question); opens the card. */
  defaultValue?: string;
}

export function PromptInput({
  onSubmit,
  onStop,
  isStreaming = false,
  placeholder = 'Ask anything',
  className,
  hint,
  leading,
  collapsedWidth = 560,
  expandedWidth = 720,
  maxLength,
  defaultExpanded = false,
  defaultValue = '',
}: PromptInputProps) {
  const [expanded, setExpanded] = useState(defaultExpanded || defaultValue !== '');
  const [typing, setTyping] = useState(false);
  const [value, setValue] = useState(defaultValue);
  const [textareaHeight, setTextareaHeight] = useState(MIN_TEXTAREA);
  const [isScrolling, setIsScrolling] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const topFadeRef = useRef<HTMLDivElement>(null);
  const bottomFadeRef = useRef<HTMLDivElement>(null);

  const hasValue = value.trim() !== '';
  const containerHeight = Math.max(116, textareaHeight + ACTIONS_HEIGHT);

  const updateFades = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    if (topFadeRef.current) topFadeRef.current.style.opacity = String(Math.min(scrollTop / 20, 1));
    if (bottomFadeRef.current) {
      const remaining = scrollHeight - clientHeight - scrollTop;
      bottomFadeRef.current.style.opacity = String(Math.min(Math.max(remaining - 16, 0) / 10, 1));
    }
  }, []);

  const open = () => {
    setTyping(false);
    setExpanded(true);
  };

  const collapseIfEmpty = () => {
    if (defaultExpanded || hasValue) return;
    setTyping(false);
    setExpanded(false);
  };

  // Focus the textarea (caret at the end) whenever the card opens.
  useEffect(() => {
    if (!expanded) return;
    const t = setTimeout(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 50);
    return () => clearTimeout(t);
  }, [expanded]);

  // Grow with the text, measured without animating the measurement itself.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const current = el.style.height;
    el.style.transition = 'none';
    el.style.height = '0px';
    const scrollHeight = el.scrollHeight;
    el.style.height = current;
    void el.offsetHeight;
    el.style.transition = '';

    const next = Math.max(MIN_TEXTAREA, Math.min(scrollHeight, MAX_TEXTAREA));
    el.style.height = `${next}px`;
    setTextareaHeight(next);
    setIsScrolling(scrollHeight > MAX_TEXTAREA);
    setTimeout(updateFades, 0);
  }, [value, expanded, updateFades]);

  const submit = () => {
    if (!hasValue || isStreaming) return;
    onSubmit(value.trim());
    setTyping(false);
    setValue('');
    if (!defaultExpanded) setExpanded(false);
  };

  const onAction = () => {
    if (isStreaming) onStop?.();
    else submit();
  };

  return (
    <div
      ref={containerRef}
      onBlur={(e) => {
        if (containerRef.current?.contains(e.relatedTarget as Node)) return;
        collapseIfEmpty();
      }}
      className={cn('relative w-full', className)}
      style={{
        maxWidth: expanded ? expandedWidth : collapsedWidth,
        transition: typing ? 'max-width 0.15s ease-out' : `max-width 0.4s ${SPRING}`,
      }}
    >
      <div
        onMouseDown={(e) => {
          if (expanded && e.target !== textareaRef.current) {
            e.preventDefault();
            textareaRef.current?.focus();
          }
        }}
        style={{
          borderRadius: 26,
          height: expanded ? containerHeight : COLLAPSED_HEIGHT,
          transition: typing ? TYPING_TRANSITION : SPRING_TRANSITION,
          // Open: let menus in the action row (model picker) escape the card.
          overflow: expanded ? 'visible' : 'hidden',
        }}
        className={cn(
          'relative w-full border border-line bg-raised shadow-[0_10px_40px_-16px_rgb(0_0_0/0.6)]',
          'transition-colors hover:border-zinc-700 focus-within:border-zinc-600',
          expanded ? 'cursor-text' : 'cursor-default',
        )}
      >
        <textarea
          ref={textareaRef}
          value={value}
          maxLength={maxLength}
          onChange={(e) => {
            setTyping(true);
            setValue(e.target.value);
            if (!expanded) setExpanded(true);
          }}
          onScroll={updateFades}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
            if (e.key === 'Escape' && !hasValue && !defaultExpanded) {
              setExpanded(false);
              textareaRef.current?.blur();
            }
          }}
          placeholder={placeholder}
          aria-label="Message"
          tabIndex={expanded ? 0 : -1}
          style={{
            transition: typing
              ? 'height 0.15s ease-out'
              : `opacity 0.3s ease-out, transform 0.3s ease-out, height 0.4s ${SPRING}`,
          }}
          className={cn(
            'absolute inset-x-0 top-0 z-[1] w-full resize-none bg-transparent py-3.5 pr-14 pl-5 text-[15px] leading-[22px] text-zinc-50 outline-none placeholder:text-zinc-500',
            expanded
              ? 'translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none -translate-y-1 scale-95 opacity-0',
            isScrolling ? 'overflow-y-auto' : 'overflow-y-hidden',
          )}
        />

        {/* Scroll fades */}
        <div
          ref={topFadeRef}
          className="pointer-events-none absolute top-0 right-14 left-5 z-[2] h-8 bg-gradient-to-b from-raised via-raised/90 to-transparent opacity-0"
        />
        <div
          ref={bottomFadeRef}
          className="pointer-events-none absolute right-14 left-5 z-[2] h-8 bg-gradient-to-t from-raised via-raised/90 to-transparent opacity-0"
          style={{
            top: textareaHeight - 32,
            transition: typing ? 'top 0.15s ease-out' : `top 0.4s ${SPRING}`,
          }}
        />

        {/* The collapsed pill is a button that opens the card */}
        <button
          type="button"
          onClick={open}
          onFocus={open}
          tabIndex={expanded ? -1 : 0}
          aria-label={placeholder}
          style={{ transition: typing ? 'none' : `all 0.4s ${SPRING}` }}
          className={cn(
            'absolute inset-x-0 top-0 z-[1] h-[50px] cursor-text pr-14 text-left text-[15px] text-zinc-500 outline-none',
            leading ? 'pl-12' : 'pl-5',
            expanded
              ? 'pointer-events-none translate-y-1 scale-105 opacity-0'
              : 'translate-y-0 scale-100 opacity-100',
          )}
        >
          {placeholder}
        </button>

        {/* Bottom-left hint row, visible when open */}
        <div
          className={cn(
            'absolute right-14 bottom-2.5 z-[3] flex h-8 items-center text-xs text-zinc-500 transition-all duration-300',
            leading ? 'left-12' : 'left-5',
            expanded
              ? 'translate-y-0 opacity-100 blur-0'
              : 'pointer-events-none translate-y-2 opacity-0 blur-sm',
          )}
          style={{ transitionTimingFunction: SPRING }}
        >
          {hint}
        </div>

        {leading && (
          <div className="absolute bottom-2.5 left-2.5 z-[10] flex h-8 items-center">{leading}</div>
        )}

        {/* Send / stop */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onAction}
          disabled={!isStreaming && !hasValue}
          aria-label={isStreaming ? 'Stop generating' : 'Send message'}
          className={cn(
            'absolute right-2 bottom-2 z-[10] flex h-9 w-9 items-center justify-center rounded-full transition-all duration-300',
            isStreaming
              ? 'bg-zinc-50 text-zinc-950 hover:bg-zinc-200'
              : hasValue
                ? 'bg-accent text-white hover:bg-accent-hover'
                : 'bg-zinc-700 text-zinc-400',
          )}
        >
          <span className="relative flex h-full w-full items-center justify-center">
            <span
              className={cn(
                'absolute inset-0 flex items-center justify-center transition-all duration-300',
                !isStreaming ? 'scale-100 rotate-0 opacity-100' : 'scale-50 rotate-45 opacity-0',
              )}
              style={{ transitionTimingFunction: SPRING }}
            >
              <ArrowUpIcon />
            </span>
            <span
              className={cn(
                'absolute inset-0 flex items-center justify-center transition-all duration-300',
                isStreaming ? 'scale-100 rotate-0 opacity-100' : 'scale-50 -rotate-45 opacity-0',
              )}
              style={{ transitionTimingFunction: SPRING }}
            >
              <StopIcon />
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}

function ArrowUpIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M7 12V2M7 2L2.5 6.5M7 2L11.5 6.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}
