/**
 * Markdown-aware recursive chunker.
 *
 * Strategy (in order of preference for where to cut):
 *   1. Section boundaries (markdown headings) - a chunk never straddles two
 *      sections unless the first is too small to stand on its own.
 *   2. Block boundaries (blank lines) - paragraphs, lists and fenced code
 *      blocks are kept whole.
 *   3. Sentence boundaries - only for blocks larger than `maxChars`.
 *   4. Word boundaries - last resort for pathological "sentences".
 *
 * Each chunk remembers its heading path (e.g. ["Q3 plan", "Budget"]). That path
 * plus the document title is prepended when embedding ("contextual chunk
 * header"), so a chunk that just says "it was approved" still carries what "it"
 * refers to.
 *
 * Sizes are in characters (≈4 chars/token for English) to stay tokenizer- and
 * provider-agnostic. Defaults ≈ 300-token chunks with ≈50 tokens of overlap:
 * small enough that retrieval is precise and several chunks fit in the prompt,
 * large enough to hold a complete thought.
 */

export interface ChunkOptions {
  /** Preferred chunk size; a chunk is flushed once adding the next piece would exceed it. */
  targetChars: number;
  /** Hard ceiling; anything larger is split further. */
  maxChars: number;
  /** Trailing context repeated at the start of the next chunk in the same section. */
  overlapChars: number;
  /** Chunks smaller than this are merged with their neighbour. */
  minChars: number;
}

export const DEFAULT_CHUNK_OPTIONS: ChunkOptions = {
  targetChars: 1200,
  maxChars: 1800,
  overlapChars: 200,
  minChars: 200,
};

export interface Chunk {
  index: number;
  content: string;
  headings: string[];
  tokenCount: number;
}

interface Section {
  headings: string[];
  text: string;
}

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const FENCE_RE = /^\s*(```|~~~)/;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function chunkDocument(content: string, options: Partial<ChunkOptions> = {}): Chunk[] {
  const opts = { ...DEFAULT_CHUNK_OPTIONS, ...options };
  validateOptions(opts);

  const normalized = content.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const drafts: { content: string; headings: string[] }[] = [];
  let carry: { text: string; headings: string[] } | null = null;

  for (const section of splitSections(normalized)) {
    const pieces = splitBlocks(section.text).flatMap((block) =>
      block.length > opts.maxChars ? splitOversized(block, opts.maxChars) : [block],
    );

    let headings = section.headings;
    let buffer = '';
    if (carry) {
      // A too-small previous section is folded into this one.
      buffer = carry.text;
      headings = carry.headings;
      carry = null;
    }

    for (const piece of pieces) {
      if (buffer && buffer.length + 2 + piece.length > opts.targetChars) {
        drafts.push({ content: buffer, headings });
        const overlap = tail(buffer, opts.overlapChars);
        buffer = overlap && overlap.length + 2 + piece.length <= opts.maxChars ? overlap : '';
        headings = section.headings;
      }
      buffer = buffer ? `${buffer}\n\n${piece}` : piece;
    }

    if (buffer.length < opts.minChars) carry = { text: buffer, headings };
    else drafts.push({ content: buffer, headings });
  }

  if (carry?.text) {
    const last = drafts.at(-1);
    if (last && last.content.length + 2 + carry.text.length <= opts.maxChars) {
      last.content = `${last.content}\n\n${carry.text}`;
    } else {
      drafts.push({ content: carry.text, headings: carry.headings });
    }
  }

  return drafts.map((d, index) => ({
    index,
    content: d.content,
    headings: d.headings,
    tokenCount: estimateTokens(d.content),
  }));
}

/** Text that is actually embedded: title + heading path give each chunk standalone context. */
export function toEmbeddingText(documentTitle: string, chunk: Pick<Chunk, 'content' | 'headings'>) {
  const header = [`Document: ${documentTitle}`];
  if (chunk.headings.length) header.push(`Section: ${chunk.headings.join(' > ')}`);
  return `${header.join('\n')}\n\n${chunk.content}`;
}

function validateOptions(o: ChunkOptions) {
  if (!(
    o.minChars < o.targetChars &&
    o.targetChars <= o.maxChars &&
    o.overlapChars < o.targetChars
  )) {
    throw new Error(
      'Invalid chunk options: require minChars < targetChars <= maxChars and overlapChars < targetChars',
    );
  }
}

/** Splits on markdown headings (ignoring `#` inside code fences), tracking the heading path. */
function splitSections(text: string): Section[] {
  const sections: Section[] = [];
  const stack: { level: number; title: string }[] = [];
  let lines: string[] = [];
  let inFence = false;

  const flush = () => {
    const body = lines.join('\n').trim();
    if (body) sections.push({ headings: stack.map((h) => h.title), text: body });
    lines = [];
  };

  for (const line of text.split('\n')) {
    if (FENCE_RE.test(line)) inFence = !inFence;
    const match = !inFence ? HEADING_RE.exec(line) : null;
    if (match) {
      flush();
      const level = match[1]!.length;
      while (stack.length && stack.at(-1)!.level >= level) stack.pop();
      stack.push({ level, title: match[2]! });
    }
    lines.push(line);
  }
  flush();
  return sections;
}

/** Splits on blank lines, keeping fenced code blocks intact. */
function splitBlocks(text: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;

  for (const line of text.split('\n')) {
    if (FENCE_RE.test(line)) inFence = !inFence;
    if (!inFence && line.trim() === '') {
      if (current.length) blocks.push(current.join('\n'));
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length) blocks.push(current.join('\n'));
  return blocks;
}

/** Breaks an oversized block into ≤ maxChars pieces at sentence, then word, boundaries. */
function splitOversized(block: string, maxChars: number): string[] {
  const units = block
    .split(/(?<=[.!?])\s+|\n+/)
    .flatMap((s) => (s.length > maxChars ? hardSplit(s, maxChars) : [s]))
    .filter(Boolean);

  const pieces: string[] = [];
  let current = '';
  for (const unit of units) {
    if (current && current.length + 1 + unit.length > maxChars) {
      pieces.push(current);
      current = unit;
    } else {
      current = current ? `${current} ${unit}` : unit;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

function hardSplit(text: string, maxChars: number): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > maxChars) {
    const cut = rest.lastIndexOf(' ', maxChars);
    const at = cut > maxChars / 2 ? cut : maxChars;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Last ≤ n chars of `text`, starting at a sentence (or else word) boundary. */
function tail(text: string, n: number): string {
  if (n <= 0) return '';
  if (text.length <= n) return text;
  const window = text.slice(-n);
  const sentence = window.search(/(?<=[.!?])\s+\S/);
  if (sentence >= 0) return window.slice(sentence).trim();
  const space = window.indexOf(' ');
  return (space >= 0 ? window.slice(space) : window).trim();
}
