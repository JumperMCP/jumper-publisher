import { parse, type DefaultTreeAdapterMap } from "parse5";
import { passages } from "./help-text";
import type { Invitation, Invitations } from "./invitations";
import { escapeHtml as e } from "./ui";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];
const attr = (n: Element, key: string) =>
  n.attrs.find((a) => a.name === key)?.value ?? "";

// Rebuild a small, inert subset. Never send the original document, scripts,
// arbitrary attributes, navigation destinations or helper credentials to the frame.
export function preview(
  inv: Invitations,
  i: Invitation,
  selected: string[] = [],
) {
  if (!i.visual) return "";
  const source = inv.reviewSource(i);
  const parts = passages(source);
  if (!parts.length) return "";
  const hits = new Map(parts.map((p) => [p.element, p]));
  const files = inv.projects.revision(i.base, i.project).files;
  let resources = 24;
  let budget = 384 * 1024,
    remaining = 2000,
    failed = false;
  const css: string[] = [];
  const linked = (url: string, pattern: RegExp) => {
    if (--resources < 0 || !url || /^(?:[a-z]+:|\/\/)/i.test(url.trim()))
      return;
    try {
      const target = new URL(url, i.url);
      if (target.origin !== new URL(i.url).origin) return;
      const path = decodeURIComponent(target.pathname.slice(1));
      const file = files[path];
      if (!file || !pattern.test(path) || file.size > budget) return;
      budget -= file.size;
      return inv.projects.bytes(file);
    } catch {
      return;
    }
  };
  const picture = (n: Element) => {
    const bytes = linked(attr(n, "src"), /\.(png|jpe?g|webp|gif)$/i);
    if (!bytes) return "";
    const type =
      bytes[0] === 137 && bytes[1] === 80
        ? "png"
        : bytes[0] === 255 && bytes[1] === 216
          ? "jpeg"
          : bytes[0] === 71 && bytes[1] === 73
            ? "gif"
            : bytes[0] === 82 && bytes[8] === 87
              ? "webp"
              : "";
    if (!type) return "";
    let raw = "";
    for (let k = 0; k < bytes.length; k += 8192)
      raw += String.fromCharCode(...bytes.subarray(k, k + 8192));
    return ' src="data:image/' + type + ";base64," + btoa(raw) + '"';
  };
  function render(n: Node, depth: number): string {
    if (depth > 64 || --remaining < 0) {
      failed = true;
      return "";
    }
    if (!("tagName" in n)) return "";
    const tag = n.tagName;
    if (
      n.namespaceURI !== "http://www.w3.org/1999/xhtml" ||
      n.attrs.some(
        (a) =>
          a.name === "hidden" || a.name === "inert" || a.name === "aria-hidden",
      ) ||
      /(?:^|\s)(?:hidden|sr-only|visually-hidden|screen-reader-text|invisible|d-none)(?:\s|$)/i.test(
        attr(n, "class"),
      )
    )
      return "";
    if (tag === "style" || tag === "link") {
      if (tag === "link" && attr(n, "rel").toLowerCase() !== "stylesheet")
        return "";
      const child = n.childNodes[0];
      const raw =
        tag === "style"
          ? child && "value" in child
            ? child.value
            : ""
          : new TextDecoder().decode(linked(attr(n, "href"), /\.css$/i));
      if (raw) css.push(raw.replace(/\/\*[\s\S]*?\*\//g, ""));
      return "";
    }
    if (
      !/^(html|head|body|header|footer|article|section|aside|main|div|p|h[1-6]|img|br|hr)$/.test(
        tag,
      )
    )
      return "";
    const hit = hits.get(n.sourceCodeLocation?.startOffset ?? -1);
    const attrs = ["class", "id", "lang", "dir"]
      .map((k) => (attr(n, k) ? " " + k + '="' + e(attr(n, k)) + '"' : ""))
      .join("");
    if (tag === "img") {
      const src = picture(n);
      return src ? '<img alt=""' + attrs + src + ">" : "";
    }
    if (tag === "br" || tag === "hr") return "<" + tag + ">";
    const body = hit
      ? e(hit.text)
      : n.childNodes.map((c) => render(c, depth + 1)).join("");
    if (tag === "head") return "";
    if (!body) return "";
    const marker = hit
      ? ' data-hit="' +
        hit.id +
        '"' +
        (selected.includes(hit.id) ? ' data-selected=""' : "") +
        (selected.length ? "" : ' tabindex="0" role="button"')
      : "";
    return "<" + tag + attrs + marker + ">" + body + "</" + tag + ">";
  }
  const html = parse(source, { sourceCodeLocationInfo: true })
    .childNodes.map((n) => render(n, 0))
    .join("");
  if (failed || !html.includes(" data-hit=")) return "";
  // Styling is attached as text by the parent, inside the sandbox only.
  return `<iframe hidden title="Page preview" sandbox="allow-same-origin" referrerpolicy="no-referrer" data-css="${e(css.join("\n"))}" data-page="${e(html)}"></iframe>`;
}
