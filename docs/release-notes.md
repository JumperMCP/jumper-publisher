# 0.1.35 — Choose who can open a website

- **Private websites.** Under Manage, **Who can open this?** limits a website to people you name. They enter their email address and a code that Cloudflare sends them, and need no account. Everyone else stays out, also from single pictures and files. You can also ask your AI app to do it.
- **Publisher checks it for you.** After each change it opens the website like a stranger would. If it gets in, it takes the website offline until the sign-in works.
- **A one-time setup.** Private websites need Cloudflare's free Zero Trust and a new publishing key with two more permissions. Publisher shows you both steps when you first make a website private. If all your websites stay public, you don't need to do anything.
- **Removing someone takes effect right away.** Everybody on that website then signs in again, and the removed person can't. Otherwise a sign-in lasts 24 hours.
- **You stay in control.** AI apps can change the list of people, but only you can open a private website to everyone again.

Existing connections, websites and settings stay in place. Refresh or reconnect Publisher in your AI app so it loads the new tool. No migration, credential, or origin changes.

# 0.1.34 — See what changed, and protection from old copies

- **Versions.** Manage now shows which version each change started from, which files were edited, added or removed, and when.
- **Protection from old copies.** If an AI app replaces a file that has changed before without showing that it read the current one, the change stays private with a warning. This also covers ZIPs of an outdated folder.
- **Schedule a time to go offline.** Choose under Manage when a website goes offline, or ask your AI app to set it. Your files and earlier versions stay, and you can change or cancel the time until then.
- **Checks before publishing.** Publisher looks for common slips, such as access keys, photos that reveal where they were taken, missing files, leftover fill-in text and forms that send replies nowhere. If it finds one, the change stays private until you fix or approve it. The checks can't catch everything.
- **Invite someone to help.** Send someone a link under Manage and ask them to check a page. They can say it looks good, leave a note or suggest wording right on a preview of the page. Your AI app can read their reply to you. Nothing goes online until you publish it. Invitations stay off until you create the first one.
- **Hand over a website.** Send a private copy of a website to someone else's Publisher, under Manage. They can try a first change before they sign up. You check the file list and a short code before anything is sent, and your own website stays online. Both sides need this version, and earlier versions of the website don't move along.
- **No more false key alert.** After a single refusal by Cloudflare, the control panel kept saying the publishing key was missing, even though websites went online, and it hid the update button. The alert now clears as soon as Cloudflare accepts the key again, says "refused" when a key is stored, and leaves the update button in place.
- **Readable "What’s new?" button.** Its text was white on white in the red update box.
- **Security update.** Updated the Zod library, so oversized lists sent by an AI app are refused before they can use up memory.

Existing connections, websites and settings stay in place. If your AI app keeps getting the old copy warning, refresh or reconnect Publisher in that app so it loads the updated tools. No migration, credential, or origin changes.

# 0.1.33 — Clearer labels for AI apps

- **Only public changes count as destructive.** Publisher tells AI apps that publishing, restoring a version and taking a website offline are destructive, because they change what is public. Staging files for a draft was labeled destructive too, so some apps asked for permission every time. Drafts, edits and uploads stay private until you publish.

Existing connections, websites and settings stay in place. No migration, credential, or origin changes.

# 0.1.32 — Muse's connector review can sign in

- **Muse's connector review can sign in.** Muse's review registers with `https://platform.muse.ai/oauth/credential-test/callback` and `https://muse.ai/api/hatch/oauth/callback`, which Publisher refused. Both are now built in, so an update enables them without editing Worker variables.

Existing connections, websites and settings stay in place. No migration, credential, or origin changes.

# 0.1.31 — Your version after checking for updates

- **Your version is always shown.** When a check finds nothing newer, the Updates panel now shows the version you run and "Up to date: this is the newest version". Before, it said only "Up to date", without the version.
- **Checking shows that it ran.** The panel adds "Last checked" with the time, so each press of **Check for updates** visibly updates it.
- **Directory check.** Publisher answers Meta Muse's second ownership check. It still answers only the checks issued to Jumper MCP, with one fixed public line each.

