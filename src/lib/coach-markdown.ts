/**
 * The tiny slice of Markdown the coach actually writes: paragraphs, `-`/`*`/`•`
 * and numbered list lines, **bold** (tolerating spaces and CJK punctuation just
 * inside the markers) and `code`. Anything left unmatched — a dangling `**`
 * mid-typing, a stray marker — is dropped rather than shown as raw syntax.
 */

export type InlineToken = { kind: "text" | "strong" | "code"; text: string };
export type CoachBlock =
  | { kind: "p"; lines: string[] }
  | { kind: "ul" | "ol"; items: string[] };

// Half- and full-width asterisks, with optional (incl. ideographic) spaces just inside the markers.
const BOLD = /(?:\*\*|＊＊)[ \t　]*([^\n]*?\S)[ \t　]*(?:\*\*|＊＊)/g;
const INLINE = /(?:\*\*|＊＊)[ \t　]*[^\n]*?\S[ \t　]*(?:\*\*|＊＊)|`[^`\n]+`/g;
const BULLET = /^\s*[-*•·]\s+/;
const NUMBERED = /^\s*\d{1,3}[.)、]\s+/;
const HEADING = /^\s*#{1,6}\s+/;
const STRAY = /\*\*|＊＊|__/g;

function clean(text: string) {
  return text.replace(STRAY, "");
}

export function inlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const start = match.index ?? 0;
    if (start > last) tokens.push({ kind: "text", text: clean(text.slice(last, start)) });
    const raw = match[0];
    if (raw.startsWith("`")) tokens.push({ kind: "code", text: raw.slice(1, -1) });
    else tokens.push({ kind: "strong", text: clean(raw.replace(BOLD, "$1")) });
    last = start + raw.length;
  }
  if (last < text.length) tokens.push({ kind: "text", text: clean(text.slice(last)) });
  return tokens.filter((token) => token.text);
}

export function coachBlocks(text: string): CoachBlock[] {
  const blocks: CoachBlock[] = [];
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const current = blocks.at(-1);
    if (!line.trim()) {
      blocks.push({ kind: "p", lines: [] });
      continue;
    }
    const kind = BULLET.test(line) ? "ul" : NUMBERED.test(line) ? "ol" : undefined;
    if (kind) {
      const item = line.replace(kind === "ul" ? BULLET : NUMBERED, "");
      if (current?.kind === kind) current.items.push(item);
      else blocks.push({ kind, items: [item] });
    } else if (current?.kind === "p") {
      current.lines.push(line.replace(HEADING, ""));
    } else {
      blocks.push({ kind: "p", lines: [line.replace(HEADING, "")] });
    }
  }
  return blocks.filter((block) => (block.kind === "p" ? block.lines.length : block.items.length));
}

/** Plain one-line text for previews and screen readers. */
export function stripMarkdown(text: string): string {
  return text
    .replace(BOLD, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(^|\n)\s*[-*•·]\s+/g, "$1")
    .replace(/(^|\n)\s*#{1,6}\s+/g, "$1")
    .replace(STRAY, "")
    .replace(/\s*\n+\s*/g, " ")
    .trim();
}
