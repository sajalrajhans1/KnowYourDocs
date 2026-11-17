import { createHash } from 'node:crypto';
import { type DocumentDetail, type DocumentSummary, type IngestionStatus } from '@kb/shared';

/** Columns as stored in Postgres (snake_case). */
export interface DocumentRow {
  id: string;
  user_id: string;
  title: string;
  content: string;
  excerpt: string;
  tags: string[];
  source: 'manual' | 'upload';
  content_hash: string | null;
  ingestion_status: IngestionStatus;
  ingestion_error: string | null;
  embedding_model: string | null;
  indexed_at: string | null;
  created_at: string;
  updated_at: string;
  document_chunks?: { count: number }[];
}

export const SUMMARY_COLUMNS =
  'id, title, excerpt, tags, source, ingestion_status, ingestion_error, created_at, updated_at';
export const DETAIL_COLUMNS = `${SUMMARY_COLUMNS}, content, embedding_model, indexed_at, document_chunks(count)`;

export function toSummary(
  row: Omit<DocumentRow, 'content' | 'user_id' | 'content_hash'>,
): DocumentSummary {
  return {
    id: row.id,
    title: row.title,
    tags: row.tags,
    source: row.source,
    ingestionStatus: row.ingestion_status,
    ingestionError: row.ingestion_error,
    excerpt: row.excerpt,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toDetail(row: DocumentRow): DocumentDetail {
  return {
    ...toSummary(row),
    content: row.content,
    chunkCount: row.document_chunks?.[0]?.count ?? 0,
    embeddingModel: row.embedding_model,
    indexedAt: row.indexed_at,
  };
}

/**
 * Fingerprint of everything that goes into the embeddings. The title is part of
 * each chunk's embedded text, so a title change re-indexes; a tag change doesn't.
 */
export function embeddingFingerprint(
  title: string,
  content: string,
  embeddingModelId: string,
): string {
  return createHash('sha256').update(`${embeddingModelId}\n${title}\n${content}`).digest('hex');
}
