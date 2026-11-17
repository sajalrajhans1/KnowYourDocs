'use client';

import { CHAT_LIMITS } from '@kb/shared';
import { ArrowUp, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/primitives';

export function Composer({
  onSend,
  onStop,
  isStreaming,
  placeholder,
}: {
  onSend: (text: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  placeholder: string;
}) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  // Auto-grow up to ~8 lines.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  function submit() {
    if (!text.trim() || isStreaming) return;
    onSend(text);
    setText('');
  }

  return (
    <div className="flex items-end gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm focus-within:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900">
      <textarea
        ref={ref}
        rows={1}
        autoFocus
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
        className="max-h-[200px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-zinc-400"
      />
      {isStreaming ? (
        <Button size="icon" variant="secondary" onClick={onStop} aria-label="Stop generating">
          <Square className="h-3.5 w-3.5 fill-current" />
        </Button>
      ) : (
        <Button size="icon" onClick={submit} disabled={!text.trim()} aria-label="Send">
          <ArrowUp className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
