import { describe, expect, it } from 'vitest';
import { AiError, createAiModels, fitDimensions, loadAiConfig } from './index';

const geminiEnv = {
  AI_CHAT_PROVIDER: 'gemini',
  AI_CHAT_MODEL: 'gemini-3.8-flash',
  AI_CHAT_API_KEY: 'test-key',
  AI_EMBEDDING_PROVIDER: 'gemini',
  AI_EMBEDDING_MODEL: 'gemini-embedding-001',
  AI_EMBEDDING_DIMENSIONS: '768',
};

describe('loadAiConfig', () => {
  it('fills base URL and capabilities from the provider preset', () => {
    const config = loadAiConfig(geminiEnv);
    expect(config.chat.baseURL).toBe('https://generativelanguage.googleapis.com/v1beta/openai/');
    expect(config.embedding.sendDimensions).toBe(true);
    expect(config.embedding.batchSize).toBe(100);
  });

  it('reuses the chat key for embeddings when both use the same provider', () => {
    expect(loadAiConfig(geminiEnv).embedding.apiKey).toBe('test-key');
  });

  it('supports mixing providers (Groq chat + local Ollama embeddings)', () => {
    const config = loadAiConfig({
      AI_CHAT_PROVIDER: 'groq',
      AI_CHAT_MODEL: 'llama-3.3-70b-versatile',
      AI_CHAT_API_KEY: 'gsk_test',
      AI_EMBEDDING_PROVIDER: 'ollama',
      AI_EMBEDDING_MODEL: 'nomic-embed-text',
      AI_EMBEDDING_DIMENSIONS: '768',
      AI_EMBEDDING_QUERY_PREFIX: 'search_query: ',
    });
    expect(config.chat.baseURL).toBe('https://api.groq.com/openai/v1');
    expect(config.embedding.baseURL).toBe('http://localhost:11434/v1');
    expect(config.embedding.apiKey).toBeUndefined();
    expect(config.embedding.queryPrefix).toBe('search_query: ');
  });

  it('lets a base URL override the preset (any OpenAI-compatible server)', () => {
    const config = loadAiConfig({
      ...geminiEnv,
      AI_CHAT_PROVIDER: 'custom',
      AI_CHAT_BASE_URL: 'http://localhost:8000/v1',
      // Providers differ now, so the chat key is no longer shared with embeddings.
      AI_EMBEDDING_API_KEY: 'embed-key',
    });
    expect(config.chat.baseURL).toBe('http://localhost:8000/v1');
  });

  it('reports every problem at once', () => {
    const fn = () =>
      loadAiConfig({ ...geminiEnv, AI_CHAT_API_KEY: '', AI_EMBEDDING_PROVIDER: 'groq' });
    expect(fn).toThrow(AiError);
    expect(fn).toThrow(/AI_CHAT_API_KEY is required/);
    expect(fn).toThrow(/has no embeddings endpoint/);
  });
});

describe('fitDimensions', () => {
  it('truncates and re-normalises longer vectors', () => {
    const v = fitDimensions([3, 4, 12], 2);
    expect(v).toHaveLength(2);
    expect(Math.hypot(...v)).toBeCloseTo(1);
  });

  it('rejects vectors that are too short', () => {
    expect(() => fitDimensions([1], 2)).toThrow(/AI_EMBEDDING_DIMENSIONS=2/);
  });
});

