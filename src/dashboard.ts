import type { Invitation } from "./invitations";
import type { Projects, Version } from "./projects";
import type { Operation, Project } from "./types";
import type { KeyStatus } from "./security";
import type { Update } from "./updates";
import { checking } from "./audience";
import { LIMITS, MiB } from "./types";
import { loopbackCallback } from "./oauth-policy";
import { keyDialog, passwordDialog } from "./owner-ui";
import { escapeHtml as e, form, hidden, tileHead } from "./ui";

interface Client {
  grant: string;
  name: string;
  callback: string;
  approved: number;
  lastUsed?: number;
}
type Listed = ReturnType<Projects["list"]>["projects"][number];

const time = (ms: number) => {
  const iso = new Date(ms).toISOString();
  return `<time datetime="${iso}">${iso.slice(0, 16).replace("T", " ")} UTC</time>`;
};
const opens = (id: string, label: string, about = "", style = "mini") =>
  `<button type="button" class="${style}" popovertarget="${e(id)}"${about ? ` aria-label="${e(about)}"` : ""}>${label}</button>`;
const dialog = (id: string, title: string, body: string) =>
  `<section popover class="dialog" id="${e(id)}" role="dialog" aria-labelledby="${e(id)}-title"><div class="dialog-head"><h2 id="${e(id)}-title">${e(title)}</h2><button type="button" class="mini" popovertarget="${e(id)}" popovertargetaction="hide" autofocus>Close</button></div>${body}</section>`;
// Hidden until the page's script can serve it.
const copy = (text: string, about = "", style = "mini") =>
  `<button type="button" class="${style}" data-copy="${e(text)}"${about ? ` aria-label="${e(about)}"` : ""} hidden>Copy</button>`;
const row = (title: string, note: string, action: string) =>
  `<li class="row"><div><strong>${title}</strong><small>${note}</small></div>${action}</li>`;

const settled = (op: Operation) =>
  op.state === "failed" || (op.state === "published" && !checking(op));

function happened(op: Operation) {
  const [doing, done] = {
    share:
      op.audience === "public"
        ? ["is opening to everyone", "is open to everyone"]
        : op.audience === "private"
          ? ["is becoming private", "is private now"]
          : ["is getting its new list of people", "has a new list of people"],
    publish:
      op.base === null
        ? ["is going online", "went online"]
        : ["is changing", "changed"],
    unpublish: ["is going offline", "taken offline"],
    republish: ["is going back online", "back online"],
    delete: ["is being deleted", "deleted"],
  }[op.kind];
  if (op.state === "failed") return "did not work";
  return settled(op) ? done : doing;
}

const names = (paths: string[]) =>
  paths
    .slice(0, 3)
    .map((path) => `<span class="file">${e(path)}</span>`)
    .join(", ") + (paths.length > 3 ? ` and ${paths.length - 3} more` : "");
function versionRow(v: Version, current: boolean) {
  const files = v.files && [
    v.files.edited.length ? `Edited: ${names(v.files.edited)}.` : "",
    v.files.added.length ? `Added: ${names(v.files.added)}.` : "",
    v.files.removed.length ? `Removed: ${names(v.files.removed)}.` : "",
  ];
  const what = files
    ? files.filter(Boolean).join(" ") || "Same files as before."
    : "The version before it is no longer kept.";
  const origin =
    v.from === null ? "the first one" : `changed from version ${v.from}`;
  return `<li class="row"><div><strong>Version ${v.number}${current ? " (current)" : ""}</strong>, ${origin}<small>${v.restored ? `Brought back version ${v.restored}. ` : ""}${what}</small></div>${time(v.created)}</li>`;
}
function versionList([current, ...earlier]: Version[]) {
  if (!current) return "";
  return `<ul class="lines">${versionRow(current, true)}</ul>${earlier.length ? `<details class="small"><summary>Earlier versions (${earlier.length})</summary><ul class="lines">${earlier.map((v) => versionRow(v, false)).join("")}</ul></details>` : ""}`;
}

