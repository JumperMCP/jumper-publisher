import { loopbackCallback } from "./oauth-policy";
import { escapeHtml as e, form, hidden } from "./ui";

const passwordFields = (id: string, label: string) =>
  `<div class="stack"><label for="${id}">${label}</label><input id="${id}" class="field" type="password" name="password" minlength="12" maxlength="256" autocomplete="new-password" aria-describedby="${id}-help" required><p id="${id}-help" class="small muted">At least 12 characters. Let your browser or password manager save it.</p></div>`;

export function ownerSetup(origin: string, token: string, recovery: boolean) {
  return `<p class="lead">${recovery ? "Pick a new password for your Publisher. All AI apps are signed out afterwards, and you connect the ones you still use again." : "It opens your Publisher. You need it for this page and each time you connect an AI app."}</p><form method="post" class="stack">${hidden("token", token)}${passwordFields("owner-password", recovery ? "New password" : "Owner password")}<p><button class="button main">${recovery ? "Save new password" : "Save and open my Publisher"}</button></p></form><p class="small muted">Save this address as a bookmark: <strong>${e(new URL(origin).hostname)}</strong></p>`;
}
export const setupHelp = `<h2>Good to know</h2><dl class="lines"><div><dt><strong>Is this a Jumper MCP account?</strong></dt><dd class="muted">No. The password stays in your own Cloudflare account. We never see it and cannot reset it for you.</dd></div><div><dt><strong>What makes a good one?</strong></dt><dd class="muted">Length. Four unrelated words are easy to remember and hard to guess.</dd></div><div><dt><strong>What if I lose it?</strong></dt><dd class="muted">You can set a new one from your Cloudflare account. <a href="https://github.com/JumperMCP/jumper-publisher/blob/main/docs/recovery.md">Here is how</a>.</dd></div></dl>`;

export function ownerLogin(returnTo = "/", error = "") {
  const destination =
    returnTo.startsWith("/authorize?") ||
    returnTo === "/receive" ||
    /^\/give\?project=[a-f0-9-]+$/.test(returnTo) ||
    /^\/invitations\?id=[a-f0-9-]+$/.test(returnTo)
      ? returnTo
      : "/";
  return `<p id="last-activity" class="muted" hidden></p><p class="lead">Use the password you chose when you set up this Publisher.</p>${error ? `<p class="warning" role="alert">${e(error)}</p>` : ""}<form method="post" action="/login" class="stack">${hidden("return_to", destination)}<label for="login-password">Owner password</label><input id="login-password" class="field" type="password" name="password" autocomplete="current-password" required autofocus><p><button class="button">${destination === "/" ? "Sign in" : "Continue"}</button></p></form>`;
}

// Opens Cloudflare's own token form with the one permission Publisher needs already chosen.
// Private websites need two more; only owners who want those are asked for them.
export function keyFormUrl(account: string, sharing = false) {
  return (
    "https://dash.cloudflare.com/profile/api-tokens?" +
    new URLSearchParams({
      permissionGroupKeys: JSON.stringify([
        { key: "workers_scripts", type: "edit" },
        ...(sharing
          ? [
              { key: "access", type: "edit" },
              { key: "access_acct", type: "edit" },
            ]
          : []),
      ]),
      accountId: account,
      zoneId: "all",
      name: sharing ? "Publisher private websites" : "Publisher websites",
    })
  );
}
export function keyDialog(account: string, csrf: string, sharing = false) {
  return `<p>The key lets this Publisher put websites online for you. You make it once, at Cloudflare. It takes about a minute.</p>
<ol class="steps"><li><b>1</b><div class="stack"><p>Open Cloudflare. We filled in the form for you.</p><p><a class="button line" href="${e(keyFormUrl(account, sharing))}" target="_blank" rel="noreferrer">Open the form at Cloudflare</a></p></div></li><li><b>2</b><p>Choose <strong>Continue to summary</strong>, then <strong>Create Token</strong>.</p></li><li><b>3</b><p>Cloudflare shows a long code once. Copy it, come back and paste it here.</p></li></ol>
${form("/credentials", csrf, `<div class="stack"><label for="cloudflare-token">Publishing key</label><input id="cloudflare-token" class="field" type="password" name="token" autocomplete="off" aria-describedby="key-help" required><p id="key-help" class="small muted">Cloudflare calls it an API token. It is stored encrypted in your own account. Never paste it into a chat.</p><p><button class="button">Save key</button></p></div>`)}
<details class="small"><summary>The form at Cloudflare is empty?</summary><ol class="numbered"><li>Choose <strong>Create Token</strong>, then <strong>Create Custom Token</strong>. Name it “Publisher websites”.</li><li>Under Permissions choose <strong>Account</strong>, <strong>Workers Scripts</strong>, <strong>Edit</strong>. If you see the newer Workers roles instead, choose <strong>Workers</strong>, <strong>Admin</strong>. <a href="https://developers.cloudflare.com/workers/authorization/workers/" target="_blank" rel="noreferrer">Cloudflare’s guide</a></li>${sharing ? `<li>${accessPermissions}</li>` : ""}<li>Under Account Resources choose <strong>Include</strong>, <strong>Specific account</strong> and the account with this ID: <code>${e(account)}</code></li></ol></details>`;
}
const accessPermissions =
  "For private websites also add <strong>Account</strong>, <strong>Access: Apps and Policies</strong>, <strong>Edit</strong> and <strong>Account</strong>, <strong>Access: Organizations, Identity Providers, and Groups</strong>, <strong>Edit</strong>.";

