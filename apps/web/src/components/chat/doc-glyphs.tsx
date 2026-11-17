/**
 * Small custom illustrations for the "add a document" menu: a page with a
 * folded corner, drawn to match the logo rather than a stock icon set.
 * Hovering the parent `.group` animates them (see `.glyph-*` in globals.css).
 */

const PAGE =
  'M9 4.5h12.5l6 6V31a2.5 2.5 0 0 1-2.5 2.5H9A2.5 2.5 0 0 1 6.5 31V7A2.5 2.5 0 0 1 9 4.5Z';
const FOLD = 'M21.5 4.5v4a2 2 0 0 0 2 2h4';

/** A page being written: lines of text and a blinking caret. */
export function WriteGlyph() {
  return (
    <svg viewBox="0 0 36 38" width="36" height="38" aria-hidden="true" className="glyph-write">
      <defs>
        <linearGradient id="kyd-glyph-page" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a40" />
          <stop offset="1" stopColor="#2a2a2f" />
        </linearGradient>
      </defs>
      <path d={PAGE} fill="url(#kyd-glyph-page)" stroke="#55555c" strokeWidth="1" />
      <path d={FOLD} fill="none" stroke="#55555c" strokeWidth="1" />
      <rect x="10.5" y="14" width="13" height="2" rx="1" fill="#8b8b93" />
      <rect x="10.5" y="19" width="15" height="2" rx="1" fill="#8b8b93" />
      <rect
        className="glyph-write-line"
        x="10.5"
        y="24"
        width="8"
        height="2"
        rx="1"
        fill="#4b8bf5"
      />
      <rect
        className="glyph-write-caret"
        x="19"
        y="22.5"
        width="1.6"
        height="5"
        rx="0.8"
        fill="#4b8bf5"
      />
    </svg>
  );
}

/** A file lifting off a tray: the upload. */
export function UploadGlyph() {
  return (
    <svg viewBox="0 0 36 38" width="36" height="38" aria-hidden="true" className="glyph-upload">
      <defs>
        <linearGradient id="kyd-glyph-file" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a40" />
          <stop offset="1" stopColor="#2a2a2f" />
        </linearGradient>
      </defs>
      <g className="glyph-upload-file">
        <path
          d="M11 3h9.5l5 5v15.5a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"
          fill="url(#kyd-glyph-file)"
          stroke="#55555c"
          strokeWidth="1"
        />
        <path d="M20.5 3v3a2 2 0 0 0 2 2h3" fill="none" stroke="#55555c" strokeWidth="1" />
        <rect x="11.5" y="11" width="6" height="3.5" rx="1" fill="#4b8bf5" />
        <rect x="11.5" y="17" width="10" height="1.6" rx="0.8" fill="#8b8b93" />
        <rect x="11.5" y="20.5" width="7" height="1.6" rx="0.8" fill="#8b8b93" />
      </g>
      <path
        d="M4.5 27v4.5A2.5 2.5 0 0 0 7 34h22a2.5 2.5 0 0 0 2.5-2.5V27"
        fill="none"
        stroke="#4b8bf5"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M13 29.5h10" stroke="#4b8bf5" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
    </svg>
  );
}

/** A small handbook: two stacked pages with a bookmark ribbon. */
export function SampleGlyph() {
  return (
    <svg viewBox="0 0 36 38" width="36" height="38" aria-hidden="true" className="glyph-sample">
      <defs>
        <linearGradient id="kyd-glyph-book" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a40" />
          <stop offset="1" stopColor="#2a2a2f" />
        </linearGradient>
      </defs>
      <rect
        className="glyph-sample-back"
        x="9"
        y="5"
        width="20"
        height="27"
        rx="2.5"
        fill="#26262b"
        stroke="#4a4a51"
        strokeWidth="1"
      />
      <g className="glyph-sample-front">
        <rect
          x="6.5"
          y="6.5"
          width="20"
          height="27"
          rx="2.5"
          fill="url(#kyd-glyph-book)"
          stroke="#55555c"
          strokeWidth="1"
        />
        <rect x="10" y="17" width="12" height="1.8" rx="0.9" fill="#8b8b93" />
        <rect x="10" y="21.5" width="10" height="1.8" rx="0.9" fill="#8b8b93" />
        <rect x="10" y="26" width="7" height="1.8" rx="0.9" fill="#8b8b93" />
        <path
          className="glyph-sample-ribbon"
          d="M18.5 6.5h4.5v8.5l-2.25-1.8-2.25 1.8Z"
          fill="#4b8bf5"
        />
      </g>
    </svg>
  );
}
