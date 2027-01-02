# Jumper Publisher

Ask Claude, ChatGPT or another AI agent to create a web page. Once done, you receive a public URL where it is hosted.  

Come back weeks later in a new chat to make changes the the website, even in a different AI agent. The website lives in **your own Cloudflare account** (free or paid). **Publisher** is your perfect solution for personal pages and small projects that need to be visible right away.

You already swapped coding for prompting. Publisher drops the next chore: downloading files, finding a host, and uploading again for every small fix.

* **Install now:** [publisher.jumpermcp.dev](https://publisher.jumpermcp.dev/)
* **Docs:** [jumpermcp.dev/publisher/docs](https://jumpermcp.dev/publisher/docs/) 
* **Privacy:** [jumpermcp.dev/publisher/privacy](https://jumpermcp.dev/publisher/privacy/) 
* **Support:** support@jumpermcp.dev
* **Example site:** [pants-math.snlr308.workers.dev](https://pants-math.snlr308.workers.dev/)

<br />

![From chat to public website: you ask your AI client, your Publisher in your Cloudflare account puts the site online, and the Cockpit lets you manage, undo and update.](marketing/pipeline-diagram/pipeline-clean.png)

<br />


## What Publisher does

You ask your AI client: *"Create a website about a new science called Pants Math, with a widget where visitors test pants hypotheses, and publish it."* It creates the website, hands it to your Publisher, and replies to you with an address like `https://pants-math.<your-name>.workers.dev`

A month later, in a fresh chat, maybe on your phone, maybe in Claude instead of ChatGPT: *"Make the pants-math background blue."* The AI finds the site, changes only the background, and republishes at the same address. Don't like the background after all? Ask it to undo.

You're cutting out the middleman: No GitHub needed, or other file host, or terminal, or build step, or AI provider API key.

## Videos

| [How to install (one-time)](https://www.youtube.com/watch?v=s7Oz0lrCuuE) | [How to use](https://www.youtube.com/watch?v=P0WYFshgFnc) |
|:-:|:-:|
| [![How to install the Publisher plugin](https://img.youtube.com/vi/s7Oz0lrCuuE/hqdefault.jpg)](https://www.youtube.com/watch?v=s7Oz0lrCuuE) | [![Everyday use of the Publisher plugin](https://img.youtube.com/vi/P0WYFshgFnc/hqdefault.jpg)](https://www.youtube.com/watch?v=P0WYFshgFnc) |


## Screenshots

<table>
<tr>
<td><img src="marketing/screenshots/Punlisher-install-page.png" width="166px" alt="Publisher install page" /></td>
<td><img src="marketing/screenshots/Punlisher-cockpit.png" width="166px" alt="Publisher Cockpit" /></td>
<td><img src="marketing/screenshots/01_workflow_API-token-not-set-yet.png" width="166px" alt="API token not set yet - error" /></td>
<td><img src="marketing/screenshots/02_workflow_API-token-has-been-set-work-continues.png" width="166px" alt="Working with Publisher in ChatGPT" /></td>
</tr>
</table>

## What you need

- Cloudflare account, *free or paid* (the Publisher creates Workers and KVs there on your behalf)
- AI agent/s

### Examples for AI agents that work with Jumper Publisher

- ChatGPT, *free or paid*, see [ChatGPT install](#chatgpt)
- Claude (web, Desktop, mobile, Claude Code), see [Claude install](#claude)
- [Codex install](#codex)
- [Cursor](#cursor)
- [Grok Bot](#grok-bot)
- [Gemini on the web](#gemini-web)
- [Gemini CLI](#gemini-cli)
- [Antigravity](#antigravity)
- [Muse](#muse)
- [VS Code](#vs-code) and other clients that read from the official registry
- Any other MCP-capable agent

## How to install (once)

1. Open [publisher.jumpermcp.dev](https://publisher.jumpermcp.dev/), choose **Install on my Cloudflare**, and sign in to Cloudflare. If you're interrupted, the installer resumes where it stopped.
2. Open the setup link the installer shows you and create your password. The link is single-use and expires quickly, so nobody else can claim your Publisher.
3. In your Publisher, choose **Add your key → Show me how**. It opens Cloudflare's API token form already filled in (**Edit** permission for **Workers Scripts**). Create the token and paste it *only* in the Publisher, never into a chat. This API token connects your Publisher with your Cloudflare. Jumper MCP (from where you started the installer) will not get to know it.
4. Add Publisher to your AI agent, using the *Connection address* (MCP URL) from **Your AI apps** in your Publisher, including `/mcp` at the end. Your agent will prompt you to authenticate, using your owner password. Details below, per agent vendor.

## How to use (daily)

Prompt away to create new websites. Reference your Publisher plugin to have the result published. To find an old website, paste its name, project ID, or URL into any connected AI client. It will use Publisher to find the project, without you having to look for the original conversation. Ask to undo, and the previous version goes back online.

Your Publisher cockpit lists every site. From there you can undo the last change, take a site offline and put it back online, export, delete, and update the Publisher itself. If the agent tries to rewrite far more or far less than you asked for (the classic "rest of the code unchanged"), Publisher flags it instead of publishing. Multiple chats editing the same site can't silently overwrite each other (use case: project open in phone session as well as desktop session).

### Take a site offline automatically

Ask your AI, *“Take the party invitation offline on January 3 at 8 pm New York time.”* Or open **Manage → Schedule a time to go offline** in your Cockpit. Check the displayed time. You can change it or select **Keep online** before takedown begins.

Sites stay online by default. Edits and undo keep the deadline. Publisher uses its existing background alarm to turn off the managed workers.dev address, even after the chat closes. It keeps your files and history. **Put back online** gives the site a fresh start without the previous deadline.

Allow time for Cloudflare to apply the change. Publisher retries failures and shows overdue takedowns in the Cockpit. Check any custom domains or routes you configured separately. To limit who can open a site, see below.

For agents, call `get_project` after publication and then `set_expiration` with the project ID, current head as `base_revision`, current `expires_at` as `expected` (null if absent), and a future ISO timestamp including a UTC offset as `at`. Set `at` to null to cancel. Reread after a conflict.

### Choose who can open a site

Sites are public unless you say otherwise. To share one with family, a client or a club, open **Manage → Who can open this?**, enter their email addresses and choose **Make it private**. Add yourself too. Or ask your AI, *“Only robin@example.org and I should be able to open the family photos.”*

Your visitors enter their email address on a Cloudflare page and type in the code they receive. They need no account. Everyone else stays out of the whole site, including single pictures and files.

**Set it up once.** The first time, Publisher shows you what is missing:

1. Turn on Zero Trust in your Cloudflare account. That is Cloudflare’s name for the sign-in. Pick a team name and the Free plan. Cloudflare asks for a payment method, but the Free plan costs nothing. It covers 50 people across your account.
2. Make a new publishing key. Besides **Workers Scripts**, it needs **Access: Apps and Policies** and **Access: Organizations, Identity Providers, and Groups** (all **Edit**). Publisher opens the form already filled in. If all your sites are public, your current key is enough.

**What to expect**

- A sign-in lasts 24 hours. When you remove someone, everybody on that site has to sign in again, and the removed person can’t. Anything they saved earlier stays with them.
- After a change, Publisher opens the site like a stranger would. If it gets in, it takes the site offline and tries again. If it can’t confirm that strangers are kept out, the site stays offline and the Cockpit tells you.
- A new site can be private from the start: ask your AI to make it private before it publishes.
- Only you can open a private site to everyone again, in the Cockpit. AI apps can change the list, but not remove it.
- A private site can’t be handed over. Someone you invite to help still sees the page you choose for them.
- Publisher never changes a sign-in you set up yourself in Cloudflare for the same site.
- Publisher adds “code by email” to your account’s sign-in methods. Other Cloudflare Access applications that accept every method will offer it too.

For agents: call `get_project`, then `set_readers` with the project ID, current head as `base_revision` (null before the first publication), current `readers` as `expected` (null if absent) and the complete new list as `readers`. The site is private once `get_operation` reports `published` and `reachable`.

--- 

## Installation details, per agent

### ChatGPT

The description above and the "daily use" video refer to chatgpt.com. Jumper Publisher is not found in OpenAI's official Plugin Directory. Tools are only accepted there that bring their own 3rd-party URL. However, Jumper Publisher does not direct your data to itself, it sends your data to _your URL_ instead. This is why you are adding your Publisher plugin manually, as shown in the video:

- At chatgpt.com, under Plugins, "Add --> Add Custom MCP Server".
- Provide your `publisher-xyz.xyz.workers.dev/mcp` URL.
- Save and let ChatGPT redirect you to your Publisher.
- Authenticate with your owner password.

### Claude

- Either: **Add Connector:** At [claude.ai](https://claude.ai), open **Settings → Connectors → Add custom connector** and paste the MCP URL from your Publisher's **Your AI apps** panel. Claude signs in through claude.ai and registers with a client secret. The connector is now also available in Claude Desktop, mobile and Claude Code.
- Plus, optionally: **Skill from the Claude Directory:** Add the ["Jumper Publisher" plugin](https://claude.ai/customize/plugins/id/6d1f0ebe-7960-4720-abda-e34ed8886194%40anthropic-plugin-directory?via=directory) in claude.ai under **Customize → Plugins**. It adds the `publish-website` Skill (publishing, editing, uploads, undo) to chat, Cowork and Claude Code, but no connection: add the connector above first. The directory doesn't accept per-user addresses, so the plugin can't bring your Publisher's URL along.
- Or: **Claude Code CLI with its own connection:** Instead of using claude.ai to create a Connector, you can sign in through `localhost` on your computer: 
  1. Enable this in your Publisher cockpit: **Settings → AI apps on this computer**. Any program on your computer can ask for access. Approve only sign-ins you just started. Then:
  1. Install the plugin. It adds the connection plus a Skill for publishing, editing, uploads and undo. Paste in your Claude Code CLI: `/plugin install jumper-publisher --marketplace JumperMCP/jumper-publisher`(paste your MCP URL when asked). Then:
  1. `/mcp` to sign in

#### Notes:

- **Images, ZIPs and large files:** 
  - Claude (via claude.ai): only sends text through its tools. For files, it asks your Publisher for a one-time upload link and sends the file there from its code sandbox or shell. The file never passes through the chat (preserving tokens). This needs **Settings → Capabilities → Code execution and file creation** switched _on_, **Allow network egress** _on_, and your Publisher's address under **Additional allowed domains** (your `publisher-….workers.dev` address). 
  - Claude Code CLI: needs nothing extra.
  - ChatGPT (chatgpt.com): attached ZIPs and files are fetched from ChatGPT's regional file hosts such as `sdmntpreastus.oaiusercontent.com`. Publisher approves all subdomains of `oaiusercontent.com` from 0.1.26 on. If you still see a "file host … has not been approved" error naming another host, report it. ChatGPT can also send site files as text, or use an upload link as with Claude: this needs a ChatGPT cloud environment whose network access is **unrestricted** or includes your `publisher-….workers.dev` address. A restricted environment cannot reach your Publisher. The upload-link route from ChatGPT is not yet verified.
- **Access:** Each sign-in appears under **Your AI apps → Manage** with the option to **Disconnect**.

### Codex

1. Allow sign-ins from your computer under **Settings → AI apps on this computer**. Codex signs in through `127.0.0.1` on your computer.
2. `codex mcp add publisher --url <your MCP URL>`
3. `codex mcp login publisher`, then sign in with your Publisher owner password and _approve_.

### Cursor

1. Add the plugin from `https://github.com/JumperMCP/jumper-publisher/tree/main/cursor`, choose **Add**, and set **PUBLISHER_URL** to your MCP URL.
2. Desktop app only: allow sign-ins from your computer under **Settings → AI apps on this computer**. Cursor on the web and Cloud Agents don't need this.
3. **Authenticate** each environment the plugin lists (**Cloud** and **Local** sign in separately), then sign in with your Publisher owner password and _approve_. If Local later shows "fetch failed", choose **Reload** and authenticate again.

### Grok Bot

- Grok Bot adds Publisher as a connector by MCP URL. It can't be edited after sign-in (only re-installed).
- In Grok Bot chat: **Plugins → New Connector → Custom**, paste your MCP URL and a name, sign in, _approve_.
- Dashboard (grok.com/dashboard/plugins): **Add → Custom MCP**, paste your MCP URL, sign in, _approve_.

### Gemini web

1. In Publisher, choose **Check for updates** and install 0.1.28 or later. Copy the **Connection address** under **Your AI apps**, including the final `/mcp`.
2. At [gemini.google.com](https://gemini.google.com/), open **Connectors → Custom**. Google also calls this [Connected Apps → Custom apps](https://support.google.com/gemini/answer/17209137). Paste the URL, leave the advanced OAuth fields blank and choose **Next**.
3. Sign in on your own Publisher page. Check the callback shown on the consent page and choose **Allow project access** for the connection you just started.
4. Back in Gemini, type `@`, select Publisher and ask it to list your projects. This checks the connection without publishing anything.

If automatic registration fails, refresh Publisher and check **Your AI apps → Show me where to paste it → Last refused sign-in**. Match the time to your attempt. Keep your password and Cloudflare token in Publisher.

### Gemini CLI

Not tested end to end yet.

1. Allow sign-ins from your computer under **Settings → AI apps on this computer**. Gemini CLI signs in through `localhost`.
2. `gemini extensions install https://github.com/JumperMCP/jumper-publisher`, and paste your MCP URL when asked for **Publisher MCP URL**.
3. Start `gemini`, run `/mcp auth publisher`, then sign in with your Publisher owner password and _approve_.

### Antigravity

#### Install directly:

- **Plugin** (MCP server plus `publish-website` skill): clone this repository, run `agy plugin install ./jumper-publisher/antigravity`, then in the CLI `/plugin` → **jumper-publisher** → **Configure MCP servers** and paste your MCP URL. Open `/mcp`, select **jumper-publisher_mcp** → **Authenticate**, sign in, approve, and paste the code from Google's page back into Antigravity.

#### Install from Antigravity Marketplace

- (submitted, pending)

### Muse

#### Muse (personal agent)

- Users cannot install plugins themselves.  
- Prompt Muse to install Publisher for you. It expects: the server address (your `publisher-xyz.xyz.workers.dev/mcp`), that it uses OAuth, and a URL _allow list_: your `publisher-xyz.xyz.workers.dev`.
- Muse then presents a "Connect" button to you, click and authenticate with your owner password.
- Recommended: Have Muse create a Skill named "Publisher" for itself, to make it easier to invoke the plugin.

#### Muse Code

- not tested

### VS Code 

VS Code and other clients that read the **Official MCP Registry**, fill from your own MCP address: 

- the 8 characters after "publisher"
- your workers.dev subdomain (default: Cloudflare username)


--- 

## Hand over a website

Your designer made a site. You want to keep working on it with your own AI.

1. The sender asks their AI “Help me hand over the party site” or chooses **Manage → Hand over**. They check the file list and send the invitation through your usual conversation. Keep this link private. It lets the holder see editable text from the start page.
2. Open the invitation. Visit the site or choose **Try a change** to rewrite one heading or paragraph before signing up. Keep the tab open while you set up your copy.
3. Choose **Install Publisher**, authorize Cloudflare and choose a password in this tab. Create and verify a free Cloudflare account first if you need one. Finish within an hour to return automatically with your wording intact. Connect your AI whenever you like. If you already have Publisher or switched tabs, reopen the invitation and choose **I already use Publisher**. Enter your Publisher address or its AI connection address.
4. In your own Publisher, check the sender and wording. Choose **Accept private copy**. Send the short code back through your usual conversation. The sender checks it against their screen and chooses **Send copy**.
5. Your site arrives privately with your change. Try “Open my copy of the party site. Change the RSVP date to Friday and show me first.” A fresh chat can find the project. You can also use **Manage → Publish copy** once your publishing key is connected.

The sender controls the original. **Check publication** shows the new address once the receiving Publisher confirms it is reachable. The sender can then take the old site offline. Custom domains and external services need separate arrangements.

### Handover pilot

Automatic return requires the updated installer and Publisher on both sides. The same tab holds the invitation and draft under the sending Publisher’s origin. The installer page carries only that origin, a random return identifier and an expiry in the browser. The installer server needs no handover records. After password setup, the tab returns to the sender’s Publisher and forwards the saved invitation to the new Publisher for review. The sender’s page can see the new Publisher address at that point. The recipient still chooses whether to request a copy. The sender still verifies the code.

**Sharing activity.** The control panel shows when someone selects **Open invitation** with a valid link. This records a single flag. It identifies neither a person nor visits to the published site. The sign-in page can resume an incoming invitation or show one general status from this tab’s last control panel view for up to an hour. Signing out clears the summary. Sign in for current details.

Both installations need this version and a standard Publisher workers.dev address. Invitations last seven days and cover one live static snapshot up to 8 MiB. Changing the source before delivery, going offline or recovering the sending account closes the invitation. The recipient can decline before delivery. Each side can retry an interrupted exchange. The recipient controls the delivered copy independently.

All current files transfer, including unlinked files, headers and redirects. Review the list and remove private material before starting. History, account credentials, AI connections and private replies stay in their original installation. Only accept sites from people you trust. The receiving installation checks the manifest and file hashes before importing. The original address stays with the sender.

The owner's `get_project` returns a `handover_url` for live sites. This opens an authenticated decision. Share the resulting invitation directly with the recipient and keep it out of chat. On receipt, `list_projects` and `get_project` expose the new private project with `received: true`, its editable `head` and `live: null`.

## Invite someone to help

Robin knows when swimming practice ends. You want to know whether the birthday party starts too early.

1. Open **Manage → Invite** on a live site. Choose the page, enter Robin’s name and ask “Could you check the time?” Select **Create invitation** and copy the link into your usual conversation.
2. Robin opens it in a browser and sends back a short code. Check that the codes match and that the reply came from Robin. Choose **Allow**. If someone else opened it, choose **Stop sharing** and start again.
3. Robin can tap **Looks good**, choose **Something’s wrong** to leave a note, or tap a specific passage to comment on it. Sending a reply closes access.
4. Open **Read reply** in the Cockpit or ask your connected AI “What did Robin say about the party?” You can discuss a change before deciding what to publish. **Dismiss reply** removes the answer from Publisher.

If Robin knows the right wording, tapping the words in the private preview and choosing **Suggest wording** opens just that passage. **Suggest several changes** opens the full list. Robin reviews the changes and chooses **Send for review**. You see the selected passage highlighted alongside the exact before and after wording and choose **Publish change** or **Decline**. After publication, **Manage → Undo** brings back the previous version.

The preview follows the saved HTML version. If the page says “Sunday” twice, tapping the second occurrence keeps that selection even when the phone and desktop layouts differ. Each proposal goes through the same version and owner checks as the plain text editor.

For new invitations, Publisher rebuilds a simplified layout from eligible passages, embedded styles, local stylesheets and small local pictures. The preview uses a script-free sandbox and a combined 384 KiB budget for linked files. External assets, controls and dynamic content can look different or be missing. **Show plain text** gives an alternative view. For a script-built page or a large file, Robin can open the live page and send a page note. The live site stays unchanged throughout the review.

The owner’s read-only `read_feedback` tool returns the current reply for one project, including the question, selected passage if any, page version and submission time. It also distinguishes a pending invitation from wording changes awaiting review. Notes can contain up to 1,000 characters. The helper sees that your AI can read their reply. Your AI receives the content when it retrieves the reply. Dismissing it leaves any copies in existing chats.

Creating the first invitation opts you in. You can turn off invitations in Settings. Unused links last a day. You have 15 minutes to compare codes. A paired invitation ends after seven days, including review time. A new version, taking the site offline or resetting owner access closes the invitation.

The pilot supports one invitation per site and one batch of up to five edits totaling 2,000 replacement characters. Publisher lists up to 100 plain headings and paragraphs on a static HTML page up to 128 KiB. Check **See exactly what they can edit** before sharing. The list comes from HTML, so styling or scripts may hide some passages on the live page. Helpers can keep text they see. Publisher keeps local invitation event records for 30 days.

### Testing optional AI connections

The browser works on its own. Helper AI connections start off. On a test installation, set the Worker variable `HELPER_AI` to `chatgpt` or `claude` to test each client separately. Both together use `chatgpt,claude`. The helper chooses **Use my AI**, adds the displayed `/help/mcp` address to their own account and approves in the browser where they accepted. This separate connection uses the `/help` issuer and the `suggest:write` scope. Keep invitation links in the original conversation.

Before enabling a client for users, verify pairing, consent, submission and owner review with a real hosted account. Check that submission and cancellation stop both tool calls and token refresh. Record the plan, model, browser and setup time. If the app cannot open the paired browser, finish the correction in the browser form.

## What Publisher can host

- Finished websites: HTML, CSS, JavaScript, images and other small files, loose or as a ZIP, with an `index.html`. React or Vue sites work if you upload the built output.
- Not supported: databases, large videos, or teams (multi-user per Publisher). 
- Hosting on your own domain: works if you tweak your Cloudflare. Uploaded files are served, never run (affects source code files).
- Limits: **20 websites**, 25 MB each, files up to 10 MB (Cloudflare free plan limit is 100 Workers against max 250 MB). The last 20 versions of each website is kept for _undo_.

## Cost and privacy

- Publisher is free and MIT licensed. 
- Publisher cannot read or edit your billing details. 
- Publisher shares your Cloudflare account's space and compute allowance with your other stuff that runs there.
- Your sites and their traffic never pass through Jumper MCP. Jumper MCP only provides the installer. 
- Existing sites keep working even if the installer goes down.
- Everything you publish is public, unless you [choose who can open it](#choose-who-can-open-a-site). The email addresses on that list stay in your Publisher and your Cloudflare account. AI apps you connected can read them.
- Your `workers.dev` address may include part of your name or email. This is controlled in your Cloudflare.
- Cloudflare's acceptable-use rules will apply to your site names, account verification, content etc.

## Troubleshooting

- **Name already taken by a previous project:** Your agent asks you for another name.
- **Published but not loading yet:** Try again in a few minutes; the upload itself probably succeeded.
- **Out of space:** You export and delete old sites. Live sites are never removed to make room.
- **Publishing event claims token is missing:** Grab a "Worker Scripts" API token from Cloudflare (permission _edit_), add it in your Publisher settings (step 3).
- **Publisher says the key is missing, but websites go online:** Versions before 0.1.34 can keep this alert after a single refusal by Cloudflare, and it can hide the update button. Save a new key once (step 3), then update.
- Also see: [recovery and uninstall](docs/recovery.md).

---

![Comparison of Publisher with WebsitePublisher.ai, ChatGPT Sites, Claude artifacts, Netlify Drop, Cloudflare upload, Git-based hosting, AI app builders and the Netlify MCP server across eight criteria. The same data follows as a text table.](marketing/comparison/comparison.png)

<details>
<summary>Above comparison in text format, with links: ...</summary>

## How it compares

<sub>✅ yes · 🟡 partly, or with conditions · 🔜 planned · ❌ no</sub>

| | Publish from your AI chat | Hosted in your own account | Quick to set up | Edit from a later chat | Version history / undo | Your own domain | Server code | Database |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| **[Publisher](https://publisher.jumpermcp.dev/)** (this project) | ✅ Claude, ChatGPT + MCP | ✅ Cloudflare | 🟡 one-time install | ✅ | ✅ last 20 | 🟡 manual today ¹ | 🔜 planned ² | ❌ |
| **[WebsitePublisher.ai](https://www.websitepublisher.ai/)** (hosted AI publisher) | ✅ many AI chats | ❌ their platform | ✅ sign in | ✅ | ✅ count by plan | 🟡 paid plans | 🟡 built-in only | ✅ |
| **[ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites)** (paid plans, private or public) | ✅ ChatGPT only ⁴ | ❌ OpenAI | ✅ none | ✅ | ✅ saved versions | ✅ | 🟡 JS/TS only | ✅ |
| **[Claude artifact](https://support.claude.com/en/articles/9547008-publish-and-share-artifacts)** (published link) | ✅ Claude only | ❌ claude.ai | ✅ none | 🟡 original chat | 🟡 | ❌ | 🟡 AI calls only | 🟡 paid plans, 20 MB |
| **[Netlify Drop](https://app.netlify.com/drop)** (drag and drop) | ❌ manual | ✅ once claimed ³ | ✅ none | ❌ re-upload | ✅ | ✅ | 🟡 not via Drop | 🟡 not via Drop |
| **[Cloudflare upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)** (dashboard direct upload) | ❌ manual | ✅ Cloudflare | ✅ dashboard | ❌ re-upload | ✅ | ✅ | 🟡 not via upload | 🟡 not via upload |
| **[Git-based hosting](https://developers.cloudflare.com/pages/configuration/git-integration/)** (GitHub Pages, Cloudflare, Netlify) | 🟡 repo-editing AI | 🟡 repo on GitHub | ❌ Git know-how | 🟡 via the repo | ✅ full history | ✅ | 🟡 depends on host | 🟡 depends on host |
| **[AI app builders](https://docs.lovable.dev/features/custom-domain)** (Lovable, Bolt, v0) | 🟡 their own chat | ❌ mostly theirs | ✅ sign up | ✅ in their editor | ✅ | 🟡 paid plans | ✅ | ✅ |
| **[Netlify MCP server](https://github.com/netlify/netlify-mcp)** (for coding tools) | 🟡 coding tools | ✅ Netlify | ❌ developer setup | 🟡 | ✅ | ✅ | ✅ | 🟡 |

<sub>¹ Attach a domain to the site's Worker in Cloudflare (Settings → Domains & Routes); the domain must be on Cloudflare. Doing this from the chat is planned.</sub><br>
<sub>² Sites are static today. Server code needs a chosen runtime, so it was left out of v1 and is planned. No database support.</sub><br>
<sub>³ Unclaimed Netlify Drop sites are deleted within an hour.</sub><br>
<sub>⁴ Workspace admins on Business and Enterprise can restrict publishing; Enterprise turns public publishing off by default.</sub><br>

</details>

Also see our **[getonup VS Publisher](https://getonup-vs-jumper.anita-nyc-tattoo.workers.dev/)** comparison

---

# Details

## Verification

Releases are signed and served from the installer domain ([release notes](docs/release-notes.md)). An independent tester on a separate Cloudflare account completed installation, owner setup, ChatGPT connection, publishing, and discovery plus editing from an unrelated smartphone session, and updated through several releases. Not yet measured: file and generated-image transfer from ChatGPT attachments, automatic creation of the publishing key (hence setup step 3), and free-plan CPU and memory under the maximum limits. Details: [acceptance ledger](docs/acceptance.md). To run your own installer: [operator runbook](docs/operator-setup.md).

## Architecture

```mermaid
flowchart LR
  Owner[Owner browser] -->|one-time Cloudflare OAuth| Installer[Jumper MCP installer]
  Installer -->|signed release + bounded credential handoff| Publisher[Owner Publisher Worker]
  ChatGPT -->|Publisher OAuth + selected artifacts| Publisher
  Owner -->|host-only session + origin + CSRF| Publisher
  Publisher --> DO[SQLite Durable Object: files, snapshots, operations, encrypted credential]
  Publisher --> KV[OAuth KV: client registrations and grants]
  DO -->|complete asset set, then activate| CF[Cloudflare API]
  CF --> Site[Separate public assets-only Worker]
  Visitors --> Site
```

Snapshots save to SQLite-backed Durable Object. KV holds only OAuth records. Each site is a separate assets-only Worker without Publisher credentials or bindings. Content and visitor traffic do not pass through the installer. Ordinary publishing does not call it. Revoking the Cloudflare OAuth app is different from installer downtime and can require reconnecting.

## Limits and serving rules

| Limit | Value |
| --- | --- |
| Projects / files per project | 20 / 100 |
| Uncompressed project / single file | 25 MiB / 10 MiB |
| Retained content incl. staging | 250 MiB, deduplicated |
| Publication history | Latest 20 successful snapshots |
| Abandoned candidate lifetime | 24 hours |
| Inline text per file / MCP request body | 256 KiB / 1 MiB |
| Text response | 16,000 characters, with continuation |

Static routing by default. `404.html` enables 404 behavior. SPA fallback must be explicit. `_headers` (relative paths) and `_redirects` (up to 100 relative-source rules) are validated and passed as direct-upload config, and kept in snapshots and exports. Unsupported syntax and `.assetsignore` are rejected.

## Security model

Report vulnerabilities privately; see [SECURITY.md](SECURITY.md).

- **Two separate authorizations.** Cloudflare authorization lets the Publisher deploy; Publisher OAuth lets ChatGPT reach projects. The [installer](src/installer/worker.ts) uses public-client PKCE S256, checks required scopes before provisioning, and erases its temporary credential when the installation completes or after one hour. Publishing then uses an account-scoped API token the owner enters on their own Publisher. The installer does not ask for token-creation rights unless `AUTOMATIC_KEY` is on; it is off until verified ([operator runbook](docs/operator-setup.md)).
- **Owner access** ([security.ts](src/security.ts)): single-use setup token, salted PBKDF2, throttling, expiring `__Host-` cookies, exact-origin and CSRF checks on writes (sibling sites are same-site). Credentials are AES-GCM encrypted with a key in Worker secrets; refreshes are serialized, replacements stored before use, and an interrupted rotation asks you to reconnect. Recovery invalidates sessions and MCP grants. Encryption at rest won't help against malicious Publisher code or a compromised account.
- **AI client access** ([oauth-policy.ts](src/oauth-policy.ts)). Hosted clients can register with or without a client secret. Publisher checks [Google's six relay routes](https://developers.google.com/connected-apps/mcp/oauth) for a single Gemini custom connector ID. Other hosted callbacks use exact built-in or configured URLs. Local sign-in is opt-in and requires a public client. Consent shows the self-reported name and actual callback. Publisher enforces registered redirect URIs, PKCE S256, token audience, scopes and the owner epoch. CIMD is off.
- **Private sites** ([audience.ts](src/audience.ts)). One Cloudflare Access application per site covers its Worker, including assets, and allows only the listed addresses through a one-time code. It is created and read back before any file is uploaded or the address is turned on. Publisher then requests the page and one other file without a sign-in; anything but a redirect to the account's own Access domain fails the check and turns the address off. While Cloudflare is still applying a new sign-in, such a check can find the site open for a few seconds. Removing an address revokes that application's sessions. `list_projects` and the activity log leave the addresses out.
- **Files** ([files.ts](src/files.ts)): operator-approved HTTPS hosts only (the list starts empty), redirects revalidated, deadlines and streaming byte limits. ZIPs: bounded expansion; traversal, symlinks, encryption, duplicate paths and build inputs rejected. Missing or expired references return an attach/export instruction, and binary assets leave via ZIP export rather than oversized tool output. Retrieved text is untrusted; MCP annotations guide the model but are no prompt-injection defense. Provider errors are sanitized; credentials and signed URLs are never logged.

## Data integrity

MCP and the owner UI share one [project layer](src/projects.ts). [Storage](src/store.ts) keeps immutable SHA-256-addressed 512 KiB chunks; a revision captures files and serving settings together, and capacity is checked inside the transaction. Patches apply only if every old string matches exactly once. A whole-file replacement that could be an old copy stays private with a warning until the sender returns the receipt from reading the current file, or acknowledges the warning. Candidate revisions stay private until published, and a combined stage-and-publish call is deduplicated by a payload-bound request key. [Publication](src/cloudflare.ts) is serialized per project, rechecks its base revision, uploads all assets before activating, records version and deployment IDs, resumes via Durable Object alarms (closing the chat doesn't cancel it), and reconciles lost activation responses rather than reporting false failures. Cleanup never touches the live publication, retained history, or active operations. Confirmed deletion removes the installation-owned deployment and its stored files. Export links are five-minute bearer links: anyone holding one can download until it expires.

## Updates and supply chain

[Releases](src/releases.ts) are checked against an Ed25519 trust root, module checksums, compatibility, migration tag and class identity. [Owner-approved updates](src/updates.ts) persist before upload, re-verify the stored bundle, keep bindings and secrets, never replay creation migrations, and leave site content alone. The updater currently accepts schema/tag v1 only. Releases require a clean committed source tree, with pinned and locked dependencies. The release signer and installer remain trusted parties. A valid signature doesn't prove safety or what a hosted installer deployed; compare deployed modules with the numbered release, or have an agent audit the source before installing. Code rollback doesn't undo database changes, so keep a known-good release.

## Before a site goes public

Publisher checks each new draft inside your installation. A birthday invitation with a date, venue, telephone number, email address and RSVP link can go straight through. If a photo includes the location where it was taken, Publisher keeps the draft private and suggests using a copy with the location removed. The original file stays intact.

- **Privacy.** Checks look for selected private key and token formats and pairs of location coordinates in JPEG, PNG and WebP EXIF metadata. Warnings leave out the matched values. Public browser keys, ordinary contact details and camera dates alone pass.
- **Page content.** Publisher compares literal local file links against the assembled site. It looks for specific unfinished instructions and simple reply forms without a destination. It skips ambiguous cases including scripted forms and links affected by a base URL. External destinations and dynamic behavior stay outside this check.
- **Edits.** Publisher compares against the published copy, so an unrelated edit cannot clear an unresolved warning in a draft. Removing a file triggers another check of the remaining pages. Previously approved unchanged photos keep their approval.

Fix the problem in the private draft and try again. For an intentional exception, review the exact candidate and publish that ID with `acknowledge_warnings`. A combined upload and publish request always returns a flagged draft for review first. Existing snapshots remain available for undo. These targeted checks can miss sensitive material. Publish only files intended for public access.

## Operation states worth knowing

- **Conflict:** the project moved on; read the latest revision and stage the change against it.
- **Old copy warning:** the file has changed before and the sender didn't show it read the current one; read it, then redo the edit or stage the candidate again with the `read_receipt`.
- **Rewrite warning:** read the candidate and clarify intent before acknowledging. Bytes are never silently repaired.
- **Authorization or rotation failure:** reconnect Cloudflare in the owner UI, keeping the original encryption key.
- **Activated, awaiting reachability:** the deployment is live on Cloudflare's side; retry the address later.

## Development

Node.js 24 or newer:

```sh
npm ci
npm run check
npm run build      # dry run, not a deployment
npm test
npm run format:check
```

Runtime tests need local workerd and loopback sockets. On NixOS set `MINIFLARE_WORKERD_PATH` to a compatible launcher, since the npm workerd binary expects the standard Linux dynamic linker; in restricted environments set `WRANGLER_LOG_PATH`. Use your own `wrangler.jsonc` copy, OAuth KV namespace, and secrets (ignored `.dev.vars` or Wrangler secrets); never deploy the placeholder config. The installer builds from `wrangler.installer.jsonc` (`npm run build:installer`, also a dry run). The [operator runbook](docs/operator-setup.md) lists every required setting, the public OAuth client setup, release signing, and scope verification.

Tests: [projects](tests/projects.test.ts), [runtime/OAuth/MCP](tests/runtime.test.ts), [security](tests/security.test.ts), [files](tests/files.test.ts), [releases](tests/releases.test.ts).

Take a peek at QUIRKS.md (running log of noteworthy issues).

---

Built by [Jumper MCP](https://jumpermcp.dev/) / [![M8ven Verified](https://m8ven.ai/badge/mcp/jumpermcp-chatgpt-to-public-page-cl14dw?variant=verified&v=cae0dadaf6f9ea416127846793d4f77f)](https://m8ven.ai/mcp/jumpermcp-chatgpt-to-public-page-cl14dw?s=readme)