function deadline(p: Listed) {
  if (!p.expires_at) return "";
  if (p.expiration_retry) return "Takedown failed. Retrying automatically.";
  if (Date.parse(p.expires_at) <= Date.now())
    return "Takedown due. Check the public address.";
  return `Offline from <time data-deadline datetime="${e(p.expires_at)}">${e(p.expires_at.slice(0, 16).replace("T", " "))} UTC</time>`;
}
function expiration(p: Listed, csrf: string) {
  const target =
    hidden("project", p.id) +
    hidden("base", p.head) +
    hidden("expected", p.expires_at ?? "");
  const picker = form(
    "/expiration",
    csrf,
    target +
      `<div class="stack"><label for="end-${e(p.id)}">Take offline at <span data-zone>UTC</span></label><div class="inline"><input class="field" id="end-${e(p.id)}" type="datetime-local" name="local" required data-expiration="${e(p.expires_at ?? "")}"><button class="mini">Save</button></div></div>`,
  );
  const cancel = p.expires_at
    ? form(
        "/expiration",
        csrf,
        target +
          hidden("at", "cancel") +
          '<button class="mini">Keep online</button>',
      )
    : "";
  return `<details><summary>${deadline(p) || "Schedule a time to go offline"}</summary><p class="small">Publisher turns off the workers.dev address and keeps your files. Edits keep this schedule.</p>${picker}${cancel}</details>`;
}

const people = (n: number) => (n === 1 ? "1 person" : n + " people");
function sharing(p: Listed, csrf: string) {
  const target =
    hidden("project", p.id) +
    hidden("base", p.head) +
    hidden("expected", p.readers?.join(",") ?? "");
  const list = form(
    "/sharing",
    csrf,
    target +
      `<div class="stack"><label for="readers-${e(p.id)}">Email addresses, one per line</label><textarea class="field" id="readers-${e(p.id)}" name="readers" rows="3" required autocomplete="off" spellcheck="false" placeholder="robin@example.org">${e(p.readers?.join("\n") ?? "")}</textarea><p><button class="button">${p.readers ? "Save the list" : "Make it private"}</button></p></div>`,
  );
  const open = p.readers
    ? `<details class="danger"><summary>Let everyone open it…</summary><p>Anyone with the address can then see “${e(p.name)}”, without a code.</p>${form("/sharing", csrf, target + hidden("audience", "public") + '<button class="button">Let everyone open it</button>')}</details>`
    : "";
  return `<details><summary>Who can open this? ${p.readers ? `Only ${people(p.readers.length)}` : "Everyone"}</summary><p class="small">${p.readers ? "These people enter" : "Name the people who may see this website. They enter"} their email address and Cloudflare sends them a code. Everyone else stays out. ${p.readers ? "When you remove someone, everybody has to sign in again." : "Add yourself too."}</p>${list}${open}</details>`;
}

