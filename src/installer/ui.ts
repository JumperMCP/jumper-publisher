import { continuation } from "../continuation";
import { installerStyle } from "../style";
import { documentPage, escapeHtml as e, form, tileHead } from "../ui";

export interface InstallationView {
  step: string;
  csrf: string;
  accounts?: { id: string; name: string }[];
  worker?: string;
  subdomain?: string;
  setup?: string;
  error?: string;
  keyConnected?: boolean;
  automaticKey?: boolean;
}

const docs = "https://jumpermcp.dev/publisher/docs/";
const arrow = '<span aria-hidden="true">→</span>';
const picture = `<figure class="picture span-5"><img src="/design/publisher-dandelion.webp" alt="A dandelion in the grass. Its head is a small neighborhood, and its seeds carry homemade web pages away." width="1200" height="857" fetchpriority="high"></figure>`;

function installerPage(
  title: string,
  main: string,
  status = 200,
  poll = false,
) {
  return documentPage({
    title: `${title} · Publisher`,
    description:
      "Give what you make with Claude, ChatGPT and other AI clients a public home in your own Cloudflare account. Install Jumper Publisher.",
    style: installerStyle,
    script: poll ? undefined : continuation("install"),
    scriptFile: poll ? "/design/progress.js" : undefined,
    mark: "/design/publisher-mark.webp",
    masthead: `<p>Installer<br>by Jumper MCP</p><nav class="masthead-end" aria-label="Help"><a href="${docs}">Help and questions</a></nav>`,
    main,
    footer: `<span>Publisher installer by <a href="https://jumpermcp.dev">Jumper MCP</a> · Cloudflare is a trademark of Cloudflare, Inc.</span><span><a href="https://jumpermcp.dev/publisher/privacy/">Privacy</a> · <a href="https://jumpermcp.dev/publisher/terms/">Terms</a> · <a href="https://github.com/JumperMCP/jumper-publisher">Source code</a></span>`,
    csp: "img-src 'self'; form-action 'self' https://dash.cloudflare.com",
    status,
  });
}

const jobs: [string, string][] = [
  ["preflight", "Checking your account"],
  ["storage", "Making room for your files"],
  ["publisher", "Setting up your Publisher"],
  ["handoff", "Creating your private link"],
];

function hero(state: InstallationView): [string, string] {
  if (state.step === "authorize")
    return [
      "Put your chat creations online",
      `<h1 class="big">You: “Make this a website and publish it.”</h1><p class="lead">Publisher takes the pages you make with Claude, ChatGPT and other AI apps and puts them online, in a Cloudflare account that belongs to you.</p><div class="hero-action">${form("/start", state.csrf, `<button class="button main">Install on my Cloudflare ${arrow}</button>`)}<p class="small muted">Cloudflare opens next and asks you to sign in.<br>Nothing you made goes online in this step.</p></div>`,
    ];
  if (state.step === "account")
    return [
      "Choose an account",
      `<h1 class="big">Which account<br>should it live in?</h1><p class="lead">You are signed in to Cloudflare. Most people see just one account here. If you see several, pick the one you use for your own things.</p>${form("/account", state.csrf, `<div class="hero-action"><div class="stack"><label for="destination-account">Cloudflare account</label><select id="destination-account" class="field" name="account" required>${state.accounts?.map((a) => `<option value="${e(a.id)}">${e(a.name)}</option>`).join("") ?? ""}</select></div><button class="button main">Install Publisher here ${arrow}</button></div>`)}`,
    ];
  if (state.step === "complete") {
    const host = `${e(state.worker)}.${e(state.subdomain)}.workers.dev`;
    return [
      "Ready",
      `<h1 class="big">Installed.<br>Now make it yours.</h1><p class="lead">Your Publisher is ready at its own address. Open it and choose a password, so that only you can get in. ${state.keyConnected ? "Then connect your AI app." : "It then shows you the last two steps: add a key from Cloudflare and connect your AI app."}</p><div class="hero-action"><a class="button main" id="open-publisher" href="https://${host}/setup?token=${e(state.setup)}">Open my Publisher ${arrow}</a><p class="small muted">Open it within the hour. Save this address as a bookmark:<br><strong>${host}</strong></p></div>`,
    ];
  }
  const at = jobs.findIndex(([step]) => step === state.step);
  return [
    state.error ? "Installation paused" : "Installing",
    `<h1 class="big">${state.error ? "Just a small pause." : "Setting things up."}</h1><ol class="jobs lines">${jobs
      .map(([, label], i) => {
        const [dot, note] =
          i < at
            ? ["", "Done"]
            : i > at
              ? ["later", "Waiting"]
              : ["now", state.error ? "Stopped" : "Working on it"];
        return `<li><span aria-hidden="true" class="dot ${dot}"></span><span>${label}</span><span class="small muted">${note}</span></li>`;
      })
      .join(
        "",
      )}</ol>${state.error ? `<div class="hero-action"><p role="alert"><strong>Nothing is lost.</strong> ${e(state.error)}</p>${form("/resume", state.csrf, '<button class="button main">Try again</button>')}</div>` : `<p class="muted" role="status" data-progress-notice>This page updates by itself. If you close it, come back within the hour and it carries on. <a href="/">Check now</a></p>`}`,
  ];
}

