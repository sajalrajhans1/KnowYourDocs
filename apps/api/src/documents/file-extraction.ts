import { hasAllowedExtension } from '@kb/shared';

/**
 * Turning uploaded files into document text. Pure functions (plus the PDF
 * parser), so they're unit-tested without Nest, HTTP or a database.
 */

export type FileKind = 'pdf' | 'text';

export class ExtractionError extends Error {
  constructor(
    readonly code: 'unsupported_file' | 'unreadable_file' | 'no_text',
    message: string,
  ) {
    super(message);
  }
}

const PDF_MAGIC = '%PDF-';

/**
 * Decides what a file is from its *content* first (PDF magic bytes), then its
 * extension. The browser-supplied MIME type is ignored: it's easy to spoof and
 * often wrong for .md files.
 */
export function detectFileKind(filename: string, bytes: Uint8Array): FileKind | null {
  const head = Buffer.from(bytes.subarray(0, 1024)).toString('latin1');
  const named = filename.toLowerCase();
  // The spec allows a little junk before the signature, but only trust that for .pdf names.
  if (head.startsWith(PDF_MAGIC) || (named.endsWith('.pdf') && head.includes(PDF_MAGIC))) {
    return 'pdf';
  }
  if (!hasAllowedExtension(filename) || filename.toLowerCase().endsWith('.pdf')) return null;
  return isProbablyText(bytes) ? 'text' : null;
}

/** Valid UTF-8 with no NUL bytes: good enough to tell text from binary. */
function isProbablyText(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

export async function extractText(kind: FileKind, bytes: Uint8Array): Promise<string> {
  const raw = kind === 'pdf' ? await extractPdf(bytes) : decodeText(bytes);
  const text = cleanText(raw);
  if (!text) {
    throw new ExtractionError(
      'no_text',
      kind === 'pdf'
        ? 'This PDF has no selectable text (it may be a scanned image). OCR isn’t supported yet.'
        : 'This file is empty.',
    );
  }
  return text;
}

function decodeText(bytes: Uint8Array): string {
  // Strip a UTF-8 byte-order mark if present.
  // TextDecoder drops a leading byte-order mark by default.
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * PDF -> text with pdf.js (via unpdf: pure JS, no native dependencies).
 * Multi-page documents get a "## Page n" heading per page, so the chunker never
 * mixes pages and citations can say which page an answer came from.
 */
async function extractPdf(bytes: Uint8Array): Promise<string> {
  // unpdf is ESM-only; a native dynamic import works from this CommonJS app.
  const { getDocumentProxy, extractText: extractPages } = await import('unpdf');
  let pages: string[];
  try {
    // pdf.js takes ownership of the buffer it is given, so pass a copy.
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    ({ text: pages } = await extractPages(pdf, { mergePages: false }));
  } catch (error) {
    throw toExtractionError(error);
  }

  const cleaned = pages.map((page) => joinWrappedLines(page)).map((p) => p.trim());
  if (cleaned.filter(Boolean).length <= 1) return cleaned.join('\n\n');
  return cleaned
    .map((page, i) => (page ? `## Page ${i + 1}\n\n${page}` : ''))
    .filter(Boolean)
    .join('\n\n');
}

/**
 * PDFs hard-wrap every visual line. Re-join lines inside a paragraph so chunks
 * hold whole sentences: a line that doesn't end a sentence, followed by one that
 * starts in lower case, is the same sentence. Hyphenated breaks are mended.
 */
export function joinWrappedLines(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/(\w)-\n(\p{Ll})/gu, '$1$2')
    .replace(/([^\n.!?:;])\n(?=\p{Ll})/gu, '$1 ');
}

/** Normalises whitespace and strips control characters, keeping paragraph breaks. */
export function cleanText(text: string): string {
  return (
    text
      .replace(/\r\n?/g, '\n')
      // Control characters (except tab/newline) break chunking and prompts.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/** "q3_marketing-plan.final.pdf" -> "q3 marketing plan.final" (max 300 chars). */
export function titleFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '');
  const title = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (title || 'Untitled upload').slice(0, 300);
}

/** pdf.js signals problems with the *file* through these error names. */
const PDF_FILE_ERRORS = new Set([
  'InvalidPDFException',
  'MissingPDFException',
  'UnexpectedResponseException',
  'FormatError',
]);

/**
 * Only genuine file problems become user-facing messages; anything else (a bug,
 * a missing runtime feature) is re-thrown so it surfaces as a logged 500
 * instead of a misleading "your PDF is broken".
 */
function toExtractionError(error: unknown): unknown {
  const name = error instanceof Error ? error.name : '';
  if (name === 'PasswordException') {
    return new ExtractionError(
      'unreadable_file',
      'This PDF is password-protected. Remove the password and upload it again.',
    );
  }
  if (PDF_FILE_ERRORS.has(name)) {
    return new ExtractionError('unreadable_file', 'This PDF couldn’t be read. It may be damaged.');
  }
  return error;
}