Existing connections, websites and settings stay in place. No migration, credential, or origin changes.

# 0.1.30 — Icon and name in your AI apps

- **Your Publisher's icon shows up.** Publisher now serves its icon at `/favicon.ico` and `/icon.png` without sign-in, so AI apps and directories can show it next to your connection. Before, the icon address asked for sign-in, so apps showed none.
- **A clearer name.** Publisher introduces itself to AI apps as "Jumper Publisher" (it said "Personal Publisher"), with a link to its website. The name you gave a connection in your AI app stays as it is.
- **Directory check.** Publisher answers Meta Muse's ownership check at `/.well-known/muse-challenge/…` with one fixed, public line of text. It reveals nothing about your Publisher or your websites.

Existing connections, websites and settings stay in place. No migration, credential, or origin changes.

# 0.1.29 — New design, undo and put back online

- **New design.** Everything is visible on one screen, in plainer words. Details open in a window on top.
- **Undo.** Bring back the version before the last change, right from the control panel.
- **Put back online.** A website you took offline returns with one click, at the same address and with the same content.
- **Copy.** Copy the connection address, a website's address or the details for support with one click.
- **An easier publishing key.** The button opens Cloudflare's form already filled in.
- **Live progress.** The control panel updates by itself while a website goes online.
- **Deleting** now asks you to type the word delete instead of the project ID.
- **New names.** "AI connections" is now "Your AI apps", "Recent operations" is "Recent activity", and "Revoke" is "Disconnect".

Existing connections, websites and settings stay in place.

# 0.1.28 — Gemini web registration

- **Gemini custom apps.** Publisher accepts Google's six callback URLs for a single custom connector. In Gemini, open **Connectors → Custom**, paste your Publisher URL ending in `/mcp` and leave the advanced OAuth fields blank. Sign in on your Publisher and approve access.
- **Connection diagnostics.** **AI connections → Last refused sign-in** now shows up to six callbacks so you can check the full set from Gemini.

Existing connections and Worker settings stay in place.

# 0.1.27 — Grok can connect

- **Grok can sign in.** Grok's custom connectors (grok.com → Plugins → New Connector → Custom) return to `https://grok.com/connectors-oauth-exchange-code/`, which Publisher refused. It is now built in, so an update enables it without editing Worker variables.

No migration, credential, or origin changes.

# 0.1.26 — ChatGPT ZIP attachments accepted

- **ChatGPT's file hosts are approved.** Attached ZIPs and files from ChatGPT are downloaded from regional hosts such as `sdmntpreastus.oaiusercontent.com`, which Publisher refused because `FILE_DOWNLOAD_HOSTS` was empty. All subdomains of `oaiusercontent.com` are now built in as `*.oaiusercontent.com`, so an update enables them without editing Worker variables and other regions work too. `FILE_DOWNLOAD_HOSTS` still adds hosts and accepts the same `*.` form.
- **Still strict.** A `*.` entry matches subdomains only: `oaiusercontent.com` itself, look-alikes such as `evil-oaiusercontent.com`, other ports and plain HTTP are refused, and every redirect is checked against the same list.

No migration, credential, or origin changes.

# 0.1.25 — clearer refusal of attached files

- **Rejected file hosts are named.** When an attached ZIP or file comes from a host Publisher has not approved, the error now names that host (hostname only, never the signed address) and says that ZIPs and single files use the same check, so switching between them does not help. It points to an upload link or inline text instead. Before, the message was generic and AI apps retried the same download.
- **ChatGPT attachments.** ChatGPT's download host was not approved. The hostname in this error identified it as `sdmntpreastus.oaiusercontent.com`; 0.1.26 approves it and its sibling regions (see above). ChatGPT can also use `create_upload` from a cloud environment with unrestricted network access (or one that includes your Publisher address).

