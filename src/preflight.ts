import { isText, warningsFor } from "./files";
import { hasPhotoLocation } from "./photo-location";
import { decoder, type FileEntry, type Revision, type Settings } from "./types";

// Prefer a few distinctive private formats to matching random-looking strings,
// generic "key" variables, public browser identifiers or contact details.
const token =
  /(?:^|[^a-zA-Z0-9_])(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82}|[sr]k_live_[A-Za-z0-9]{24,120}|sk-proj-[A-Za-z0-9_-]{48,220})(?![A-Za-z0-9_-])/;
const pem =
  /-----BEGIN ((?:(?:RSA|EC|OPENSSH|ENCRYPTED) )?PRIVATE KEY)-----\s*([A-Za-z0-9+/=\r\n]{64,16384})-----END \1-----/;
export function hasSecret(text: string) {
  return token.test(text) || pem.test(text);
}

function missingFile(
  raw: string,
  page: string,
  files: Record<string, FileEntry>,
  settings: Settings,
) {
  const value = raw.trim();
  if (
    !value ||
    value.length > 1024 ||
    /^(?:[a-z][\w+.-]*:|\/\/|[?#])/i.test(value) ||
    /[{}$&<>\\]/.test(value)
  )
    return;
  let path: string;
  try {
    const url = new URL(
      value,
      "https://site.invalid/" +
        page.split("/").map(encodeURIComponent).join("/"),
    );
    path = decodeURIComponent(url.pathname.slice(1)).normalize("NFC");
  } catch {
    return;
  }
  // Only literal file targets. Clean URLs, SPA routes and rewrite rules are ambiguous.
  if (
    /[\x00-\x1f\x7f]/.test(path) ||
    !/\.(?:avif|gif|ico|jpe?g|png|svg|webp|css|m?js|pdf|html?|zip|mp[34]|wav|webm|woff2?)$/i.test(
      path,
    ) ||
    Object.hasOwn(files, path) ||
    hasSecret(path)
  )
    return;
  if (
    settings.not_found_handling === "single-page-application" &&
    /\.html?$/i.test(path)
  )
    return;
  for (const line of settings.redirects?.split("\n") ?? []) {
    const source = line.trim().split(/\s+/)[0];
    if (
      source.startsWith("/") &&
      (source === "/" + path ||
        (/[*:]/.test(source) &&
          ("/" + path).startsWith(source.split(/[*:]/)[0])))
    )
      return;
  }
  return path;
}

// The production Workers runtime supplies a streaming HTML parser. The
// Miniflare tests exercise it, including comments, script bodies and entities.
async function inspectPage(
  path: string,
  text: string,
  files: Record<string, FileEntry>,
  settings: Settings,
  changed: boolean,
) {
  const warnings: string[] = [];
  if (typeof HTMLRewriter === "undefined") return warnings;
  const missing = new Set<string>();
  let base = false,
    scripted = false,
    skipped = 0,
    unfinished = false,
    tail = "";
  let form:
    | { contact: boolean; submit: boolean; post: boolean; skip: boolean }
    | undefined;
  let unwired = false;
  const parser = new HTMLRewriter()
    .on("*", {
      element(el) {
        const tag = el.tagName.toLowerCase();
        tail = "";
        if (
          [
            "template",
            "noscript",
            "pre",
            "code",
            "textarea",
            "style",
            "script",
          ].includes(tag)
        ) {
          if (tag === "script" && !skipped) scripted = true;
          skipped++;
          el.onEndTag(() => {
            skipped--;
            tail = "";
          });
          if (tag !== "script" || skipped > 1) return;
        } else if (skipped) return;
        if (tag === "base" && el.hasAttribute("href")) base = true;
        if (
          el.hasAttribute("onsubmit") ||
          el.hasAttribute("onclick") ||
          el.hasAttribute("onload")
        )
          scripted = true;
        const attr = (name: string) => el.getAttribute(name)?.trim() ?? "";
        const type = attr("type").toLowerCase();
        if (tag === "form") {
          const method = attr("method").toLowerCase();
          const current = {
            post: method === "post",
            contact: false,
            submit: false,
            skip: method === "dialog" || !!attr("action").replace(/^#$/, ""),
          };
          form = current;
          el.onEndTag(() => {
            if (
              !current.skip &&
              current.submit &&
              (current.post || current.contact)
            )
              unwired = true;
            form = undefined;
          });
        }
        if (form) {
          if (
            el.hasAttribute("formaction") ||
            el.hasAttribute("formmethod") ||
            type === "search"
          )
            form.skip = true;
          if (tag === "input" && (type === "email" || type === "tel"))
            form.contact = true;
          if (
            !el.hasAttribute("disabled") &&
            ((tag === "button" && (!type || type === "submit")) ||
              (tag === "input" && type === "submit"))
          )
            form.submit = true;
        }
        const ref =
          tag === "a" ||
          (tag === "link" && attr("rel").toLowerCase() === "stylesheet")
            ? attr("href")
            : tag === "script" ||
                (tag === "img" &&
                  !el.hasAttribute("srcset") &&
                  !el.hasAttribute("data-src"))
              ? attr("src")
              : "";
        if (ref && missing.size < 4) {
          const file = missingFile(ref, path, files, settings);
          if (file) missing.add(file);
        }
      },
    })
    .onDocument({
      text(chunk) {
        if (!skipped && changed && !unfinished) {
          const contents = tail + chunk.text;
          unfinished =
            /\[(?:insert|add|enter) (?:your )?(?:name|date|time|venue|address|email|phone number|event title) here\]/i.test(
              contents,
            );
          tail = chunk.lastInTextNode ? "" : contents.slice(-64);
        }
      },
    });
  // Consume without materializing another copy or requesting any linked URLs.
  try {
    const stream = parser.transform(new Response(text)).body!;
    await stream.pipeTo(new WritableStream({ write() {} }));
  } catch {
    // Uncertain markup is insufficient evidence for a warning.
    return warnings;
  }
  if (!base && missing.size) {
    const items = [...missing]
      .slice(0, 3)
      .map((p) => p.slice(0, 240))
      .join(", ");
    warnings.push(
      `${path} refers to missing files (${items}${missing.size > 3 ? ", …" : ""}). Add them or correct the links.`,
    );
  }
  if (changed && unwired && !scripted && !base)
    warnings.push(
      `${path} has a form with nowhere to send replies. Connect it or use an email link.`,
    );
  if (unfinished)
    warnings.push(
      `${path} still shows a fill-in instruction. Replace it with the event details.`,
    );
  return warnings;
}

export async function preflight(
  files: Record<string, FileEntry>,
  settings: Settings,
  published: Revision | undefined,
  read: (file: FileEntry) => Uint8Array,
) {
  const privacy: string[] = [],
    locations: string[] = [],
    content: string[] = [];
  const removed = Object.keys(published?.files ?? {}).some(
    (path) => !files[path],
  );
  const routing =
    settings.redirects !== published?.settings.redirects ||
    settings.not_found_handling !== published?.settings.not_found_handling;
  for (const [path, file] of Object.entries(files)) {
    const previous = published?.files[path];
    const changed = previous?.hash !== file.hash;
    const html = file.type.startsWith("text/html") || /\.htm$/i.test(path);
    if (!changed && !(html && (removed || routing))) continue;
    const label = hasSecret(path) ? "A file" : path;
    if (/^image\/(jpeg|webp|png)$/.test(file.type)) {
      if (hasPhotoLocation(read(file))) locations.push(label);
      continue;
    }
    if (
      !isText(file.type) &&
      !html &&
      !/\.(?:pem|key|mjs|cjs|map|yaml|yml|ini|toml|csv)$/i.test(path) &&
      path !== "_headers" &&
      path !== "_redirects"
    )
      continue;
    const bytes = read(file);
    const text = isText(file.type)
      ? decoder.decode(bytes)
      : new TextDecoder().decode(bytes);
    if (changed) {
      if (hasSecret(text))
        privacy.push(
          `${label} appears to contain a private key or access token. Remove it from the public files.`,
        );
      if (isText(file.type))
        content.push(
          ...warningsFor(
            label,
            previous ? decoder.decode(read(previous)) : "",
            text,
          ),
        );
    }
    if (html)
      content.push(
        ...(await inspectPage(label, text, files, settings, changed)),
      );
  }
  if (locations.length) {
    const first = locations.slice(0, 3).join(", ");
    const names =
      locations.length > 3
        ? first + " and " + (locations.length - 3) + " more"
        : first;
    privacy.push(
      locations.length === 1
        ? `${names} includes the location where the photo was taken. Use a copy with location removed.`
        : `These photos include their locations (${names}). Use copies with location removed.`,
    );
  }
  return [...privacy, ...content];
}
