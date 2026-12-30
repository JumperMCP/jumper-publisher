# Jumper Publisher

![Jumper Publisher](.claude-plugin/icon.png)

Ask Claude to build a web page and publish it, and get a public address back in the conversation. Jumper Publisher hosts the site in **your own Cloudflare account** (the free plan works). Weeks later, in a new chat, in another AI client such as ChatGPT, or on your phone, ask for a change: Claude finds the site by name or address, edits only what you asked for, and republishes at the same address. You can also undo, export or unpublish.

## What this plugin contains

- **A skill**, `publish-website`, that guides Claude through publishing, editing, uploading images and ZIPs, undoing and unpublishing.

The skill works through your own Publisher, which you connect once as a custom connector (below). Every Publisher has its own address, so the plugin can't bring the connection itself.

## Set up

1. Install your own Publisher once at [publisher.jumpermcp.dev](https://publisher.jumpermcp.dev) (about 5 minutes): sign in to Cloudflare, choose an account, create your Publisher password, and add a publishing key: your Publisher opens Cloudflare's form already filled in (**Workers Scripts: Edit**), you create the token there and paste it back.
2. Copy the **Connection address** (your MCP URL) from your Publisher's control panel under **Your AI apps**. It ends in `/mcp`.
3. Connect it:
   - **claude.ai and Cowork:** Settings → Connectors → **Add custom connector**, paste the URL, then sign in with your Publisher password and approve access.
   - **Claude Code:** in your Publisher, under **Settings → AI apps on this computer**, choose **Allow** (Claude Code signs in through your computer, which is off by default; approve only sign-ins you just started). Then run `claude mcp add --transport http publisher <your MCP URL>` and authenticate it in `/mcp`.

   In Claude Code you can instead install the full plugin, connection included, from our own marketplace: `/plugin install jumper-publisher --marketplace JumperMCP/jumper-publisher`.

## What it sends, and where

- **To your Publisher only** (the URL you connected): the website files and edits you ask Claude to publish, and requests to list, read, search, restore, export or unpublish your sites. Your Publisher then calls the Cloudflare API on your own account.
- **Upload links:** for images, ZIPs and large files, your Publisher returns a one-time upload link on its own address. Claude sends the file there with `curl` from your shell or code sandbox, so the file never passes through the chat.
- The plugin has no hooks, runs no local programs, and sends nothing to Jumper MCP, Anthropic or anyone else. Jumper MCP never sees your sites, files, password or API token.
- Everything you publish is public on the internet.

## Limits

Static websites only: HTML, CSS, JavaScript, images and other files, or a ZIP with an `index.html`. No server code, databases or build steps. Up to 20 sites, 25 MB per site, 10 MB per file; the last 20 versions of each site are kept for undo.

## Links

- Documentation: https://jumpermcp.dev/publisher/docs/
- Privacy policy: https://jumpermcp.dev/publisher/privacy/
- Source code (MIT): https://github.com/JumperMCP/jumper-publisher
- Support: support@jumpermcp.dev
