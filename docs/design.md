# Publisher design

The installer and the control panel share one design, in [src/style.ts](../src/style.ts) and the page frame in [src/ui.ts](../src/ui.ts). It follows the Swiss style of [Interfaces](https://github.com/jbl2024/interfaces) (MIT, © 2026 Jérôme Blondon): white ground, black rules, Helvetica, a 12-column grid and one red. Corners are slightly rounded, because the people using it are not technical and the original is stern.

## Rules

- **One screen.** On a desktop window of 1280 × 640 or larger, every page shows everything at once, also with 20 websites. No scrolling, no tabs, no second page. Details open in a dialog. Phones scroll vertically.
- **Red means: this is the one thing to do now.** The install button, a missing or refused key, an app to connect, an update.
- **Orange means: this is in your Cloudflare account.** The Cloudflare badge is used unaltered, as its [trademark rules](https://www.cloudflare.com/trademark/) require.
- **Plain words.** Online and offline, not published and unpublished. Connection address, not MCP URL. The technical term appears once where people need to find it elsewhere. Errors keep their code for support.
- **Light only.** A dark version can follow.

## How it works

- Dialogs use the browser's popover feature and need no script. The control panel's one script ([src/owner-script.ts](../src/owner-script.ts)) adds copy buttons, local times and live progress. Styles and scripts are allowed by a per-response nonce.
- **Undo** publishes the version before the current one as a new version, so undoing twice returns to where you were.
- **Versions.** Manage shows the current version, the version it started from and the files that changed. Earlier versions are folded below it. The last 20 are kept.
- **Take offline** and **Put back online** switch the website's public address off and on. Neither creates a version.
- **Who can open this?** sits folded in Manage like the schedule. A private website says so in the list. What is missing at Cloudflare appears on a page of its own, which keeps the list of people.
- The picture in the installer is `publisher-dandelion.webp`, made from `marketing/publisher-dandelion.svg`. It has no text and shows a neighborhood, not a planet.
- Website addresses in the control panel are classic link blue.
- The logo is a website with a dandelion in it. `assets/logo/` holds it in color, for dark backgrounds, in black, in white and as an app icon. `publisher-mark.webp` is the color version at 128 pixels.
- The badge and mark in `src/owner-assets.ts` are base64 copies of `assets/cloudflare-badge.png` and `public/design/publisher-mark.webp`.

`tests/browser/dashboard.test.ts` checks every page and installer step at four desktop sizes and one phone size, and writes screenshots to the temporary folder `publisher-design-review`.
