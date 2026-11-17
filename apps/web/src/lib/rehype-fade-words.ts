/**
 * Rehype plugin for streaming answers: wraps each word of prose in
 * <span class="fade-word">, which fades in via CSS when it first mounts.
 *
 * Words keep their position as text is appended, so React reuses the spans
 * already on screen and only the new ones animate. Code, links (citation
 * chips) and pre blocks are left untouched. Used only while a message is
 * streaming; finished messages render plain text.
 *
 * Minimal local HAST types keep this dependency-free.
 */
interface HastText {
  type: 'text';
  value: string;
}
interface HastElement {
  type: 'element';
  tagName: string;
  properties?: Record<string, unknown>;
  children: HastNode[];
}
interface HastRoot {
  type: 'root';
  children: HastNode[];
}
type HastNode = HastText | HastElement | HastRoot | { type: string; children?: HastNode[] };

const SKIP = new Set(['code', 'pre', 'a', 'svg']);

function splitWords(text: HastText): HastNode[] {
  return text.value
    .split(/(\s+)/)
    .filter((part) => part !== '')
    .map((part) =>
      /^\s+$/.test(part)
        ? ({ type: 'text', value: part } as HastText)
        : ({
            type: 'element',
            tagName: 'span',
            properties: { className: ['fade-word'] },
            children: [{ type: 'text', value: part }],
          } as HastElement),
    );
}

function transform(node: HastNode) {
  if (!('children' in node) || !node.children) return;
  if (node.type === 'element' && SKIP.has((node as HastElement).tagName)) return;
  node.children = node.children.flatMap((child) =>
    child.type === 'text' ? splitWords(child as HastText) : (transform(child), [child]),
  );
}

export function rehypeFadeWords() {
  return (tree: HastRoot) => transform(tree);
}
