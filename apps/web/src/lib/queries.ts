'use client';

import {
  type AiSettingsResponse,
  type ConversationSummary,
  type SaveAiSettingsInput,
  type DocumentDetail,
  type CreateDocumentInput,
  type UpdateDocumentInput,
} from '@kb/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from './auth';

/** Centralised query keys: one place to reason about cache invalidation. */
export const keys = {
  documents: ['documents'] as const,
  documentList: (params: { q?: string; tag?: string }) => ['documents', 'list', params] as const,
  document: (id: string) => ['documents', 'detail', id] as const,
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversations', id] as const,
  usage: (days: number) => ['usage', days] as const,
  models: ['models'] as const,
  aiSettings: ['ai-settings'] as const,
};

const isIndexing = (status?: string) => status === 'pending' || status === 'processing';

export function useDocuments(params: { q?: string; tag?: string }) {
  const { hasSession } = useAuth();
  return useQuery({
    enabled: hasSession,
    queryKey: keys.documentList(params),
    queryFn: () => api.documents.list(params),
    placeholderData: (previous) => previous,
    // Poll while anything is still being indexed, then stop.
    refetchInterval: (query) =>
      query.state.data?.some((d) => isIndexing(d.ingestionStatus)) ? 2000 : false,
  });
}

export function useDocument(id: string | undefined) {
  const { hasSession } = useAuth();
  return useQuery({
    queryKey: keys.document(id ?? ''),
    queryFn: () => api.documents.get(id!),
    enabled: hasSession && Boolean(id),
    refetchInterval: (query) => (isIndexing(query.state.data?.ingestionStatus) ? 1500 : false),
  });
}

export function useCreateDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateDocumentInput) => api.documents.create(body),
    onSuccess: (doc) => {
      qc.setQueryData(keys.document(doc.id), doc);
      void qc.invalidateQueries({ queryKey: keys.documents });
    },
  });
}

export function useUploadDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, tags }: { file: File; tags?: string[] }) =>
      api.documents.upload(file, { tags }),
    onSuccess: (doc) => {
      qc.setQueryData(keys.document(doc.id), doc);
      void qc.invalidateQueries({ queryKey: keys.documents });
    },
  });
}

export function useUpdateDocument(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateDocumentInput) => api.documents.update(id, body),
    onSuccess: (doc) => {
      qc.setQueryData<DocumentDetail>(keys.document(id), doc);
      void qc.invalidateQueries({ queryKey: keys.documents });
    },
  });
}

export function useDeleteDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.documents.remove(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: keys.document(id) });
      void qc.invalidateQueries({ queryKey: keys.documents });
    },
  });
}

export function useReindexDocument(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.documents.reindex(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.documents }),
  });
}

export function useConversations() {
  const { hasSession } = useAuth();
  return useQuery({
    queryKey: keys.conversations,
    queryFn: api.conversations.list,
    enabled: hasSession,
  });
}

export function useConversation(id: string | undefined) {
  const { hasSession } = useAuth();
  return useQuery({
    queryKey: keys.conversation(id ?? ''),
    queryFn: () => api.conversations.get(id!),
    enabled: hasSession && Boolean(id),
    staleTime: Infinity, // the chat view owns updates for the open conversation
  });
}

/** Optimistically patch the cached chat list; returns a function that undoes the patch. */
function patchConversations(
  qc: ReturnType<typeof useQueryClient>,
  update: (list: ConversationSummary[]) => ConversationSummary[],
) {
  const previous = qc.getQueryData<ConversationSummary[]>(keys.conversations);
  if (previous) qc.setQueryData(keys.conversations, update(previous));
  return () => previous && qc.setQueryData(keys.conversations, previous);
}

export function useRenameConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      api.conversations.rename(id, title),
    onMutate: ({ id, title }) =>
      patchConversations(qc, (list) => list.map((c) => (c.id === id ? { ...c, title } : c))),
    onError: (_e, _v, undo) => undo?.(),
  });
}

export function usePinConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) =>
      api.conversations.pin(id, pinned),
    onMutate: ({ id, pinned }) =>
      patchConversations(qc, (list) =>
        list.map((c) =>
          c.id === id ? { ...c, pinnedAt: pinned ? new Date().toISOString() : null } : c,
        ),
      ),
    onError: (_e, _v, undo) => undo?.(),
  });
}

export function useDeleteConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.conversations.remove(id),
    onMutate: (id) => patchConversations(qc, (list) => list.filter((c) => c.id !== id)),
    onError: (_e, _id, undo) => undo?.(),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: keys.conversation(id), exact: true });
    },
  });
}

export function useUsage(days: number) {
  const { hasSession } = useAuth();
  return useQuery({
    queryKey: keys.usage(days),
    queryFn: () => api.usage(days),
    enabled: hasSession,
  });
}

/** Public: the model picker renders before anyone signs in. */
export function useModels() {
  return useQuery({ queryKey: keys.models, queryFn: api.models, staleTime: 10 * 60_000 });
}

/** The user's AI key settings and today's shared-key usage. */
export function useAiSettings() {
  const { hasSession } = useAuth();
  return useQuery({ queryKey: keys.aiSettings, queryFn: api.aiSettings.get, enabled: hasSession });
}

export function useSaveAiSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SaveAiSettingsInput) => api.aiSettings.save(body),
    onSuccess: (data) => qc.setQueryData<AiSettingsResponse>(keys.aiSettings, data),
  });
}

export function useRemoveAiSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.aiSettings.remove(),
    onSuccess: (data) => qc.setQueryData<AiSettingsResponse>(keys.aiSettings, data),
  });
}
