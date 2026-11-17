import {
  type AiSettingsResponse,
  type SaveAiSettingsInput,
  type ChatRequest,
  type ChatStreamEvent,
  type ConversationDetail,
  type ConversationSummary,
  type CreateDocumentInput,
  type DocumentDetail,
  type DocumentSummary,
  isApiErrorBody,
  type ModelsResponse,
  type UpdateDocumentInput,
  type UsageSummary,
} from '@kb/shared';
import { ensureSession } from './auth';
import { env } from './env';
import { getSupabase } from './supabase/client';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * - `session`: needs an existing session (reads of the visitor's own data).
 * - `ensure`: creates a guest session if there is none (first message, first document).
 * - `public`: no token at all.
 */
type AuthMode = 'session' | 'ensure' | 'public';

async function authHeaders(mode: AuthMode): Promise<Record<string, string>> {
  if (mode === 'public') return {};
  const session =
    mode === 'ensure'
      ? await ensureSession()
      : (await getSupabase().auth.getSession()).data.session;
  if (!session) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
  return { Authorization: `Bearer ${session.access_token}` };
}

async function request(
  path: string,
  init: RequestInit = {},
  mode: AuthMode = 'session',
): Promise<Response> {
  const send = async (auth: Record<string, string>) => {
    const headers = {
      // JSON bodies only; FormData sets its own multipart boundary header.
      ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...auth,
      ...init.headers,
    };
    try {
      return await fetch(`${env.apiUrl}${path}`, { ...init, headers });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      throw new ApiError(0, 'network_error', 'Cannot reach the server. Please try again.');
    }
  };

  let res = await send(await authHeaders(mode));
  if (res.status === 401 && mode !== 'public') {
    // The stored access token was rejected (e.g. it expired while the tab slept).
    // Renew it once and retry; if the session can't be renewed, sign out so the
    // app shows the signed-out state instead of empty lists.
    const auth = getSupabase().auth;
    const { data, error } = await auth.refreshSession();
    if (data.session && !error) {
      res = await send({ Authorization: `Bearer ${data.session.access_token}` });
    } else {
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
  }
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => null);
    if (isApiErrorBody(body)) throw new ApiError(res.status, body.error.code, body.error.message);
    throw new ApiError(res.status, 'http_error', `Request failed (${res.status})`);
  }
  return res;
}

async function json<T>(path: string, init?: RequestInit, mode?: AuthMode): Promise<T> {
  const res = await request(path, init, mode);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Typed client for the NestJS API. Contracts come from @kb/shared. */
export const api = {
  models: () => json<ModelsResponse>('/models', undefined, 'public'),

  documents: {
    list: (params: { q?: string; tag?: string } = {}) => {
      const qs = new URLSearchParams(
        Object.entries(params).filter(([, v]) => v) as [string, string][],
      );
      return json<DocumentSummary[]>(`/documents${qs.size ? `?${qs}` : ''}`);
    },
    get: (id: string) => json<DocumentDetail>(`/documents/${id}`),
    create: (body: CreateDocumentInput) =>
      json<DocumentDetail>('/documents', { method: 'POST', body: JSON.stringify(body) }, 'ensure'),
    update: (id: string, body: UpdateDocumentInput) =>
      json<DocumentDetail>(`/documents/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    /** PDF, TXT or Markdown; the API extracts the text into a new document. */
    upload: (file: File, fields: { title?: string; tags?: string[] } = {}) => {
      const form = new FormData();
      form.append('file', file);
      if (fields.title) form.append('title', fields.title);
      if (fields.tags?.length) form.append('tags', fields.tags.join(','));
      return json<DocumentDetail>('/documents/upload', { method: 'POST', body: form }, 'ensure');
    },
    remove: (id: string) => json<void>(`/documents/${id}`, { method: 'DELETE' }),
    reindex: (id: string) =>
      json<{ queued: number }>(`/documents/${id}/reindex`, { method: 'POST' }),
  },
  conversations: {
    list: () => json<ConversationSummary[]>('/conversations'),
    get: (id: string) => json<ConversationDetail>(`/conversations/${id}`),
    rename: (id: string, title: string) =>
      json<ConversationSummary>(`/conversations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title }),
      }),
    pin: (id: string, pinned: boolean) =>
      json<ConversationSummary>(`/conversations/${id}/pin`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned }),
      }),
    remove: (id: string) => json<void>(`/conversations/${id}`, { method: 'DELETE' }),
  },
  usage: (days = 30) => json<UsageSummary>(`/usage?days=${days}`),

  aiSettings: {
    get: () => json<AiSettingsResponse>('/ai-settings'),
    save: (body: SaveAiSettingsInput) =>
      json<AiSettingsResponse>('/ai-settings', { method: 'PUT', body: JSON.stringify(body) }),
    remove: () => json<AiSettingsResponse>('/ai-settings', { method: 'DELETE' }),
  },

  /** POSTs a chat turn and yields Server-Sent Events as they arrive. */
  async *chat(body: ChatRequest, signal?: AbortSignal): AsyncGenerator<ChatStreamEvent> {
    const res = await request(
      '/chat',
      { method: 'POST', body: JSON.stringify(body), signal },
      'ensure',
    );
    if (!res.body) throw new ApiError(0, 'no_stream', 'Streaming is not supported by this browser');

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      // SSE frames are separated by a blank line.
      let boundary: number;
      while ((boundary = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = frame
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        if (data) yield JSON.parse(data) as ChatStreamEvent;
      }
    }
  },
};
