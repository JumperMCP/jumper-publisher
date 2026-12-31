import { activityScript, continuation } from "./continuation";
import { cloudflareBadge, publisherMark } from "./owner-assets";
import { ownerScript } from "./owner-script";
import { ownerStyle } from "./style";

export const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function hidden(name: string, value: unknown) {
  return `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}">`;
}
export function form(action: string, csrf: string, body: string) {
  return `<form method="post" action="${escapeHtml(action)}">${hidden("csrf", csrf)}${body}</form>`;
}
export const tileHead = (title: string, index = "", id = "") =>
  `<div class="tile-head"><h2${id ? ` id="${id}"` : ""}>${title}</h2>${index ? `<span class="index">${index}</span>` : ""}</div>`;

// Page frame of the installer and the control panel. Styles and scripts are allowed by a
// fresh nonce, so nothing injected into the page can add its own.
export function documentPage(input: {
  title: string;
  description?: string;
  style: string;
  script?: string;
  scriptFile?: string;
  mark: string;
  masthead: string;
  main: string;
  footer: string;
  csp: string;
  status?: number;
  headers?: HeadersInit;
}) {
  const nonce = crypto.randomUUID();
  const headers = new Headers(input.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store, no-transform");
  headers.set("Referrer-Policy", "same-origin");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set(
    "Content-Security-Policy",
    `default-src 'none'; style-src 'nonce-${nonce}'; ${input.script ? `script-src 'nonce-${nonce}'; connect-src 'self'; ` : input.scriptFile ? "script-src 'self'; connect-src 'self'; " : ""}${input.csp}; frame-ancestors 'none'; base-uri 'none'`,
  );
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">${input.description ? `<meta name="description" content="${escapeHtml(input.description)}">` : ""}<title>${escapeHtml(input.title)}</title><link rel="icon" href="${input.mark}"><style nonce="${nonce}">${input.style}</style>${input.scriptFile ? `<script src="${input.scriptFile}" defer></script>` : ""}</head><body><a class="skip-link" href="#main">Skip to content</a><div class="sheet"><header class="masthead"><a class="brand" href="/"><img src="${input.mark}" alt="" width="44" height="44">Publisher</a>${input.masthead}</header><main id="main">${input.main}</main><footer class="footer">${input.footer}</footer></div>${input.script ? `<script nonce="${nonce}">${input.script}</script>` : ""}</body></html>`,
    { status: input.status ?? 200, headers },
  );
}

// A page of the owner's Publisher. Without `cockpit` the body sits in one tile, next to `aside`.
export function page(
  title: string,
  body: string,
  options: {
    status?: number;
    headers?: HeadersInit;
    formRedirect?: string;
    setup?: "setup" | "finish";
    cockpit?: boolean;
    aside?: string;
    signOut?: string;
  } = {},
) {
  const { cockpit, aside, formRedirect, signOut = "" } = options;
  return documentPage({
    title: `${title ? title + " · " : ""}Jumper Publisher`,
    style: ownerStyle,
    script: cockpit
      ? activityScript + ownerScript
      : options.setup
        ? continuation(options.setup)
        : body.includes('id="last-activity"')
          ? activityScript
          : undefined,
    mark: publisherMark,
    masthead: `<p>Your private control panel<br>${cockpit ? "Only you can see this page" : "In your own Cloudflare account"}</p><div class="masthead-end">${signOut}<img class="cloudflare-badge" src="${cloudflareBadge}" width="254" height="88" alt="Protected by Cloudflare"></div>`,
    main: cockpit
      ? body
      : `<div class="grid plain"><section class="tile span-7"><h1 class="big">${escapeHtml(title)}</h1>${body}</section><section class="tile span-5 yours">${aside ?? ownership}</section></div>`,
    footer: `<span>Hosted in your own Cloudflare account</span><span><a href="https://jumpermcp.dev/publisher/docs/">Help</a> · <a href="https://jumpermcp.dev" target="_blank" rel="noreferrer">Made by Jumper MCP</a></span>`,
    csp: `img-src data:; form-action 'self'${formRedirect ? " " + new URL(formRedirect).origin : ""}`,
    status: options.status,
    headers: options.headers,
  });
}
const ownership = `<h2>This is yours</h2><p>Your Publisher and your websites run in your own Cloudflare account. Jumper MCP set them up and has no access to them.</p>`;