function siteDialog(
  p: Listed,
  versions: Version[],
  csrf: string,
  working: Operation | undefined,
  sites: number,
  inviting: boolean,
) {
  const host = new URL(p.url).hostname;
  const send = (action: string, label: string, about: string) =>
    form(
      action,
      csrf,
      hidden("project", p.id) +
        hidden("base", p.head) +
        `<button class="mini" aria-label="${e(about + " " + p.name)}">${label}</button>`,
    );
  const actions = [
    p.live && !p.readers
      ? row(
          "Hand over a website",
          "Give someone an independent copy. Your site stays online.",
          `<a class="mini" href="/give?project=${e(p.id)}">Hand over</a>`,
        )
      : "",
    p.live && inviting
      ? row(
          "Invite someone to help",
          "Ask for a second opinion or a correction.",
          `<a class="mini" href="/invitations?project=${e(p.id)}">Invite</a>`,
        )
      : "",
    p.live
      ? row(
          "Copy the address",
          p.readers
            ? "To send it to the people on your list."
            : "To send it to friends or put it on a poster.",
          copy(p.url, "Copy the address of " + p.name),
        )
      : "",
    p.live && p.history.length > 1
      ? row(
          "Undo the last change",
          "Brings back the version from before. Undo again to return to this one.",
          send("/undo", "Undo", "Undo the last change to"),
        )
      : "",
    p.head
      ? row(
          "Download the files",
          "Saves a copy on your computer.",
          send("/export", "Download", "Download the files of"),
        )
      : "",
    p.live
      ? row(
          "Take offline",
          "Nobody can open it any more. Your files stay here.",
          send("/unpublish", "Take offline", "Take offline"),
        )
      : p.received && !p.history.length
        ? row(
            "Publish your private copy",
            (p.readers
              ? "Put it online for the people on your list at "
              : "Make this website public at ") +
              e(host) +
              ".",
            send("/publish-copy", "Publish copy", "Publish copy of"),
          )
        : p.head
          ? row(
              "Put back online",
              p.readers
                ? "The people on your list can open it again."
                : "Everyone with the address can see it again.",
              send("/republish", "Put back online", "Put back online"),
            )
          : "",
  ].join("");
  return dialog(
    "site-" + p.id,
    p.name,
    `<p>${p.live ? `<a href="${e(p.url)}" target="_blank" rel="noreferrer">${e(host)}</a>` : `${e(host)} <span class="muted">${p.received && !p.history.length ? "· Private copy" : "is offline"}</span>`}</p>${
      working && working.state !== "published"
        ? `<p class="warning" role="status">${e(p.name)} ${happened(working)}. You can change it again in a moment.</p>`
        : `${versionList(versions)}<ul class="lines">${actions}</ul>${sharing(p, csrf)}${p.live ? expiration(p, csrf) : ""}<details class="danger"><summary>Delete for good…</summary><p>Removes “${e(p.name)}” and all its versions. This cannot be undone.${sites > 1 ? " Your other websites stay." : ""}</p>${form("/delete", csrf, hidden("project", p.id) + hidden("base", p.head) + `<div class="stack"><label for="sure-${e(p.id)}">Type delete to confirm</label><div class="inline"><input id="sure-${e(p.id)}" class="field" name="confirmation" required autocomplete="off" autocapitalize="off" pattern="\\s*[Dd][Ee][Ll][Ee][Tt][Ee]\\s*" title="Type the word delete"><button class="button">Delete for good</button></div></div>`)}</details>`
    }`,
  );
}

function clientRow(c: Client, csrf: string) {
  const where = loopbackCallback(c.callback)
    ? "an app on your computer (localhost)"
    : URL.canParse(c.callback)
      ? new URL(c.callback).hostname
      : "unknown address";
  return `<li class="row"><div><strong>${e(c.name)}</strong><small title="Signs in through ${e(where)}">${c.lastUsed ? `Last used ${time(c.lastUsed)}` : `Connected ${time(c.approved)}, not used yet`}</small><small>Signs in through ${e(where)}</small></div>${form("/connections/revoke", csrf, hidden("grant", c.grant) + `<button class="mini" aria-label="Disconnect ${e(c.name)}">Disconnect</button>`)}</li>`;
}