// Shown instead of an error when Cloudflare is not ready for private websites. It keeps the
// list of people, so the owner continues where they stopped.
export function sharingSetup(input: {
  account: string;
  csrf: string;
  /** The key lacks a permission; otherwise only Zero Trust is missing. */
  key: boolean;
  project: string;
  base: string;
  expected: string;
  readers: string;
  error?: string;
}) {
  const fields =
    hidden("project", input.project) +
    hidden("base", input.base) +
    hidden("expected", input.expected) +
    hidden("readers", input.readers) +
    hidden("again", "1");
  const zeroTrust = `<div class="stack"><p><strong>Turn on Zero Trust.</strong> That is Cloudflare’s name for the sign-in. Pick any team name and the <strong>Free</strong> plan. Cloudflare asks for a payment method, but the Free plan costs nothing.${input.key ? " Already done? Skip this step." : ""}</p><p><a class="button line" href="https://dash.cloudflare.com/${e(encodeURIComponent(input.account))}/one" target="_blank" rel="noreferrer">Open Zero Trust at Cloudflare</a></p></div>`;
  const main = `<p class="lead">Cloudflare checks who may open your website. You set that up once, and it then works for all your websites. Nothing has changed yet.</p>${input.error ? `<p class="warning" role="alert">${e(input.error)}</p>` : ""}`;
  const later = '<p class="small muted"><a href="/">Not now</a></p>';
  if (!input.key)
    return {
      main: `${main}${zeroTrust}${form("/sharing", input.csrf, fields + '<p><button class="button">Done, make it private</button></p>')}${later}`,
      aside: sharingHelp,
    };
  return {
    main: `${main}<ol class="steps"><li><b>1</b>${zeroTrust}</li></ol>${later}`,
    aside: `<ol class="steps"><li><b>2</b><div class="stack"><p><strong>Make a new key.</strong> Your current one can put websites online, but not decide who opens them. We filled in the form. Choose <strong>Continue to summary</strong>, then <strong>Create Token</strong>, and copy the code.</p><p><a class="button line" href="${e(keyFormUrl(input.account, true))}" target="_blank" rel="noreferrer">Open the form at Cloudflare</a></p>${form("/sharing", input.csrf, fields + `<div class="stack"><label for="sharing-token">New publishing key</label><input id="sharing-token" class="field" type="password" name="token" autocomplete="off" aria-describedby="sharing-help" required><p id="sharing-help" class="small muted">It replaces your current key and is stored encrypted in your own account. Never paste it into a chat.</p><p><button class="button">Save key and make it private</button></p></div>`)}<details><summary>The form is empty?</summary><p class="small">Give the key <strong>Workers Scripts</strong>, <strong>Edit</strong>. ${accessPermissions}</p></details></div></li></ol>`,
  };
}
const sharingHelp = `<h2>Good to know</h2><dl class="lines"><div><dt><strong>What do my visitors do?</strong></dt><dd class="muted">They enter their email address and type in the code Cloudflare sends them. They need no account.</dd></div><div><dt><strong>How many people?</strong></dt><dd class="muted">The Free plan covers 50 people across all your websites.</dd></div><div><dt><strong>Who sees the addresses?</strong></dt><dd class="muted">You, the AI apps you connected, and Cloudflare. They stay in your own account.</dd></div></dl>`;

export function passwordDialog(csrf: string) {
  return `<p>This signs out every other browser and every connected AI app. You connect the ones you still use again.</p>${form("/password", csrf, `<div class="stack"><label for="current-password">Current password</label><input id="current-password" class="field" type="password" name="current" autocomplete="current-password" required>${passwordFields("new-password", "New password")}<p><button class="button">Change password</button></p></div>`)}`;
}

export function consentPage(
  name: string,
  callback: string,
  handle: string,
  csrf: string,
) {
  return `<p class="lead">It can then see your websites, change them and put new ones online. What it publishes is public, unless you choose who can open it.</p>${loopbackCallback(callback) ? `<p class="warning"><strong>This sign-in returns to a program on the computer you are using now</strong>, not to a website. Any program on this computer can open this page.</p>` : ""}<p>Continue only if you started this yourself a moment ago. The name “${e(name)}” is what the app calls itself.</p>${form("/authorize", csrf, hidden("handle", handle) + `<div class="answers"><button class="button" name="decision" value="approve">Allow</button><button class="button line" name="decision" value="deny">Do not allow</button></div>`)}<p class="small muted">Returns to: <code>${e(callback)}</code></p>`;
}
export const consentHelp = `<h2>Good to know</h2><dl class="lines"><div><dt><strong>What can it not do?</strong></dt><dd class="muted">It cannot delete websites for good, change your password or see your publishing key.</dd></div><div><dt><strong>Can I change my mind?</strong></dt><dd class="muted">Yes. Open your Publisher, go to Your AI apps and choose Disconnect.</dd></div><div><dt><strong>Is my chat public?</strong></dt><dd class="muted">No. Only the pages you ask it to publish.</dd></div></dl>`;
