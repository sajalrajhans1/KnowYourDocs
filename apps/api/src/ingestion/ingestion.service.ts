import { Inject, Injectable, Logger } from '@nestjs/common';
import { type EmbeddingModel, isAiError } from '@kb/ai';
import { chunkDocument, toEmbeddingText } from '@kb/rag';
import { type SupabaseClient } from '@supabase/supabase-js';
import { EMBEDDING_MODEL } from '../ai/ai.module';
import { Semaphore } from '../common/semaphore';
import { AppConfig } from '../config/app-config.service';

interface IngestionJob {
  documentId: string;
  /** Fingerprint the job was scheduled for; the DB rejects the write if it moved on. */
  contentHash: string;
}

/**
 * Chunk -> embed -> store, off the request path.
 *
 * Jobs run in-process behind a semaphore (bounded concurrency protects the
 * provider's rate limit). Status lives on the document row (pending ->
 * processing -> ready | failed), so the UI can show progress and offer a retry.
 *
 * Production upgrade path: swap `enqueue` for a durable queue (Supabase Queues /
 * pg-boss / Inngest) so jobs survive restarts; `process` stays the same.
 */
@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);
  private readonly semaphore: Semaphore;

  constructor(
    @Inject(EMBEDDING_MODEL) private readonly embedding: EmbeddingModel,
    config: AppConfig,
  ) {
    this.semaphore = new Semaphore(config.get('INGESTION_CONCURRENCY'));
  }

  get embeddingModelId(): string {
    return this.embedding.info.id;
  }

  /** Fire-and-forget. `db` is the user's RLS-scoped client, so the job can only touch their rows. */
  enqueue(db: SupabaseClient, job: IngestionJob): void {
    void this.semaphore
      .run(() => this.process(db, job))
      .catch((error: unknown) =>
        this.logger.error(`Ingestion crashed for ${job.documentId}`, error),
      );
  }

  private async process(
    db: SupabaseClient,
    { documentId, contentHash }: IngestionJob,
  ): Promise<void> {
    const started = Date.now();

    const { data: doc, error } = await db
      .from('documents')
      .update({ ingestion_status: 'processing', ingestion_error: null })
      .eq('id', documentId)
      .eq('content_hash', contentHash)
      .select('id, title, content')
      .maybeSingle();

    if (error) throw error;
    if (!doc) {
      this.logger.debug(`Skipping stale job for ${documentId}`);
      return;
    }

    try {
      const chunks = chunkDocument(doc.content as string);
      const vectors = await this.embedding.embedDocuments(
        chunks.map((chunk) => toEmbeddingText(doc.title as string, chunk)),
      );

      const { data: written, error: rpcError } = await db.rpc('replace_document_chunks', {
        p_document_id: documentId,
        p_content_hash: contentHash,
        p_embedding_model: this.embedding.info.id,
        p_chunks: chunks.map((chunk, i) => ({
          chunk_index: chunk.index,
          content: chunk.content,
          token_count: chunk.tokenCount,
          metadata: { headings: chunk.headings },
          embedding: vectors[i],
        })),
      });
      if (rpcError) throw rpcError;

      this.logger.log(
        written
          ? `Indexed ${documentId}: ${chunks.length} chunks in ${Date.now() - started}ms`
          : `Discarded stale result for ${documentId} (document changed while indexing)`,
      );
    } catch (err) {
      const message = isAiError(err)
        ? `Embedding failed (${err.kind}): ${err.message}`
        : err instanceof Error
          ? err.message
          : 'Unknown ingestion error';
      this.logger.warn(`Ingestion failed for ${documentId}: ${message}`);
      await db
        .from('documents')
        .update({ ingestion_status: 'failed', ingestion_error: message.slice(0, 500) })
        .eq('id', documentId)
        .eq('content_hash', contentHash);
    }
  }
}