export function installationPage(state: InstallationView) {
  const working = jobs.some(([step]) => step === state.step) && !state.error;
  const [label, body] = hero(state);
  return installerPage(
    "Install Jumper Publisher",
    `<div class="grid front" data-installation-poll="${working}"><section class="tile hero span-7">${tileHead(label, "01")}${body}</section>${picture}
<section class="tile span-5" id="how-it-works">${tileHead("What happens when you press Install", "02")}<ol class="steps"><li><b>1</b><p><strong>Say yes at Cloudflare.</strong> Sign in and allow the installation.</p></li><li><b>2</b><p><strong>Choose a password.</strong> It protects your own control panel.</p></li><li><b>3</b><p><strong>Connect your AI app.</strong> ${state.automaticKey ? "Paste one address into Claude or ChatGPT." : "Your Publisher shows you how, and how to add a key from Cloudflare."}</p></li></ol></section>
<section class="tile span-3" id="before-you-install">${tileHead("What you need", "03")}<dl class="facts"><div><dt>A Cloudflare account</dt><dd class="small muted">The free plan works. <a href="https://dash.cloudflare.com/sign-up">Create one</a></dd></div><div><dt>Claude, ChatGPT or similar</dt><dd class="small muted">It must let you add your own connector.</dd></div><div id="missing-publishing-key"><dt>Asked for a missing key?</dt><dd class="small muted"><a href="${docs}#publishing-key">Here is where it goes</a></dd></div></dl></section>
<section class="tile span-4 yours">${tileHead("Yours, not ours", "04")}<p>Jumper sets everything up in your Cloudflare account, then leaves. Our access is deleted when the installation ends.</p><div class="seal"><img class="cloudflare-badge" src="/design/cloudflare-badge.png" width="254" height="88" alt="Protected by Cloudflare"><p class="small muted">Your websites keep running without us. Your chats stay private.</p></div></section></div>`,
    200,
    working,
  );
}

export function installationError(
  message: string,
  status: number,
  csrf?: string,
) {
  return installerPage(
    "Installation needs attention",
    `<div class="grid"><section class="tile hero span-7">${tileHead("Installation paused")}<h1 class="big">Let’s get you<br>back on track.</h1><p class="lead" role="alert">${e(message)}</p><div class="hero-action"><a class="button" href="/">Back to the installation</a>${csrf ? form("/restart", csrf, `<button class="button line">Start a new installation</button>`) : ""}</div>${csrf ? '<p class="small muted">Starting again forgets the earlier approval. Anything already created in your Cloudflare account stays there.</p>' : ""}</section>${picture}</div>`,
    status,
  );
}
