import { z } from 'zod';

export const DOCUMENT_LIMITS = {
  titleMax: 300,
  contentMax: 500_000,
  tagMax: 40,
  tagsMax: 20,
} as const;

const tagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(DOCUMENT_LIMITS.tagMax)
  .regex(/^[\p{L}\p{N} _-]+$/u, 'Tags may contain letters, numbers, spaces, - and _');

const tagsSchema = z
  .array(tagSchema)
  .max(DOCUMENT_LIMITS.tagsMax)
  .transform((tags) => [...new Set(tags)]);

export const createDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(DOCUMENT_LIMITS.titleMax),
  content: z.string().max(DOCUMENT_LIMITS.contentMax).default(''),
  tags: tagsSchema.default([]),
});
export type CreateDocumentInput = z.input<typeof createDocumentSchema>;
export type CreateDocumentBody = z.output<typeof createDocumentSchema>;

export const updateDocumentSchema = createDocumentSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update');
export type UpdateDocumentInput = z.input<typeof updateDocumentSchema>;
export type UpdateDocumentBody = z.output<typeof updateDocumentSchema>;

export const listDocumentsQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  tag: z.string().trim().toLowerCase().max(DOCUMENT_LIMITS.tagMax).optional(),
});
export type ListDocumentsQuery = z.output<typeof listDocumentsQuerySchema>;

export const INGESTION_STATUSES = ['pending', 'processing', 'ready', 'failed'] as const;
export type IngestionStatus = (typeof INGESTION_STATUSES)[number];

export type DocumentSource = 'manual' | 'upload';

/** Lightweight shape used in lists (no body). */
export interface DocumentSummary {
  id: string;
  title: string;
  tags: string[];
  source: DocumentSource;
  ingestionStatus: IngestionStatus;
  ingestionError: string | null;
  excerpt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  content: string;
  chunkCount: number;
  embeddingModel: string | null;
  indexedAt: string | null;
}
