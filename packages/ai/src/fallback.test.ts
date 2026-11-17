import { describe, expect, it } from 'vitest';
import { AiError, type AiErrorKind } from './errors';
import { FallbackChatModel } from './fallback';
import type { ChatModel, ChatStreamChunk } from './types';

/** A scripted model: fails with `failWith` (optionally after some text) or answers. */
function fakeModel(
  id: string,
  behaviour: { failWith?: AiErrorKind; textBeforeFailure?: string } = {},
): ChatModel & { calls: number } {
  const info = { provider: 'test', model: id, id: `test/${id}` };
  return {
    info,
    calls: 0,
    async complete() {
      this.calls++;
      if (behaviour.failWith) throw new AiError(behaviour.failWith, `${id} failed`);
      return { content: id, model: info.id, finishReason: 'stop', usage: null };
    },
    async *stream(): AsyncIterable<ChatStreamChunk> {
      this.calls++;
      if (behaviour.textBeforeFailure) yield { type: 'delta', text: behaviour.textBeforeFailure };
      if (behaviour.failWith) throw new AiError(behaviour.failWith, `${id} failed`);
      yield { type: 'delta', text: id };
      yield { type: 'done', model: info.id, finishReason: 'stop', usage: null };
    },
  };
}

async function collect(stream: AsyncIterable<ChatStreamChunk>) {
  const chunks: ChatStreamChunk[] = [];
  for await (const c of stream) chunks.push(c);
  return chunks;
}

describe('FallbackChatModel', () => {
  it('moves to the next model when the primary is overloaded', async () => {
    const events: string[] = [];
    const chain = new FallbackChatModel(
      [fakeModel('a', { failWith: 'unavailable' }), fakeModel('b')],
      (e) => events.push(`${e.failed.id}->${e.next.id}`),
    );

    const chunks = await collect(chain.stream({ messages: [] }));

    expect(chunks.at(-1)).toMatchObject({ type: 'done', model: 'test/b' });
    expect(events).toEqual(['test/a->test/b']);
    expect((await chain.complete({ messages: [] })).model).toBe('test/b');
  });

  it('also falls back on rate limits', async () => {
    const chain = new FallbackChatModel([
      fakeModel('a', { failWith: 'rate_limit' }),
      fakeModel('b'),
    ]);
    expect((await chain.complete({ messages: [] })).content).toBe('b');
  });

  it('does not fall back on errors another model would not fix', async () => {
    const b = fakeModel('b');
    const chain = new FallbackChatModel([fakeModel('a', { failWith: 'auth' }), b]);
    await expect(collect(chain.stream({ messages: [] }))).rejects.toMatchObject({ kind: 'auth' });
    expect(b.calls).toBe(0);
  });

  it('never switches models after text has been streamed', async () => {
    const b = fakeModel('b');
    const chain = new FallbackChatModel([
      fakeModel('a', { failWith: 'unavailable', textBeforeFailure: 'partial' }),
      b,
    ]);
    await expect(collect(chain.stream({ messages: [] }))).rejects.toMatchObject({
      kind: 'unavailable',
    });
    expect(b.calls).toBe(0);
  });

  it('surfaces the last error when every model fails', async () => {
    const chain = new FallbackChatModel([
      fakeModel('a', { failWith: 'unavailable' }),
      fakeModel('b', { failWith: 'rate_limit' }),
    ]);
    await expect(chain.complete({ messages: [] })).rejects.toMatchObject({ kind: 'rate_limit' });
  });
});