No migration, credential, or origin changes.

# 0.1.24 — Cursor and Grok Bot can connect

- **Cursor on the web, Cursor Cloud Agents and Grok Bot can sign in.** Their callback `https://www.cursor.com/agents/mcp/oauth/callback` is now built in, so an update enables it without editing Worker variables.
- **Cursor desktop app.** It registers that callback together with `http://localhost:8787/callback`, so it also needs **Allow AI apps on this computer** under **AI connections**, like Claude Code.

No migration, credential, or origin changes.

# 0.1.23 — Antigravity stays connected

- **No more failing background stream.** MCP clients may open a background event stream with a GET request. Publisher has no such stream, but it answered with one and closed it at once, so clients retried. Antigravity gave up after five tries and marked Publisher as failed ("standalone SSE stream: exceeded 5 retries without progress"), even though sign-in and tools worked. Publisher now answers `405 Method Not Allowed`, which tells clients there is no stream. ChatGPT, Claude and other clients already handle this.

No migration, credential, or origin changes.

# 0.1.22 — Muse can use the tools

- **Muse's tool calls are accepted.** Publisher refused every MCP request that carried an `Origin` header from another site with `403 Unexpected origin`, before checking the sign-in. Muse sends one, so it could connect but not list or call tools. The MCP endpoint now accepts any `Origin`, because it only accepts access tokens, never browser cookies. The control panel and sign-in pages still refuse requests from other sites.

No migration, credential, or origin changes.

# 0.1.21 — Muse sign-in fix

- **Muse can finish connecting.** After you press **Allow project access**, Publisher now shows a short "Returning to your AI client" page that forwards the browser to the AI client, instead of redirecting straight away. Muse's callback forwards again to a second address (agent.meta.ai → muse.ai), and the browser blocked that second hop after the approval form. Muse never got its sign-in code, and pressing Allow again showed "This authorization was not started in this browser". ChatGPT, Claude and other clients work as before.
- **Leftover Muse entries.** Each blocked attempt still created an entry under **AI connections → Connected apps** ("not used yet"). Revoke those, then connect again from Muse.

No migration, credential, or origin changes.

# 0.1.20 — Antigravity and Muse can connect

- **Google Antigravity and Meta Muse can sign in.** Their callbacks `https://antigravity.google/oauth-callback` and `https://agent.meta.ai/api/hatch/oauth/callback` are now built in, next to ChatGPT and Claude, so an update enables them without editing Worker variables. Callbacks stay exactly allowlisted and PKCE S256 stays required.
- **Settings.** The Cloudflare settings panel is now called **Settings**.

No migration, credential, or origin changes.

# 0.1.19 — Tweak cockpit wording

- Better wording in Publisher cockpit

# 0.1.18 — change your owner password

- **Change owner password.** In **Cloudflare settings → Change owner password**, enter your current password and a new one (12–256 characters). Wrong current passwords count toward the same limit as sign-in: 10 tries per 15 minutes.
- **Everyone else is signed out.** A password change ends every other browser session and revokes every connected AI app, so access shared with someone else (for example a reviewer) ends with the old password. You stay signed in. Reconnect the AI apps you still use.
- **Password recovery also clears AI connections.** Resetting a lost password from the Cloudflare dashboard already blocked existing AI apps; they are now also removed from **AI connections → Connected apps** instead of lingering there.

No migration, credential, or origin changes.

# 0.1.17 — release channel with rollback protection

- **Updates without editing Cloudflare settings.** Publishers now follow the release channel `https://publisher.jumpermcp.dev/releases/`, which always serves the newest signed release. **Check for updates** offers each new release; you still review and approve every update. New installations use the channel automatically. To switch an existing installation once, set the Worker variable `RELEASE_BASE_URL` to `https://publisher.jumpermcp.dev/releases/`.
- **No rollbacks from the channel.** The Publisher refuses a channel release older than the one installed. A release host that was taken over can then only withhold updates, not push an old version back. Signatures are checked as before. Pointing `RELEASE_BASE_URL` at a numbered release folder still pins that version on purpose, for recovery.

