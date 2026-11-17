import { describe, expect, it } from 'vitest';
import {
  cleanText,
  detectFileKind,
  ExtractionError,
  extractText,
  joinWrappedLines,
  titleFromFilename,
} from './file-extraction';

/** Builds a minimal, valid PDF with one text line per page (correct xref offsets). */
function makePdf(pages: string[]): Uint8Array {
  const objects: string[] = [];
  const pageIds = pages.map((_, i) => 4 + i * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((text, i) => {
    const pageId = pageIds[i]!;
    const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[pageId + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

const text = (s: string) => new TextEncoder().encode(s);

/** pdf.js needs Node 22+ (the project's minimum). Older runtimes skip the PDF cases. */
const pdfRuntime = 'Iterator' in globalThis;

describe('detectFileKind', () => {
  it('recognises PDFs by their signature, whatever the name says', () => {
    expect(detectFileKind('report.pdf', makePdf(['hi']))).toBe('pdf');
    expect(detectFileKind('renamed.bin', makePdf(['hi']))).toBe('pdf');
  });

  it('accepts UTF-8 text with a text extension', () => {
    expect(detectFileKind('notes.md', text('# Title\n\nHéllo'))).toBe('text');
    expect(detectFileKind('notes.TXT', text('plain'))).toBe('text');
  });

  it('rejects binaries, unknown extensions and fake PDFs', () => {
    expect(detectFileKind('image.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0]))).toBeNull();
    expect(detectFileKind('notes.txt', new Uint8Array([0x66, 0x00, 0x6f]))).toBeNull();
    expect(detectFileKind('script.js', text('alert(1)'))).toBeNull();
    expect(detectFileKind('fake.pdf', text('not really a pdf'))).toBeNull();
  });

  it('does not treat a text file that mentions the PDF signature as a PDF', () => {
    expect(detectFileKind('notes.txt', text('The header is %PDF-1.4 in every file.'))).toBe('text');
  });
});

describe('extractText', () => {
  it.skipIf(!pdfRuntime)('extracts a multi-page PDF with a heading per page', async () => {
    const result = await extractText('pdf', makePdf(['Launch is May 3', 'Budget is 180k']));
    expect(result).toBe('## Page 1\n\nLaunch is May 3\n\n## Page 2\n\nBudget is 180k');
  });

  it.skipIf(!pdfRuntime)('keeps a single-page PDF as plain text', async () => {
    expect(await extractText('pdf', makePdf(['Only page']))).toBe('Only page');
  });

  it.skipIf(!pdfRuntime)('explains a PDF with no text layer (e.g. a scan)', async () => {
    await expect(extractText('pdf', makePdf(['']))).rejects.toMatchObject({ code: 'no_text' });
  });

  it.skipIf(!pdfRuntime)('reports a damaged PDF as unreadable', async () => {
    const broken = text('%PDF-1.4\nthis is not a real pdf body');
    const error = await extractText('pdf', broken).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ExtractionError);
    expect((error as ExtractionError).code).toMatch(/unreadable_file|no_text/);
  });

  it('decodes text files and strips a BOM', async () => {
    expect(await extractText('text', text(String.fromCharCode(0xfeff) + 'Hello\r\nworld'))).toBe(
      'Hello\nworld',
    );
  });
});

describe('text clean-up', () => {
  it('re-joins hard-wrapped PDF lines and mends hyphenation', () => {
    expect(
      joinWrappedLines('The launch was moved\nbecause the sync en-\ngine failed.\nNext item'),
    ).toBe('The launch was moved because the sync engine failed.\nNext item');
  });

  it('collapses whitespace but keeps paragraphs', () => {
    expect(cleanText('a  b \n\n\n\nc\u0007')).toBe('a b\n\nc');
  });

  it('derives a readable title from the file name', () => {
    expect(titleFromFilename('q3_marketing-plan.pdf')).toBe('q3 marketing plan');
    expect(titleFromFilename('.pdf')).toBe('Untitled upload');
  });
});
