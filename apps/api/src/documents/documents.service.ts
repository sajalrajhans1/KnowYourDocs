import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type CreateDocumentBody,
  type DocumentDetail,
  type DocumentSummary,
  type ListDocumentsQuery,
  type UpdateDocumentBody,
} from '@kb/shared';
import { type AuthContext } from '../auth/auth';
import { IngestionService } from '../ingestion/ingestion.service';
import { unwrap } from '../supabase/db';
import {
  DETAIL_COLUMNS,
  type DocumentRow,
  embeddingFingerprint,
  SUMMARY_COLUMNS,
  toDetail,
  toSummary,
} from './document.mapper';

const NOT_FOUND = 'Document not found';

@Injectable()
export class DocumentsService {
  constructor(private readonly ingestion: IngestionService) {}

  async list({ db }: AuthContext, query: ListDocumentsQuery): Promise<DocumentSummary[]> {
    let request = db
      .from('documents')
      .select(SUMMARY_COLUMNS)
      .order('updated_at', { ascending: false })
      .limit(500);

    if (query.tag) request = request.contains('tags', [query.tag]);
    if (query.q) {
      // Strip characters that are syntax in PostgREST's `or=(...)` filter.
      const term = query.q.replace(/[%,()*\\]/g, ' ').trim();
      if (term) request = request.or(`title.ilike.%${term}%,content.ilike.%${term}%`);
    }

    const rows = unwrap(await request);
    return (rows as DocumentRow[]).map(toSummary);
  }

  async get({ db }: AuthContext, id: string): Promise<DocumentDetail> {
    const row = unwrap(
      await db.from('documents').select(DETAIL_COLUMNS).eq('id', id).single(),
      NOT_FOUND,
    );
    return toDetail(row as DocumentRow);
  }

  async create(
    auth: AuthContext,
    body: CreateDocumentBody,
    source: DocumentRow['source'] = 'manual',
  ): Promise<DocumentDetail> {
    const contentHash = this.fingerprint(body.title, body.content);
    const row = unwrap(
      await auth.db
        .from('documents')
        .insert({
          user_id: auth.userId,
          title: body.title,
          content: body.content,
          tags: body.tags,
          source,
          content_hash: contentHash,
          ingestion_status: 'pending',
        })
        .select(DETAIL_COLUMNS)
        .single(),
    );
    this.ingestion.enqueue(auth.db, { documentId: row.id as string, contentHash });
    return toDetail(row as DocumentRow);
  }

  async update(auth: AuthContext, id: string, body: UpdateDocumentBody): Promise<DocumentDetail> {
    const current = unwrap(
      await auth.db.from('documents').select('title, content, content_hash').eq('id', id).single(),
      NOT_FOUND,
    );
    const title = body.title ?? (current.title as string);
    const content = body.content ?? (current.content as string);
    const contentHash = this.fingerprint(title, content);
    const needsReindex = contentHash !== current.content_hash;

    const row = unwrap(
      await auth.db
        .from('documents')
        .update({
          ...body,
          ...(needsReindex && {
            content_hash: contentHash,
            ingestion_status: 'pending',
            ingestion_error: null,
          }),
        })
        .eq('id', id)
        .select(DETAIL_COLUMNS)
        .single(),
      NOT_FOUND,
    );

    if (needsReindex) this.ingestion.enqueue(auth.db, { documentId: id, contentHash });
    return toDetail(row as DocumentRow);
  }

  async remove({ db }: AuthContext, id: string): Promise<void> {
    unwrap(await db.from('documents').delete().eq('id', id).select('id').single(), NOT_FOUND);
  }

  /**
   * Re-embeds one document, or (no id) every document that is failed or was
   * embedded with a different model — the migration path after switching
   * embedding providers.
   */
  async reindex(auth: AuthContext, id?: string): Promise<{ queued: number }> {
    let request = auth.db
      .from('documents')
      .select('id, title, content, embedding_model, ingestion_status');
    if (id) request = request.eq('id', id);
    const rows = unwrap(await request) as Pick<
      DocumentRow,
      'id' | 'title' | 'content' | 'embedding_model' | 'ingestion_status'
    >[];
    if (id && rows.length === 0) throw new NotFoundException(NOT_FOUND);

    const targets = id
      ? rows
      : rows.filter(
          (r) =>
            r.ingestion_status === 'failed' ||
            r.embedding_model !== this.ingestion.embeddingModelId,
        );

    for (const row of targets) {
      // Salt with the time so even an unchanged document gets a fresh job id.
      const contentHash = this.fingerprint(row.title, row.content, Date.now().toString());
      unwrap(
        await auth.db
          .from('documents')
          .update({ content_hash: contentHash, ingestion_status: 'pending', ingestion_error: null })
          .eq('id', row.id)
          .select('id')
          .single(),
      );
      this.ingestion.enqueue(auth.db, { documentId: row.id, contentHash });
    }
    return { queued: targets.length };
  }

  private fingerprint(title: string, content: string, salt = ''): string {
    return embeddingFingerprint(title, content, this.ingestion.embeddingModelId + salt);
  }
}
