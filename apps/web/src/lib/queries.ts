'use client';

import {
  type DocumentDetail,
  type CreateDocumentInput,
  type UpdateDocumentInput,
} from '@kb/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

/** Centralised query keys: one place to reason about cache invalidation. */
export const keys = {
  documents: ['documents'] as const,
  documentList: (params: { q?: string; tag?: string }) => ['documents', 'list', params] as const,
  document: (id: string) => ['documents', 'detail', id] as const,
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversations', id] as const,
  usage: (days: number) => ['usage', days] as const,
};

const isIndexing = (status?: string) => status === 'pending' || status === 'processing';

export function useDocuments(params: { q?: string; tag?: string }) {
  return useQuery({
    queryKey: keys.documentList(params),
    queryFn: () => api.documents.list(params),
    placeholderData: (previous) => previous,
    // Poll while anything is still being indexed, then stop.
    refetchInterval: (query) =>
      query.state.data?.some((d) => isIndexing(d.ingestionStatus)) ? 2000 : false,
  });
}

export function useDocument(id: string | undefined) {
  return useQuery({
    queryKey: keys.document(id ?? ''),
    queryFn: () => api.documents.get(id!),
    enabled: Boolean(id),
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
  return useQuery({ queryKey: keys.conversations, queryFn: api.conversations.list });
}

export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: keys.conversation(id ?? ''),
    queryFn: () => api.conversations.get(id!),
    enabled: Boolean(id),
    staleTime: Infinity, // the chat view owns updates for the open conversation
  });
}

export function useDeleteConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.conversations.remove(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: keys.conversation(id) });
      void qc.invalidateQueries({ queryKey: keys.conversations });
    },
  });
}

export function useUsage(days: number) {
  return useQuery({ queryKey: keys.usage(days), queryFn: () => api.usage(days) });
}
