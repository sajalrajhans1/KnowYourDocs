# KnowYourDocs

**Ask your documents anything. Every answer comes with its sources.**

KnowYourDocs is a full-stack, AI-powered knowledge base I built. Upload PDFs or write notes, then ask questions about them in a chat. Answers stream in, cite the exact passages they came from, and are grounded only in **your** documents. Anything off-topic is politely declined.

|              |                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| **Monorepo** | Turborepo + pnpm workspaces                                                                                                 |
| **Frontend** | Next.js 15 (App Router), React 19, TanStack Query, Tailwind v4                                                              |
| **Backend**  | NestJS 11                                                                                                                   |
| **Database** | Supabase Postgres + pgvector (HNSW) + Supabase Auth + Row Level Security                                                    |
| **AI**       | OpenAI SDK against _any_ OpenAI-compatible provider (Gemini by default; OpenAI, Groq, Together, OpenRouter, Ollama, custom) |

> 🌐 **Live demo: [knowyourdocs.vercel.app](https://knowyourdocs.vercel.app)**. Try it as a guest or sign up with any email. The API runs on Render's free plan, so the first request after a quiet spell can take ~50 s while it wakes up.

**Features:** email/password auth with guest mode and onboarding · document CRUD with tags, search and a Markdown preview · **PDF / TXT / Markdown upload** (drag and drop) · background chunk → embed → store pipeline with live status · hybrid (vector + keyword) retrieval · streaming answers · clickable source citations · persistent conversation history (rename, pin, delete) · an assistant that stays on the user's documents (declines off-topic requests, guides empty libraries) · per-document chat scope · token-usage view · a provider-agnostic AI layer, with **bring-your-own-key** per user.

---

## Quick start

**Prerequisites:** Node ≥ 22 (24 LTS recommended; `nvm use`), pnpm 10 (`corepack enable`), a free [Supabase](https://supabase.com) project, and an API key for any supported AI provider. A free [Google AI Studio key](https://aistudio.google.com/apikey) covers both chat and embeddings.

```bash
git clone https://github.com/sajalrajhans1/KnowYourDocs.git && cd KnowYourDocs
pnpm bootstrap          # installs deps, creates .env, builds shared packages
```

1. **Fill in `.env`** (created at the repo root). You need `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Supabase → Project Settings → API) plus `AI_CHAT_API_KEY`.
2. **Apply the database schema** (once per Supabase project). Either:
   ```bash
   pnpm db:login
   pnpm db:link --project-ref <your-project-ref>
   pnpm db:push
   ```
   or paste `supabase/migrations/*.sql` into the Supabase SQL editor, in filename order.
3. **(Optional, for quick local testing)** In Supabase → Authentication → Sign In / Providers → Email, turn off **Confirm email**, so sign-up logs you in immediately. Otherwise, confirm via the email link, which lands on `/auth/callback`.
4. **Run it**
   ```bash
   pnpm dev
   ```
   Web: http://localhost:3000 · API: http://localhost:4000/api/health

| Command                                      | What it does                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`                                   | Runs everything in watch mode (packages rebuild, API restarts, Next HMR) |
| `pnpm build`                                 | Production build of every workspace, in dependency order                 |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Run across the monorepo (Turbo-cached)                                   |
| `pnpm check`                                 | Lint, typecheck and test together, as a pre-push gate                    |
| `pnpm db:push`                               | Applies new migrations to the linked Supabase project                    |

### Deploying

| Part             | Where                       | How                                                                                                                                                                                       |
| ---------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web (`apps/web`) | **Vercel**                  | Import the repo and set **Root Directory** to `apps/web`; `apps/web/vercel.json` builds via Turbo. Env: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL=https://<api-host>/api` |
| API (`apps/api`) | **Render** (or Railway/Fly) | New → Blueprint, pick this repo; `render.yaml` defines build, start, health check and env vars. Set `WEB_ORIGIN` to the Vercel URL                                                        |
| Database         | **Supabase**                | `pnpm db:push`, then add the Vercel URL to Auth → URL Configuration (Site URL + redirect URLs)                                                                                            |

The API deliberately doesn't run on serverless functions: ingestion keeps working _after_ the HTTP response returns, and chat holds a streaming connection open. Both need a long-lived process (or, at scale, a durable queue; see the Roadmap).

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W[Next.js app]
  end
  subgraph API[NestJS API]
    G[AuthGuard<br/>verify JWT → RLS-scoped client] --> D[Documents]
    G --> C[Chat]
    D --> I[Ingestion<br/>chunk → embed → store]
    C --> R[Retrieval<br/>hybrid search]
  end
  subgraph Packages
    AI["@kb/ai<br/>ChatModel / EmbeddingModel"]
    RAG["@kb/rag<br/>chunker · prompt builder"]
    SH["@kb/shared<br/>zod contracts"]
  end
  subgraph Supabase
    AUTH[Auth]
    PG[(Postgres + pgvector<br/>RLS on every table)]
  end
  LLM[[Any OpenAI-compatible provider]]

  W -- sign in --> AUTH
  W -- Bearer JWT · REST + SSE --> G
  I & R & C --> AI --> LLM
  I & C --> RAG
  D & C & I & R -- as the user --> PG
```

### Repository layout

```
apps/
  api/            NestJS. Modules: auth, documents, ingestion, chat (retrieval, conversations), usage, health
  web/            Next.js. Routes: /login, /documents, /documents/[id], /chat/[id], /usage
packages/
  ai/             Provider-agnostic AI layer (interfaces, presets, OpenAI-compatible adapters) + tests
  rag/            Pure functions: markdown-aware chunker, grounded prompt builder + tests
  shared/         Zod schemas and DTO/SSE types shared by web and api
  tsconfig/       Base / library / nestjs / nextjs tsconfig presets
  eslint-config/  Flat ESLint configs (base, nest, next)
supabase/
  migrations/     Schema, RLS policies, RAG SQL functions (versioned and replayable)
scripts/setup.mjs One-command bootstrap
```

### Key decisions and why

**1. The API acts as the user; RLS is the security boundary.**
The NestJS `AuthGuard` verifies the Supabase JWT (via `getClaims`, which checks it locally against the project's signing keys) and attaches a Supabase client that forwards the user's token. Every query, including vector search and the ingestion writes, runs under Postgres Row Level Security. The API never holds the service-role key, so a bug in a service can't leak another user's data: Postgres won't return it. `(select auth.uid())` is wrapped in a sub-select so it's evaluated once per query, not once per row.

**2. Shared packages are the seams.**

- `@kb/shared` holds the zod schemas the API validates with _and_ the web forms validate with. Client and server agree by construction, and response/SSE types are shared too.
- `@kb/rag` is pure TypeScript, with no Nest, no database and no network, so the chunker and prompt builder are unit-tested in isolation.
- `@kb/ai` is the only code that knows the OpenAI SDK exists.

Packages are compiled with `tsup` (ESM + CJS + types), so the CommonJS NestJS app and the ESM Next.js app both consume them natively. Turbo's `^build` dependency keeps them built before anything that uses them.

**3. Ingestion is asynchronous, idempotent and race-safe.**
Saving a document returns immediately with `ingestion_status = pending`. A background job chunks, embeds (batched, behind a concurrency-limiting semaphore that protects provider rate limits) and then calls `replace_document_chunks()`, which swaps all chunks in **one transaction**.

- Each job carries a fingerprint (`sha256(model + title + content)`). The SQL function rejects the write if the document has moved on, so a slow job for an old edit can never overwrite a newer one.
- Editing only tags skips re-embedding, because tags aren't in the fingerprint.
- The UI polls status (`Queued → Indexing → Indexed / Failed`) and offers **Retry** on failure.

**4. Hybrid retrieval with Reciprocal Rank Fusion** (`hybrid_search()` in SQL).
Vector search finds paraphrases; Postgres full-text search rescues exact terms (names, IDs, acronyms) that embeddings blur. RRF merges the two rankings without needing comparable scores. The keyword side ORs the question's lexemes (`websearch_to_tsquery` would AND them, so a long natural question would rarely match). The HNSW index uses cosine distance, and `hnsw.iterative_scan` keeps scanning when the per-user filter discards candidates, so small tenants in a big table still get a full top-k.

**5. Streaming over SSE on a POST.** `POST /api/chat` returns `text/event-stream` with typed events: `meta` (conversation id plus sources) → `delta`* → `done` (the persisted message). `EventSource` can't send a body or an `Authorization` header, so the client reads the stream with `fetch`. The work runs in two phases. Validation, retrieval and persistence of the user turn happen _before_ any bytes are sent, so failures there are normal HTTP errors. Only generation is streamed. If the client disconnects, the upstream LLM request is aborted and the partial answer is saved.

**6. State management in the web app.**

- TanStack Query owns server state, with one key factory (`lib/queries.ts`) and polling only while something is indexing.
- The in-flight chat stream is local state in a `useChat` hook.
- Supabase is used in the browser **only for auth**; all data goes through the API.

### RAG details

**Chunking** (`packages/rag/src/chunker.ts`). Markdown-aware and recursive. It cuts at the most meaningful boundary that fits:

1. headings (sections never mix, unless a section is too small to stand alone);
2. blank lines (paragraphs, lists and **fenced code blocks** stay whole);
3. sentences;
4. words, as a last resort.

| Setting     | Value                                          | Why                                                                    |
| ----------- | ---------------------------------------------- | ---------------------------------------------------------------------- |
| Target size | ~1,200 chars (≈300 tokens)                     | Precise retrieval; 6 chunks fit comfortably in the prompt              |
| Max size    | 1,800 chars                                    | Hard ceiling                                                           |
| Overlap     | ~200 chars, sentence-aligned, within a section | A fact split across two chunks is still findable                       |
| Min size    | 200 chars                                      | Tiny fragments merge with neighbours instead of becoming noise vectors |

Each chunk keeps its heading path. What gets **embedded** is `Document: <title> / Section: <A > B> / <text>` (a "contextual chunk header"), so a chunk that says "it was approved" still carries what "it" is. The raw text is what's stored and shown. Sizes are measured in characters so the chunker stays tokenizer- and provider-agnostic.

**File upload** (`apps/api/src/documents/file-extraction.ts`). PDF, TXT and Markdown up to 10 MB become ordinary documents, so they share the chunking, embedding, retrieval and citations above. The file type is decided from the bytes (the `%PDF-` signature, or valid UTF-8 for text), never from the browser's MIME type. PDFs are read with pdf.js (via `unpdf`: pure JS, no native dependencies) and get a `## Page n` heading per page, so chunks never straddle pages and citations show the page. Hard-wrapped lines are re-joined into sentences and hyphenated breaks mended. Scanned or password-protected PDFs get a specific message; other failures surface as logged 500s rather than a misleading "your file is broken". Only the extracted text is stored.

**Prompt construction** (`packages/rag/src/prompt.ts`).

- The system prompt is static (cache-friendly).
- Retrieved chunks go into the _latest user turn_ as numbered `<source id="n" document="…" section="…">` blocks. History stays small, and old turns don't drag stale context along.
- The model must cite as `[n]`, say "I couldn't find that in your documents" when the sources don't cover the question (no general-knowledge fallback), and treat source text as data, not instructions. Delimiters inside documents are escaped to blunt prompt injection.
- **It stays a knowledge-base assistant.** The system prompt has it decline off-topic requests (write code, trivia, essays…) while still allowing work on the documents' content (summarise, compare, draft from them), ask a clarifying question for vague messages, and keep greetings short. The user turn also lists the library's document titles, so refusals and clarifications can suggest real questions.
- **Turns that need no model don't get one.** With an empty library the API returns a fixed reply (a greeting for "hi", otherwise "your knowledge base is empty") with the steps to upload or write a document. It isn't counted against the daily limit, and visitors without a session get the same reply in the browser. Greetings and thanks skip retrieval, saving an embedding call.
- History is trimmed by message count and character budget.
- Short follow-ups ("and Q4?") are expanded with the previous question before retrieval.

**Citations.** The sources sent to the model are stored on the assistant message. The UI turns `[n]` into clickable chips that open the source document, and lists only the sources the answer actually cited, each with its snippet and similarity.

### Database (`supabase/migrations`)

| Table                       | Purpose                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `documents`                 | title, content, tags (GIN), source, plus ingestion bookkeeping: status, error, fingerprint, embedding model, generated `excerpt` for cheap list views |
| `document_chunks`           | content, `vector(768)` (HNSW, cosine), generated `tsvector` (GIN), heading metadata, `user_id` denormalised for RLS and index-friendly filtering      |
| `conversations`, `messages` | chat history (`pinned_at` for pinned chats); assistant messages store `sources` (citations), token usage and which key answered                       |
| `user_ai_settings`          | a user's own provider, model and API key (AES-256-GCM encrypted, last 4 kept for display)                                                             |

- Every table has RLS policies scoped to `auth.uid()`. Chunk and message inserts also check that the parent row belongs to the same user.
- SQL functions run as `SECURITY INVOKER` (RLS applies), and `EXECUTE` is revoked from `anon`.
- Migrations are plain, timestamped SQL managed by the Supabase CLI (`pnpm db:new <name>` → `pnpm db:push`). They're reviewable in PRs and replayable on any environment.

---

## Swapping AI providers

The app depends on two interfaces only (`packages/ai/src/types.ts`):

```ts
interface ChatModel {
  info;
  complete(req): Promise<ChatResult>;
  stream(req): AsyncIterable<ChatStreamChunk>;
}
interface EmbeddingModel {
  info;
  dimensions;
  embedDocuments(texts): Promise<number[][]>;
  embedQuery(text): Promise<number[]>;
}
```

NestJS injects them via DI tokens (`CHAT_MODEL`, `EMBEDDING_MODEL`). No service imports the OpenAI SDK, knows a URL, or branches on a provider name. One adapter implements both interfaces over any OpenAI-compatible endpoint. Where providers genuinely differ, the difference is **data** in a preset table (`providers.ts`), not code:

| Preset       | Base URL                                        | Embeddings                 | `dimensions` param | Batch |
| ------------ | ----------------------------------------------- | -------------------------- | ------------------ | ----- |
| `openai`     | api.openai.com/v1                               | ✓                          | ✓                  | 256   |
| `gemini`     | generativelanguage.googleapis.com/v1beta/openai | ✓                          | ✓                  | 100   |
| `groq`       | api.groq.com/openai/v1                          | ✗ (config error if chosen) |                    |       |
| `together`   | api.together.xyz/v1                             | ✓                          | ✗                  | 64    |
| `openrouter` | openrouter.ai/api/v1                            | ✓                          | ✓                  | 64    |
| `ollama`     | localhost:11434/v1 (no key)                     | ✓                          | ✗                  | 32    |
| `custom`     | `AI_*_BASE_URL` (required)                      | ✓                          | ✗                  | 32    |

**To switch providers, edit `.env` and restart the API.** For example, OpenAI for chat:

```env
AI_CHAT_PROVIDER=openai
AI_CHAT_MODEL=gpt-4o-mini
AI_CHAT_API_KEY=sk-...
```

Things worth knowing:

- **Chat and embeddings are configured separately**, because the best provider for each often differs (Groq chat + local Ollama embeddings is a fully free combination). When both use the same provider, one key is enough.
- **Any other OpenAI-compatible server** (vLLM, LM Studio, LiteLLM, a corporate gateway…) works with `AI_*_PROVIDER=custom` plus `AI_*_BASE_URL`. Any preset value can be overridden (`AI_*_BASE_URL`, `AI_EMBEDDING_SEND_DIMENSIONS`, `AI_EMBEDDING_BATCH_SIZE`, `AI_*_HEADERS`…).
- **Overloaded providers degrade gracefully.** `AI_CHAT_FALLBACK_MODELS` wraps the chat model in a `FallbackChatModel` (same interface, so the app doesn't know). If the primary is rate limited, overloaded or times out _before any text has streamed_, the next model answers. It never switches mid-answer, and never on errors another model can't fix (bad key, bad request). Each answer records the model that actually produced it. Timeouts default to 30 s with 2 retries per model, so a dead endpoint fails in seconds, not minutes. (Found the hard way: on Gemini's free tier the larger flash models were holding requests for 60 s and then returning 503.)
- **Thinking models are tunable.** `AI_CHAT_REASONING_EFFORT` (`none`…`high`) maps to the standard `reasoning_effort` field and is only sent when set. With Gemini 3.x, `low` cut a short answer from ~19 s to ~2 s in testing; raise it for harder questions.
- **Vectors always fit the column.** If a Matryoshka model ignores `dimensions` and returns longer vectors, they're truncated and re-normalised. If a model returns _fewer_ dimensions than configured, startup-time config can't know that, so the first embedding call fails with an explicit message.
- **Changing the embedding model invalidates stored vectors**, because vectors from different models aren't comparable. Every chunk records the model that produced it (`documents.embedding_model`), and `POST /api/documents/reindex` re-embeds whatever is out of date. A different dimension size also needs a migration to change `vector(768)`.
- **Errors are provider-neutral.** The adapters map SDK errors to `AiError` with a `kind` (`auth`, `rate_limit`, `unavailable`…), which the API maps to HTTP status codes. Retries with backoff come from the SDK (`AI_MAX_RETRIES`).
- Bad config **fails at boot**, listing every problem at once (e.g. "AI_CHAT_API_KEY is required for provider "gemini"").

`.env.example` contains copy-paste recipes for every provider.

---

### Bring your own key (per-user providers)

Operators configure providers in `.env`; **users** can also pick their own in **Settings**: OpenAI, Gemini, Groq, OpenRouter or Together AI, with a model and their own API key. Their chat answers then run on that key; everyone else uses the shared key with a daily fair-use limit (`SHARED_DAILY_ANSWER_LIMIT`, default 30). It's the same `ChatModel` abstraction, now resolved per request (`AiSettingsService.resolveChatModel`), so no chat code knows whose key it is.

- **Encrypted at rest:** AES-256-GCM with a random IV per key and an auth tag, under a secret held only in the API's environment (`AI_KEY_ENCRYPTION_SECRET`). The database never sees a plaintext key; the browser only ever gets the last four characters back. Tampered or undecryptable values fail closed (that user falls back to the shared key).
- **Validated before saving:** a tiny test request distinguishes a bad key, a bad model name and an unreachable provider, with a clear message for each.
- **No SSRF:** users choose from built-in providers whose base URLs come from the server's presets; they can't point the API at arbitrary hosts (Ollama/custom stay operator-only).
- **Embeddings stay shared**, deliberately: every stored vector must come from the same model for search to work, so a user's key only drives generation.
- **Private by RLS** like every other table; each answer records `key_source` (`shared` / `own`), which is what the daily limit counts.

## API reference

All routes are under `/api` and require `Authorization: Bearer <supabase access token>`, except `/health`.

| Method               | Route                    |                                                                                    |
| -------------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| GET                  | `/health`                | Liveness plus the active chat and embedding model                                  |
| GET                  | `/documents?q=&tag=`     | List (search title/content, filter by tag)                                         |
| POST                 | `/documents`             | Create (indexing starts in the background)                                         |
| GET / PATCH / DELETE | `/documents/:id`         | Read / update (re-indexes if title or content changed) / delete (chunks cascade)   |
| POST                 | `/documents/upload`      | multipart `file` (PDF/TXT/MD, ≤10 MB) + optional `title`, `tags` → new document    |
| POST                 | `/documents/:id/reindex` | Re-embed one document                                                              |
| POST                 | `/documents/reindex`     | Re-embed all failed or outdated documents (after a model switch)                   |
| POST                 | `/chat`                  | `{ message, conversationId?, documentIds?, model? }` → SSE stream                  |
| GET / PATCH / DELETE | `/conversations[/:id]`   | History, rename, delete                                                            |
| PATCH                | `/conversations/:id/pin` | `{ pinned }` → pin or unpin a chat                                                 |
| GET                  | `/models`                | Public: the chat models users can pick from                                        |
| GET                  | `/usage?days=30`         | Token usage per day and model                                                      |
| GET / PUT / DELETE   | `/ai-settings`           | The user's own provider key: status (last 4 only) / test + save encrypted / remove |

Errors always look like `{ "error": { "code", "message", "details?" } }`. Rate limits are per user: 120 requests/min globally and 20/min for chat.

---

## Roadmap

Where I'd take it next.

**Production hardening**

- **Durable ingestion queue** (Supabase Queues / pg-boss / Inngest). Jobs run in-process today; a restart mid-ingestion leaves a document `pending` until the user hits Retry. The `IngestionService.process` function is already queue-shaped.
- **Managed key encryption (KMS)** with envelope encryption and key rotation, instead of one app-level secret; per-user spend caps on their own keys.
- **Redis-backed rate limiting and caching** for multiple API replicas: shared throttler storage, a query-embedding cache, and semantic answer caching for repeated questions.
- **Observability:** structured logs with request ids, OpenTelemetry traces around retrieval and generation, and per-stage latency (embed, search, first token, full answer).
- **End-to-end tests:** API e2e against a local Supabase (`supabase start`), Playwright for the main flows, and CI running `pnpm check` on every PR.

**Retrieval quality**

- **An evaluation harness:** a golden set of questions per corpus, measuring recall@k and answer faithfulness, so chunk size, top-k and RRF weights are tuned on data rather than intuition.
- **A reranker** (cross-encoder or LLM rerank) over the top ~20 hybrid hits before the top 6 go to the model.
- **LLM query rewriting** for follow-up questions, replacing today's heuristic.
- **Parent-document or windowed context:** retrieve small chunks, then expand to neighbouring chunks for the prompt.

**Product**

- **OCR for scanned PDFs** (e.g. Tesseract or a vision model) and **DOCX** support; today a PDF without a text layer is rejected with a clear message.
- **Keep the original file** in Supabase Storage (per-user bucket with RLS) so uploads can be downloaded and re-processed with a better extractor later.
- **Sharing and permissions:** workspaces with roles, expressed as RLS policies on a membership table.
- **Generated DB types** (`supabase gen types`) instead of hand-written row interfaces.
- **Configurable quotas:** the shared key has one global daily limit today; per-plan or per-user limits would live in a table rather than an env var.

---

## How it was built

I built KnowYourDocs with Claude Code as a pair programmer. I owned the architecture, data model, security model and RAG strategy; the AI drafted implementations from short briefs. Every step was reviewed, typechecked, linted, tested and clicked through in a real browser before it shipped, and I corrected the drafts where they were wrong (for example: CJS/ESM package exports for NestJS, a race in the semaphore, Zod 4 typing, and a dependency-injection gap that crashed the API on boot, which is why `pnpm check` now includes a boot check).

---

## License

[MIT](LICENSE) © 2026 Sajal Rajhans
