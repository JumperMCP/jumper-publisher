# Jumper Publisher

Ask Claude to build a web page and publish it, and get a public address back in the conversation. Jumper Publisher hosts the site in **your own Cloudflare account** (the free plan works). Weeks later, in a new chat, in another AI client such as ChatGPT, or on your phone, ask for a change: Claude finds the site by name or address, edits only what you asked for, and republishes at the same address. You can also undo, export or unpublish.

## What this plugin contains

- **A skill**, `publish-website`, that guides Claude through publishing, editing, uploading images and ZIPs, undoing and unpublishing.

The plugin brings no MCP server and no connection. The skill works through **your own Publisher**: a Jumper Publisher that runs in your Cloudflare account, with its own address. You connect it yourself as a custom connector in Claude, typing its whole address as your Publisher's control panel shows it under **Your AI apps**. Setting up a Publisher is described in the [documentation](https://jumpermcp.dev/publisher/docs/).

## Your Publisher's tools

The skill uses these tools of your Publisher. Nothing goes public until `publish_project` or `restore_revision` runs.

| Tool | What it does | Access |
|---|---|---|
| `list_projects` | Lists your sites with their names and public addresses | Read |
| `get_project` | Reads a site's current files list and publishing history | Read |
| `read_files` | Reads one text file, in character ranges | Read |
| `search_files` | Searches text across a site's files | Read |
| `get_operation` | Reports the progress of a publish | Read |
| `export_project` | Creates a short-lived download link for a site's original files | Read |
| `stage_project` | Puts files into a private draft of a site | Write, private |
| `edit_file` | Makes exact text replacements in a private draft | Write, private |
| `create_upload` | Creates a one-time upload link for images, ZIPs and large files | Write, private |
| `publish_project` | Publishes a draft, making its files public | Changes what is public |
| `restore_revision` | Republishes an earlier version at the same address | Changes what is public |
| `unpublish_project` | Takes a site offline and keeps its files and history | Changes what is public |
| `set_readers` | Limits a site to people you name, who sign in with a code sent by email | Changes who can open it |

Deleting a site, opening a private site to everyone, updating your Publisher and changing its password are done only in your Publisher's control panel, not by Claude.

## What it sends, and where

- **To your Publisher only:** the website files and edits you ask Claude to publish, and requests to list, read, search, restore, export or unpublish your sites. Your Publisher then calls the Cloudflare API on your own account.
- **Upload links:** for images, ZIPs and large files, your Publisher returns a one-time upload link on its own address. Claude sends the file there from your shell or code sandbox, so the file never passes through the chat.
- The plugin has no hooks, runs no local programs, and sends nothing to Jumper MCP, Anthropic or anyone else. Jumper MCP never sees your sites, files, password or API token.
- Everything you publish is public on the internet, unless you limit a site to people you name. Their email addresses go to your Publisher, which passes them to Cloudflare in your own account.

## Limits

Static websites only: HTML, CSS, JavaScript, images and other files, or a ZIP with an `index.html`. No server code, databases or build steps. Up to 20 sites, 25 MB per site, 10 MB per file; the last 20 versions of each site are kept for undo.

## Links

- Documentation: https://jumpermcp.dev/publisher/docs/
- Privacy policy: https://jumpermcp.dev/publisher/privacy/
- Source code (MIT): https://github.com/JumperMCP/jumper-publisher
- Support: support@jumpermcp.dev
