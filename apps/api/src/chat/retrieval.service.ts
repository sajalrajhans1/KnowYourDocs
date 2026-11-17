import { Inject, Injectable } from '@nestjs/common';
import { type EmbeddingModel } from '@kb/ai';
import { type Citation } from '@kb/shared';
import { type AuthContext } from '../auth/auth';
import { EMBEDDING_MODEL } from '../ai/ai.module';
import { AppConfig } from '../config/app-config.service';
import { unwrap } from '../supabase/db';

interface HybridSearchRow {
  chunk_id: string;
  document_id: string;
  document_title: string;
  content: string;
  chunk_index: number;
  metadata: { headings?: string[] } | null;
  similarity: number;
  score: number;
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  heading: string | null;
  content: string;
  similarity: number;
}

@Injectable()
export class RetrievalService {
  constructor(
    @Inject(EMBEDDING_MODEL) private readonly embedding: EmbeddingModel,
    private readonly config: AppConfig,
  ) {}

  /** Hybrid (vector + keyword, RRF-fused) search over the caller's chunks. */
  async retrieve(
    { db }: AuthContext,
    query: string,
    options: { documentIds?: string[]; signal?: AbortSignal } = {},
  ): Promise<RetrievedChunk[]> {
    const queryEmbedding = await this.embedding.embedQuery(query, options.signal);

    const rows = unwrap(
      await db.rpc('hybrid_search', {
        query_text: query,
        query_embedding: JSON.stringify(queryEmbedding),
        match_count: this.config.get('RAG_MATCH_COUNT'),
        filter_document_ids: options.documentIds?.length ? options.documentIds : null,
      }),
    ) as HybridSearchRow[];

    const minSimilarity = this.config.get('RAG_MIN_SIMILARITY');
    return rows
      .filter((r) => r.similarity >= minSimilarity)
      .map((r) => ({
        chunkId: r.chunk_id,
        documentId: r.document_id,
        documentTitle: r.document_title,
        heading: r.metadata?.headings?.length ? r.metadata.headings.join(' > ') : null,
        content: r.content,
        similarity: r.similarity,
      }));
  }
}

export function toCitations(chunks: RetrievedChunk[]): Citation[] {
  return chunks.map((c, i) => ({
    index: i + 1,
    chunkId: c.chunkId,
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    heading: c.heading,
    snippet: c.content.length > 700 ? `${c.content.slice(0, 700)}…` : c.content,
    similarity: Math.round(c.similarity * 1000) / 1000,
  }));
}