export function dashboard(input: {
  origin: string;
  account: string;
  version: string;
  csrf: string;
  projects: ReturnType<Projects["list"]>;
  versions: (project: Project) => Version[];
  operations: Operation[];
  invitations?: Invitation[];
  handovers?: { path: string; label: string; activity?: string }[];
  helpEnabled?: boolean;
  key: KeyStatus;
  update?: Update;
  receipt: unknown;
  clients: Client[];
  localSignIn: boolean;
  localSignInForced: boolean;
  refused?: { at: number; name: string; callbacks: string[]; method: string };
}) {
  const { csrf, operations, key, update, clients, refused } = input;
  const sites = input.projects.projects;
  // Newest first: only the latest activity of a website says what is happening to it now.
  const latest = new Map<string, Operation>();
  for (const op of operations)
    if (!latest.has(op.project)) latest.set(op.project, op);
  const working = new Map([...latest].filter(([, op]) => !settled(op)));
  const updating = ["queued", "deploying"].includes(update?.state ?? "");
  const online = sites.filter((p) => p.live).length;
  const mcp = input.origin + "/mcp";

  const siteRows = sites
    .map((p) => {
      const op = working.get(p.id);
      const note = op
        ? `${happened(op)[0].toUpperCase()}${happened(op).slice(1)}…`
        : p.live
          ? ""
          : p.head
            ? p.received && !p.history.length
              ? "Private copy"
              : "Offline, only you can see it"
            : "Not online yet";
      return `<li><span aria-hidden="true" class="dot ${op ? "now" : p.live ? "" : "off"}"></span><div>${p.live ? `<a href="${e(p.url)}" target="_blank" rel="noreferrer" title="${e(p.name)} (${e(new URL(p.url).hostname)})">${e(p.name)}</a>` : `<strong>${e(p.name)}</strong>`}${note ? `<small>${e(note)}</small>` : p.live && (p.readers || p.expires_at) ? `<small>${[p.readers ? `Only ${people(p.readers.length)} can open it` : "", deadline(p)].filter(Boolean).join(" · ")}</small>` : ""}</div>${opens("site-" + p.id, "Manage", "Manage " + p.name)}</li>`;
    })
    .join("");
  const states = [
    ...(input.handovers ?? []).map((h) => h.activity),
    ...(input.invitations ?? []).map((i) =>
      i.feedback || i.state === "review" || i.state === "waiting"
        ? "review"
        : i.state === "sent"
          ? "shared"
          : "opened",
    ),
  ];
  const summaryState =
    ["review", "published", "received", "opened", "shared"].find((v) =>
      states.includes(v),
    ) ?? "";
  const inbox = [
    ...(input.handovers ?? []).map(
      (h) => `<a href="${e(h.path)}">${e(h.label)}</a>`,
    ),
    ...(input.invitations ?? []).map(
      (i) =>
        `<a href="/invitations?id=${e(i.id)}">${i.feedback ? "Read reply" : i.state === "review" ? "Review changes" : i.state === "waiting" ? "Check code" : "Invitation"} · ${e(i.name)}</a>`,
    ),
  ].join(" · ");
  const say = "Publish this page with Publisher.";
  const websites = `<section class="tile span-8" aria-label="Your websites" data-activity="${summaryState}">${tileHead("Your websites", "01")}${inbox ? `<p style="overflow-wrap:anywhere">${inbox}</p>` : ""}<div class="websites"><div class="count"><div><p class="online">${online}</p><p>online now</p></div><div><p class="places"><span>Places</span><strong>${sites.length} of ${LIMITS.projects}</strong></p><progress max="${LIMITS.projects}" value="${sites.length}" aria-label="Places used"></progress></div></div>${
    sites.length
      ? `<ul class="sites ${sites.length > 12 ? "many" : ""}">${siteRows}</ul>`
      : `<div class="first"><h3>Your first website<br>starts in a chat.</h3><p>Make something in Claude, ChatGPT or another AI app. When you like it, say this in the same chat:</p><div class="inline"><span class="quote">“${say}”</span>${copy(say, "Copy the sentence", "button line")}</div><p class="small muted">Its name and address will then appear here.</p></div>`
  }</div></section>`;

  const apps = `<section class="tile span-4" id="connections" aria-label="Your AI apps">${tileHead("Your AI apps", "02")}<p class="small muted">Give this address to Claude, ChatGPT or another AI app, so it can publish for you.</p><div class="stack"><label class="small" for="mcp-url">Connection address</label><div class="inline"><input id="mcp-url" class="field" readonly value="${e(mcp)}">${copy(mcp, "Copy the connection address", "button")}</div></div><ul class="lines bottom">${
    clients.length
      ? clients
          .slice(0, 2)
          .map(
            (c) =>
              `<li class="row"><div><strong>${e(c.name)}</strong></div><span>${c.lastUsed ? time(c.lastUsed) : "Not used yet"}</span></li>`,
          )
          .join("")
      : "<li><strong>No AI app is connected yet.</strong></li>"
  }</ul><div class="inline">${opens("connect", "Show me where to paste it", "", "button line")}${clients.length ? opens("apps", clients.length > 2 ? `Manage all ${clients.length}` : "Manage", "Manage connected AI apps", "button line") : ""}</div></section>`;

  const entry = (op: Operation) =>
    `<strong>${e(sites.find((p) => p.id === op.project)?.name ?? op.name ?? "A website")}</strong> ${happened(op)}`;
  const activity = `<section class="tile span-4" aria-label="Recent activity">${tileHead("Recent activity", "03")}${
    operations.length
      ? `<ul class="lines">${operations
          .slice(0, 4)
          .map(
            (op) =>
              `<li class="row"><div>${entry(op)}</div>${time(op.created)}</li>`,
          )
          .join(
            "",
          )}</ul><p class="bottom">${opens("activity", operations.some((op) => op.state === "failed") ? "See what went wrong" : "See more")}</p>`
      : '<p class="muted">Nothing yet. When a website goes online, changes or goes offline, you see it here.</p>'
  }</section>`;

  const localToggle = input.localSignInForced
    ? '<span title="Set by the ALLOW_LOOPBACK_CALLBACKS Worker variable">Always on</span>'
    : form(
        "/connections/local",
        csrf,
        hidden("enabled", input.localSignIn ? "false" : "true") +
          `<button class="mini" aria-label="${input.localSignIn ? "Turn off" : "Allow"} AI apps on this computer">${input.localSignIn ? "Turn off" : "Allow"}</button>`,
      );
  const sharing =
    input.helpEnabled === undefined
      ? ""
      : row(
          "Invitations",
          input.helpEnabled ? "Turning off closes all invitations." : "Off",
          form(
            "/invitations",
            csrf,
            hidden("action", input.helpEnabled ? "disable" : "enable") +
              `<button class="mini">${input.helpEnabled ? "Turn off" : "Turn on"}</button>`,
          ),
        );
  const keyAction = key === "missing" ? "Add" : "Replace";
  const settings = `<section class="tile span-5" id="settings" aria-label="Settings">${tileHead("Settings", "04")}<ul class="lines">${sharing}${row(`Publishing key: ${key === "refused" ? "refused by Cloudflare" : key}`, "Lets Publisher put websites online.", opens("key", keyAction, keyAction + " publishing key"))}${row("Password", "Opens this page and connects AI apps.", opens("password", "Change", "Change password"))}${row(`AI apps on this computer: ${input.localSignIn ? "allowed" : "off"}`, input.localSignIn ? "Approve only sign-ins you just started yourself." : "Only needed for Claude Code, Codex and Cursor.", localToggle)}${row("About this Publisher", `Version ${e(input.version)}, updates and details for support.`, opens("about", "Show", "Show details about this Publisher"))}</ul></section>`;

  const newer =
    update?.state === "review" &&
    update.release.manifest.version !== input.version;
  const check = form(
    "/updates/check",
    csrf,
    '<button class="button line">Check for updates</button>',
  );
  const notes =
    update?.state === "review"
      ? dialog(
          "notes",
          newer ? "What’s new" : "In this version",
          `<pre>${e(update.release.manifest.notes)}</pre>`,
        )
      : "";
  const apply = newer
    ? form(
        "/updates/apply",
        csrf,
        hidden("update", update!.id) +
          '<button class="button line">Update Publisher</button>',
      )
    : "";
  const whatsNew =
    '<button type="button" class="mini" popovertarget="notes">What’s new?</button>';
  const addKey = opens("key", "Show me how", "", "button line");
  const notice =
    key === "refused"
      ? {
          now: true,
          top: "One thing to do",
          big: "Key refused",
          text: "If websites still go online, this message clears by itself. If not, replace the key.",
          // The refusal may be over, and an update may be what fixes it.
          action: newer
            ? `${apply}<div class="inline">${opens("key", "Replace the key")}${whatsNew}</div>`
            : addKey,
        }
      : key === "missing"
        ? {
            now: true,
            top: "One thing to do",
            big: "Add your key",
            text: "Publisher needs a key from Cloudflare before it can put websites online. We show you every step.",
            action: addKey,
          }
        : updating
          ? {
              now: false,
              top: "Updating",
              big: update!.release.manifest.version,
              text: `The new version is being installed. Your websites stay online.${update!.error ? " Last try: " + update!.error.message : ""}`,
              action: "",
            }
          : newer
            ? {
                now: true,
                top: "Update ready",
                big: update!.release.manifest.version,
                text: "A new version of Publisher. Your websites stay online while it installs.",
                action: apply + whatsNew,
              }
            : !clients.length
              ? {
                  now: true,
                  top: "One thing to do",
                  big: "Connect an app",
                  text: "Your key works. Now tell Claude, ChatGPT or another AI app where your Publisher is.",
                  action: opens("connect", "Show me how", "", "button line"),
                }
              : update?.state === "failed"
                ? {
                    now: false,
                    top: "Update did not work",
                    big: "Try again",
                    text: `Nothing is lost, your websites are fine. ${update.error?.message ?? ""}`,
                    action: check,
                  }
                : update?.state === "review"
                  ? {
                      now: false,
                      top: "Updates",
                      big: input.version,
                      text: "Up to date: this is the newest version.",
                      // A repeat check finds the same version, so the time is what shows it ran.
                      checked: update.created,
                      action: check + opens("notes", "What is in it?"),
                    }
                  : {
                      now: false,
                      top: "Updates",
                      big: input.version,
                      text: "This is your version of Publisher. Check now and then for a newer one.",
                      action: check,
                    };
  const noticeTile = `<section class="tile span-3 notice ${notice.now ? "now" : ""}" aria-label="${e(notice.top)}"><div class="tile-head"><h2>${e(notice.top)}</h2><span class="index">05</span></div><div><strong>${e(notice.big)}</strong><p class="small">${e(notice.text)}${notice.checked === undefined ? "" : ` Last checked ${time(notice.checked)}.`}</p></div><div class="stack">${notice.action}</div></section>`;

  const dialogs = [
    ...sites.map((p) =>
      siteDialog(
        p,
        input.versions(p),
        csrf,
        working.get(p.id),
        sites.length,
        input.helpEnabled !== false,
      ),
    ),
    dialog(
      "key",
      keyAction + " your publishing key",
      keyDialog(
        input.account,
        csrf,
        sites.some((p) => p.readers),
      ),
    ),
    dialog("password", "Change your password", passwordDialog(csrf)),
    dialog(
      "connect",
      "Where to paste the address",
      `<div class="inline"><input class="field" readonly aria-label="Connection address" value="${e(mcp)}">${copy(mcp, "Copy the connection address", "button")}</div><ol class="steps"><li><b>1</b><div><p><strong>Claude:</strong> Settings, then Connectors, then Add custom connector.</p><p><strong>ChatGPT:</strong> Plugins, then Add custom MCP server. Not there? Turn on developer mode under Settings, Security and login.</p></div></li><li><b>2</b><p>Paste the address, with <strong>/mcp</strong> at the end.</p></li><li><b>3</b><p>Sign in with your Publisher password and choose <strong>Allow</strong>.</p></li></ol><p class="small"><a href="https://jumpermcp.dev/publisher/docs/" target="_blank" rel="noreferrer">Steps for Claude Code, Codex, Cursor and others</a></p>${refused ? `<details class="small"><summary>Last refused sign-in</summary><p>${e(refused.name || "Unnamed app")}, ${time(refused.at)}</p><p>Callback: <code>${e(refused.callbacks.join(", ") || "(none sent)")}</code></p><p>Client authentication: <code>${e(refused.method)}</code></p></details>` : ""}`,
    ),
    clients.length
      ? dialog(
          "apps",
          "Connected AI apps",
          `<p>These apps can publish and change your websites. Disconnect the ones you no longer use.</p><ul class="lines">${clients.map((c) => clientRow(c, csrf)).join("")}</ul>`,
        )
      : "",
    operations.length
      ? dialog(
          "activity",
          "Recent activity",
          `<ul class="lines">${operations.map((op) => `<li><div class="row"><div>${entry(op)}</div>${time(op.created)}</div>${op.error ? `<p class="small muted">${e(op.error.message)} <code>${e(op.error.code)}</code></p>` : ""}</li>`).join("")}</ul>`,
        )
      : "",
    dialog(
      "about",
      "About this Publisher",
      `<p>Version <strong>${e(input.version)}</strong>, installed from <a href="https://publisher.jumpermcp.dev/" target="_blank" rel="noreferrer">jumpermcp.dev</a>. ${(input.projects.retained_bytes / MiB).toFixed(1)} of ${LIMITS.retainedBytes / MiB} MB used.</p>${check}<p>If someone helps you with a problem, send them this. It contains no password and no key.</p><div class="inline">${copy(JSON.stringify(input.receipt, null, 2), "Copy the details", "button line")}</div><details class="small"><summary>Show the details</summary><pre>${e(JSON.stringify(input.receipt, null, 2))}</pre></details>`,
    ),
    notes,
  ].join("");
  return `<div class="grid panel-grid"${working.size || updating ? " data-busy" : ""}>${websites}${apps}${activity}${settings}${noticeTile}</div>${dialogs}`;
}
