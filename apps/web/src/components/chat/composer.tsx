'use client';

import { CHAT_LIMITS } from '@kb/shared';
import { ArrowUp, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** The message box: grows with its content, Enter sends, one send/stop button. */
export function Composer({
  onSend,
  onStop,
  isStreaming,
  placeholder,
  autoFocus,
}: {
  onSend: (text: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const canSend = text.trim().length > 0 && !isStreaming;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text]);

  function submit() {
    if (!canSend) return;
    onSend(text);
    setText('');
  }

  return (
    <div
      onClick={() => ref.current?.focus()}
      className="flex cursor-text items-end gap-2 rounded-[28px] border border-line bg-raised py-2.5 pr-2.5 pl-5 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.5)] transition-colors focus-within:border-zinc-600"
    >
      <textarea
        ref={ref}
        rows={1}
        autoFocus={autoFocus}
        value={text}
        maxLength={CHAT_LIMITS.messageMax}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        aria-label="Message"
        className="max-h-[220px] min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[15px] leading-6 text-zinc-50 outline-none placeholder:text-zinc-500"
      />
      {isStreaming ? (
        <button
          type="button"
          onClick={onStop}
          aria-label="Stop generating"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-50 text-zinc-950 transition-colors hover:bg-zinc-200"
        >
          <Square className="h-3.5 w-3.5 fill-current" />
        </button>
      ) : (
        <button
          type="button"
          onClick={submit}
          disabled={!canSend}
          aria-label="Send message"
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors',
            canSend
              ? 'bg-accent text-white hover:bg-accent-hover'
              : 'cursor-default bg-zinc-700 text-zinc-400',
          )}
        >
          <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.25} />
        </button>
      )}
    </div>
  );
}
