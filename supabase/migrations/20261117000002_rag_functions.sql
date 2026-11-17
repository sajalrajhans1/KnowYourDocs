-- =============================================================================
-- RAG functions. Both are SECURITY INVOKER (the default), so RLS still applies:
-- a user can only ever read or replace their own chunks.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- replace_document_chunks
--
-- Atomically swaps a document's chunks for a freshly embedded set.
-- The caller passes the content hash it embedded; if the document changed in
-- the meantime (a newer edit is being ingested) the write is rejected, so a
-- slow, stale ingestion job can never overwrite a newer one.
-- Returns true when the chunks were written.
-- -----------------------------------------------------------------------------
create or replace function public.replace_document_chunks(
  p_document_id     uuid,
  p_content_hash    text,
  p_embedding_model text,
  p_chunks          jsonb
)
returns boolean
language plpgsql
set search_path = public, extensions
as $$
declare
  v_doc public.documents%rowtype;
begin
  select * into v_doc from public.documents where id = p_document_id for update;

  if not found or v_doc.content_hash is distinct from p_content_hash then
    return false;
  end if;

  delete from public.document_chunks where document_id = p_document_id;

  insert into public.document_chunks
    (document_id, user_id, chunk_index, content, token_count, metadata, embedding)
  select
    p_document_id,
    v_doc.user_id,
    (c ->> 'chunk_index')::integer,
    c ->> 'content',
    (c ->> 'token_count')::integer,
    coalesce(c -> 'metadata', '{}'::jsonb),
    (c ->> 'embedding')::extensions.vector
  from jsonb_array_elements(p_chunks) as c;

  update public.documents
     set ingestion_status = 'ready',
         ingestion_error  = null,
         embedding_model  = p_embedding_model,
         indexed_at       = now()
   where id = p_document_id;

  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- hybrid_search
--
-- Reciprocal Rank Fusion of:
--   * semantic search  - cosine distance over the HNSW index
--   * keyword search   - Postgres full-text search, OR-ed lexemes so a long
--                        natural-language question still matches on its
--                        meaningful words (websearch_to_tsquery would AND them)
-- Vector search is great at paraphrases; keyword search rescues exact terms
-- (names, IDs, acronyms) that embeddings tend to blur. RRF needs no score
-- calibration between the two, only ranks.
--
-- hnsw.iterative_scan (pgvector >= 0.8) keeps scanning the index when the
-- user_id filter discards candidates, so a user with few chunks in a large
-- multi-tenant table still gets a full result set.
-- -----------------------------------------------------------------------------
create or replace function public.hybrid_search(
  query_text          text,
  query_embedding     extensions.vector(768),
  match_count         integer default 8,
  filter_document_ids uuid[]  default null,
  full_text_weight    float   default 1.0,
  semantic_weight     float   default 1.0,
  rrf_k               integer default 50
)
returns table (
  chunk_id       uuid,
  document_id    uuid,
  document_title text,
  content        text,
  chunk_index    integer,
  metadata       jsonb,
  similarity     float,
  score          float
)
language sql
stable
set search_path = public, extensions
set hnsw.iterative_scan = relaxed_order
as $$
  with
  params as (
    select
      least(greatest(match_count, 1), 30) as k,
      (select auth.uid()) as uid,
      (
        select to_tsquery('simple', string_agg(quote_literal(lexeme), ' | '))
        from unnest(to_tsvector('english', query_text))
      ) as tsq
  ),
  semantic as (
    select s.id, row_number() over (order by s.distance) as rank_ix
    from (
      select c.id, c.embedding <=> query_embedding as distance
      from document_chunks c, params p
      where c.user_id = p.uid
        and (filter_document_ids is null or c.document_id = any (filter_document_ids))
      order by c.embedding <=> query_embedding
      limit (select k * 2 from params)
    ) s
  ),
  full_text as (
    select c.id, row_number() over (order by ts_rank_cd(c.fts, p.tsq) desc) as rank_ix
    from document_chunks c, params p
    where p.tsq is not null
      and c.user_id = p.uid
      and c.fts @@ p.tsq
      and (filter_document_ids is null or c.document_id = any (filter_document_ids))
    order by rank_ix
    limit (select k * 2 from params)
  )
  select
    c.id,
    c.document_id,
    d.title,
    c.content,
    c.chunk_index,
    c.metadata,
    1 - (c.embedding <=> query_embedding) as similarity,
    coalesce(1.0 / (rrf_k + ft.rank_ix), 0.0) * full_text_weight
      + coalesce(1.0 / (rrf_k + s.rank_ix), 0.0) * semantic_weight as score
  from semantic s
  full outer join full_text ft on ft.id = s.id
  join document_chunks c on c.id = coalesce(s.id, ft.id)
  join documents d on d.id = c.document_id
  order by score desc
  limit (select k from params);
$$;

-- -----------------------------------------------------------------------------
-- usage_summary: token usage per day and model for the usage view.
-- -----------------------------------------------------------------------------
create or replace function public.usage_summary(p_days integer default 30)
returns table (
  day               date,
  model             text,
  messages          bigint,
  prompt_tokens     bigint,
  completion_tokens bigint
)
language sql
stable
set search_path = public
as $$
  select
    (m.created_at at time zone 'utc')::date as day,
    coalesce(m.model, 'unknown')            as model,
    count(*)                                as messages,
    coalesce(sum(m.prompt_tokens), 0)       as prompt_tokens,
    coalesce(sum(m.completion_tokens), 0)   as completion_tokens
  from messages m
  where m.role = 'assistant'
    and m.user_id = (select auth.uid())
    and m.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 365))
  group by 1, 2
  order by 1 desc, 2;
$$;

-- Only signed-in users may call these.
revoke execute on function public.replace_document_chunks(uuid, text, text, jsonb) from public, anon;
revoke execute on function public.hybrid_search(text, extensions.vector, integer, uuid[], float, float, integer) from public, anon;
revoke execute on function public.usage_summary(integer) from public, anon;
grant execute on function public.replace_document_chunks(uuid, text, text, jsonb) to authenticated;
grant execute on function public.hybrid_search(text, extensions.vector, integer, uuid[], float, float, integer) to authenticated;
grant execute on function public.usage_summary(integer) to authenticated;
