import { parse, type DefaultTreeAdapterMap } from "parse5";
import { requireThat } from "./types";
export type Edit = { id: string; text: string };
const valid = (s: string) =>
  !/[<>\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]|\{\{|\$\{/.test(s);

// Source offsets let identical paragraphs be corrected independently without
// reserializing, formatting or executing any of the site's code.
export function passages(html: string) {
  const result: {
    id: string;
    text: string;
    element: number;
    start: number;
    end: number;
  }[] = [];
  function visit(n: DefaultTreeAdapterMap["node"], depth: number) {
    if (depth > 64 || result.length >= 100) return;
    if ("tagName" in n) {
      if (
        !/^(html|body|main|article|section|div|header|footer|aside|h[1-6]|p)$/.test(
          n.tagName,
        ) ||
        n.namespaceURI !== "http://www.w3.org/1999/xhtml" ||
        n.attrs.some(
          (a) =>
            [
              "hidden",
              "inert",
              "style",
              "contenteditable",
              "aria-hidden",
            ].includes(a.name) ||
            a.name.startsWith("on") ||
            (a.name === "class" &&
              /(?:^|\s)(?:hidden|sr-only|visually-hidden|screen-reader-text|invisible|d-none)(?:\s|$)/i.test(
                a.value,
              )),
        )
      )
        return;
      if (/^(h[1-6]|p)$/.test(n.tagName)) {
        const child = n.childNodes[0],
          loc = child?.sourceCodeLocation;
        if (
          n.childNodes.length !== 1 ||
          !child ||
          !("value" in child) ||
          !loc ||
          loc.startOffset !== n.sourceCodeLocation?.startTag?.endOffset ||
          loc.endOffset !== n.sourceCodeLocation?.endTag?.startOffset
        )
          return;
        const text = child.value.trim(),
          raw = html.slice(loc.startOffset, loc.endOffset);
        if (!text || text.length > 2000 || !valid(text) || raw.includes("<"))
          return;
        result.push({
          id: "t" + result.length,
          text,
          element: n.sourceCodeLocation!.startOffset,
          start: loc.startOffset + raw.length - raw.trimStart().length,
          end: loc.startOffset + raw.trimEnd().length,
        });
        return;
      }
    }
    if ("childNodes" in n) for (const c of n.childNodes) visit(c, depth + 1);
  }
  visit(parse(html, { sourceCodeLocationInfo: true }), 0);
  return result;
}
export function replacePassages(source: string, edits: Edit[]) {
  const parts = passages(source);
  const updates = new Map(edits.map((e) => [e.id, e.text.trim()]));
  requireThat(
    updates.size === edits.length &&
      edits.length > 0 &&
      edits.length <= 5 &&
      edits.reduce((n, e) => n + e.text.length, 0) <= 2000,
    "edit_limit",
    "Change one to five passages using up to 2,000 characters in total.",
  );
  let html = source;
  for (const part of parts.slice().reverse()) {
    const value = updates.get(part.id);
    if (value === undefined) continue;
    requireThat(
      value && value !== part.text && valid(value),
      "plain_text",
      "Use different, plain text without code or angle brackets.",
    );
    const safe = value
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
    html = html.slice(0, part.start) + safe + html.slice(part.end);
  }
  const check = passages(html);
  requireThat(
    edits.every((e) => parts.some((p) => p.id === e.id)) &&
      parts.length === check.length &&
      parts.every((p, i) => check[i].text === (updates.get(p.id) ?? p.text)),
    "invalid_edit",
    "This change needs a fresh page. Open it again.",
    409,
  );
  return html;
}