No migration, credential, or origin changes.

# 0.1.16 — upload links for images, ZIPs and large files

- **New tool `create_upload`.** An AI app with a shell or code sandbox, such as Claude Code or Claude with code execution, asks for a one-time upload link and sends the file's bytes there directly (`curl -X PUT --data-binary @FILE …`). It then passes the returned `upload_id` in `uploads` to `stage_project` or `publish_project`. Images, ZIPs and big text files no longer have to pass through the chat, which made them impossible before.
- **Limits.** Each link works once and expires after 10 minutes. A single file can be up to 10 MiB and a ZIP up to 25 MiB, and at most 20 uploads (100 MiB) can wait at a time. Unused uploads are removed after an hour. Uploads only fill a private draft; nothing becomes public without a publish.
- **Clear error instead of a silent no-op.** `file_path` without an attached file used to stage nothing without saying so. It now explains that `create_upload` is the way to send a file.

No migration, credential, or origin changes.

# 0.1.15 — Claude sign-in fix and refused sign-in details

- **Claude can register.** Claude.ai registers as a client with a client secret, which 0.1.14 refused ("Couldn't register with … sign-in service"). Apps that return to a hosted callback (ChatGPT, Claude) may now register with or without a secret. Callbacks stay exactly allowlisted, PKCE S256 stays required, and apps on your computer (localhost callbacks) still register without a secret.
- **Last refused sign-in.** When the Publisher refuses an app's registration, AI connections shows what the app sent: its name, callback and client authentication method. Nothing secret is stored.

No migration, credential, or origin changes.

# 0.1.14 — Claude connectors and per-app access

- **Claude on the web, Desktop and mobile can connect.** The Claude connector callback `https://claude.ai/api/mcp/auth_callback` is now built in, next to the ChatGPT callback. Both are part of the code, so an update enables them even when the Worker variables are older than this release.
- **`CHATGPT_CALLBACKS` is renamed `ALLOWED_CALLBACKS`.** It now only adds extra callbacks to the built-in ones. Existing installs keep their `CHATGPT_CALLBACKS` value, and it is still read when `ALLOWED_CALLBACKS` is not set.
- **AI connections panel.** The cockpit panel "ChatGPT connection" is now "AI connections". It lists every connected AI app with where it signs in from, the approval date and the last use, and has a **Revoke** button for each one. Revoking signs out that app only. Resetting the password still signs out all of them.
- **Sign-in from apps on your computer is a cockpit switch.** Claude Code and other local apps sign in through a `localhost` callback. The owner can now turn this on and off under AI connections → AI apps on this computer. The `ALLOW_LOOPBACK_CALLBACKS=true` Worker variable still forces it on.
- **Tool titles.** Every MCP tool now has a human-readable title, which the Claude connector directory requires.

No migration, credential, or origin changes.

# 0.1.13 — opt-in sign-in for local AI clients

The Publisher can now accept sign-in from MCP clients that run on your own computer, such as coding agents in a terminal. These clients receive the sign-in result on a `localhost` address with a changing port. This is off by default. To turn it on, set the text variable `ALLOW_LOOPBACK_CALLBACKS` to `true` in the Publisher Worker's Cloudflare settings (Settings → Variables and Secrets). Publisher updates keep this setting.

When it is on, loopback callbacks (`http://localhost`, `127.0.0.1`, `[::1]`, any port) are accepted at registration, on the approval page and at approval. The rules are unchanged otherwise: public client, PKCE S256, and no credentials, query or fragment in the callback. When it is off, such a client is refused with a message naming the setting. For a local callback, the approval page warns that any program on that computer can open it, so approve only a sign-in you just started yourself. The approval page now says "your AI client" instead of ChatGPT. The configured ChatGPT callback is unchanged.

No migration, credential, or origin changes.