describe('OpenAI-compatible adapters', () => {
  function fakeFetch(handler: (url: string, body: Record<string, unknown>) => unknown) {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = input.toString();
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      calls.push({ url, body });
      return new Response(JSON.stringify(handler(url, body)), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
    return { fetchImpl, calls };
  }

  it('sends chat requests to the configured provider and model', async () => {
    const { fetchImpl, calls } = fakeFetch(() => ({
      id: '1',
      object: 'chat.completion',
      created: 0,
      model: 'gemini-3.8-flash',
      choices: [{ index: 0, message: { role: 'assistant', content: 'hi' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 },
    }));
    const { chat } = createAiModels(geminiEnv, { fetch: fetchImpl });

    const result = await chat.complete({ messages: [{ role: 'user', content: 'hello' }] });

    expect(calls[0]!.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    );
    expect(calls[0]!.body.model).toBe('gemini-3.8-flash');
    expect(result).toMatchObject({
      content: 'hi',
      finishReason: 'stop',
      usage: { totalTokens: 4 },
    });
  });

  it('batches embeddings, keeps input order and requests float vectors', async () => {
    const { fetchImpl, calls } = fakeFetch((_url, body) => {
      const input = body.input as string[];
      // Return out of order to prove we sort by index.
      return {
        object: 'list',
        model: 'm',
        data: input
          .map((text, index) => ({ object: 'embedding', index, embedding: [text.length, 0] }))
          .reverse(),
      };
    });
    const { embedding } = createAiModels(
      { ...geminiEnv, AI_EMBEDDING_DIMENSIONS: '2', AI_EMBEDDING_BATCH_SIZE: '2' },
      { fetch: fetchImpl },
    );

    const vectors = await embedding.embedDocuments(['a', 'bb', 'ccc']);

    expect(calls).toHaveLength(2);
    expect(calls[0]!.body).toMatchObject({ encoding_format: 'float', dimensions: 2 });
    expect(vectors.map((v) => v[0])).toEqual([1, 2, 3]);
  });

  it('maps provider auth failures to a neutral AiError', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ error: { message: 'bad key' } }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;
    const { chat } = createAiModels({ ...geminiEnv, AI_MAX_RETRIES: '0' }, { fetch: fetchImpl });

    await expect(chat.complete({ messages: [] })).rejects.toMatchObject({ kind: 'auth' });
  });
});

describe('reasoning effort', () => {
  const capture = () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchImpl = (async (_input: string | URL | Request, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(
        JSON.stringify({
          id: '1',
          object: 'chat.completion',
          created: 0,
          model: 'm',
          choices: [
            { index: 0, message: { role: 'assistant', content: 'x' }, finish_reason: 'stop' },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;
    return { bodies, fetchImpl };
  };

  it('is sent only when configured', async () => {
    const off = capture();
    await createAiModels(geminiEnv, { fetch: off.fetchImpl }).chat.complete({ messages: [] });
    expect(off.bodies[0]).not.toHaveProperty('reasoning_effort');

    const on = capture();
    await createAiModels(
      { ...geminiEnv, AI_CHAT_REASONING_EFFORT: 'low' },
      { fetch: on.fetchImpl },
    ).chat.complete({ messages: [] });
    expect(on.bodies[0]).toMatchObject({ reasoning_effort: 'low' });
  });

  it('rejects unknown values', () => {
    expect(() => loadAiConfig({ ...geminiEnv, AI_CHAT_REASONING_EFFORT: 'turbo' })).toThrow(
      /AI_CHAT_REASONING_EFFORT/,
    );
  });
});

describe('chat fallback config', () => {
  it('builds a chain from AI_CHAT_FALLBACK_MODELS, skipping the primary', () => {
    const config = loadAiConfig({
      ...geminiEnv,
      AI_CHAT_FALLBACK_MODELS: 'gemini-3.1-flash-lite, gemini-3.8-flash ,',
    });
    expect(config.chat.fallbackModels).toEqual(['gemini-3.1-flash-lite']);
    expect(
      createAiModels({ ...geminiEnv, AI_CHAT_FALLBACK_MODELS: 'x' }).chat.constructor.name,
    ).toBe('FallbackChatModel');
    expect(createAiModels(geminiEnv).chat.constructor.name).toBe('OpenAICompatibleChatModel');
  });
});

describe('selectable chat models', () => {
  it('exposes an allow-list with the default first and readable labels', () => {
    const models = createAiModels({
      ...geminiEnv,
      AI_CHAT_MODEL: 'gemini-3.5-flash-lite',
      AI_CHAT_MODELS: 'gemini-3.8-flash=Gemini 3.8 Flash (smarter), gemini-3.5-flash-lite',
      AI_CHAT_FALLBACK_MODELS: 'gemini-3.1-flash-lite',
    });
    expect(models.config.chat.selectableModels).toEqual([
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (smarter)' },
    ]);
    expect([...models.chatModels.keys()]).toEqual(['gemini-3.5-flash-lite', 'gemini-3.8-flash']);
    expect(models.chat.info.id).toBe('gemini/gemini-3.5-flash-lite');
    expect(models.chatModels.get('gemini-3.8-flash')?.info.id).toBe('gemini/gemini-3.8-flash');
  });

  it('defaults to just the configured model', () => {
    expect(createAiModels(geminiEnv).config.chat.selectableModels).toHaveLength(1);
  });
});
