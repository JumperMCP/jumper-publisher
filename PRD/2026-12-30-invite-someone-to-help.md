# Invite someone to help

30 December 2026 · Product requirements · Proposed pilot · Jumper Publisher

> “Could you fix the date on my page? I’d like to see it before it goes live.”

An owner who has forgotten the word “Cloudflare” should still be able to get help. The owner chooses the page, the person and whether to publish. Publisher handles identity, access, versions and cleanup inside the owner’s installation.

**Success means the owner can get one correction live without sharing a password, opening a hosting dashboard, explaining the site’s implementation or remembering to remove access afterward.**

## The smallest useful promise

Pilot **one correction on one page**. One invited person can suggest one batch of visible text edits. The owner reviews the complete change and publishes it. Publishing, declining or reaching the deadline closes the invitation. Every additional site starts with a separate decision.

This is a deliberate test of occasional help. Measure how often people ask to keep a helper around before building permanent roles. The pilot assumes a known person and an existing way to contact them.

| Decision | Default |
|---|---|
| Who hosts it? | The owner’s existing Publisher Worker and Durable Object |
| Who pays for the AI? | Each person uses their own AI account, or the helper uses a small browser form |
| What can the helper see? | The selected page’s public URL and eligible visible text, plus their own proposed edits |
| What can the helper change? | One private proposal against the selected revision |
| Who decides what goes live? | The signed-in owner in the Cockpit |
| When does access end? | On submission for the helper, on resolution for the proposal, and at the latest seven days after pairing |
| Who sends invitations? | The owner shares a link through an existing conversation |

## What the two people experience

### 1. The owner asks for help

From the site in the Cockpit, select **Invite someone to help**. Choose the page if there is more than one. Enter a familiar name for the invitation, such as “Stefan”. Publisher shows the page and the sentence **“Stefan can suggest text changes. You decide what goes live.”** Choose **Copy invitation** or the device share sheet.

The owner can add a short request. Keep it separate from site content and AI instructions. Publisher shows a single pending invitation and **Cancel**. It supplies neither a Cloudflare role picker nor a list of technical permissions.

### 2. The helper pairs a browser

Open the invitation in a regular browser. The page identifies the site by its public hostname and explains the task. Select **Accept**. Publisher displays a short random comparison phrase. The helper sends that phrase back through the familiar conversation or reads it over a call. The owner compares it with the phrase in the Cockpit and chooses **Allow Stefan** only after hearing from the intended person.

This step confirms control of the intended browser through a trusted contact. A typed nickname proves nothing. A forwarded link alone cannot activate access. If the wrong person claims it, cancel and issue a fresh invitation. Test whether this extra confirmation costs more effort than it saves.

### 3. The helper chooses how to work

**Suggest here** opens the text directly. A one-word fix should take less work than installing a connector.

**Use my AI** shows the installation’s ordinary MCP address and short instructions for ChatGPT and Claude. The helper signs in to their own AI service, adds the connector and opens its authorization page in the paired browser. Publisher asks **“Let this app suggest changes to Field Day as Stefan?”** Show the requesting app, verified callback host, page and deadline. After approval the helper can ask:

> Change the opening time to ten and send the owner my suggestion.

An AI workspace may restrict custom connectors. Keep the browser form available throughout. The owner can review a **private proposal** regardless of how it was created.

### 4. The owner decides

The helper sees **Send for review** with an exact before-and-after comparison. A submission sends the proposal to the owner’s Cockpit and closes helper access. Give the helper a **Copy review link** action for their existing conversation. The link opens an owner-authenticated view. A Cockpit badge also shows pending work.

Show the owner the page title, public address, helper label, time and every changed passage in context.

| Before | After |
|---|---|
| Gates open at 9 am. | Gates open at 10 am. |

**Publish change** applies precisely the reviewed proposal. **Decline** discards it. **Stop sharing** cancels any remaining work immediately. After publication show **View site** and **Undo**. If the site changed during review, explain what changed and offer **Start again**. If it went offline, keep it offline.

## Authentication and authority

Three separate relationships matter. The owner’s Cloudflare credential lets Publisher deploy. The helper’s paired browser identifies a temporary local person. OAuth lets an AI client act as that person. ChatGPT and Claude handle their own account sign-in. Publisher relies on its local pairing to identify the helper, independent of any email or profile a client might supply.

**Proposed pilot defaults** are a 24-hour unclaimed link, a 15-minute pairing challenge and seven days of access from confirmation. Test these durations with real households.

1. Generate an opaque invitation with at least 128 bits of cryptographic randomness. Store its digest, project, page, owner, pinned revision, state and expiry. Deliver the secret in a URL fragment on a first-party page with no third-party resources, no referrer and no caching. Clear the fragment from browser history immediately. Never put the secret in the connector URL, logs, tools or prompts.
2. Link previews and GET requests leave state untouched. An explicit same-origin, CSRF-protected POST atomically consumes the secret and binds a pending claim to that browser. Generate a fresh random comparison phrase per claim. Rate-limit claims and confirmations. Only the authenticated owner can approve the matching pending claim. Expired claims require a fresh invitation.
3. On confirmation issue an opaque helper ID and rotate the pending session into a separate Secure, HttpOnly, host-only helper cookie with explicit SameSite policy. Bind it to the project grant and absolute expiry. Keep owner cookies and helper sessions separate. A helper in another browser must pair again. Avoid any password reset service, central Jumper identity store or email-delivery dependency.
4. On the OAuth authorization screen explicitly select the acting identity. Never silently select owner, including when both sessions exist. Bind the consent transaction to that identity, browser, client, redirect URI, resource and grant. Keep exact callback checks, state, authorization code with PKCE S256 and audience validation. Give each client its own revocable grant. Verify that hosted clients support the requested scopes and callback flow in their current plans.
5. A browser mismatch gets a clear action, **Open in the browser where you accepted the invitation**. If a client cannot complete that handoff, offer the browser form or cancel and pair again. An owner sign-in prompt is an invalid fallback for a helper. Do not ask anyone to paste tokens into a chat.
6. Make the local grant authoritative on every request, including refresh, regardless of OAuth token lifetime. Recheck before committing a write. Owner cancellation, expiry and submission stop helper access across connected clients. Invalidate sessions and revoke subordinate OAuth grants. If revocation cleanup retries, the local denial already applies. Closing a grant cannot recall text previously shown to the helper or an AI service. Explain that before sharing.

### Proposed implementation against today's code

| Current path | Required change |
|---|---|
| [OAuth provider](../src/oauth.ts) requires both projects:read and projects:write and forwards an owner epoch | Support a separate helper scope and authenticated principal context. Strip caller-supplied identity headers before injecting verified context. Reject missing or ambiguous identity. |
| [Publisher](../src/publisher.ts) completes authorization as the literal user owner and lists owner grants | Issue opaque helper subjects. Bind each to an installation, invitation, project, page, grant generation and expiry. Track client grants by subject. Preserve existing owner sessions and recovery behavior. |
| [Session controls](../src/security.ts) protect the owner | Add independent helper sessions, claim throttling and a grant revocation generation. Owner recovery invalidates every outstanding invitation, helper session and client grant. |
| [Callback policy](../src/oauth-policy.ts) recognizes hosted clients | Retain callback checks. Test explicit helper consent, rejected scopes, cached owner sessions and a second connector for the same installation. |
| [MCP tools](../src/mcp.ts) expose project management | Offer helpers only read assigned text, propose replacements and submit for review. Filter discovery and enforce the same policy in every handler, including direct calls. |

If a client insists on owner scopes, fail closed and use the browser form. Test whether an existing connection to the same MCP address causes a client to reuse an owner grant. Require a verified separate connection context before supporting that combination.

### Keep the review small enough to trust

- Pilot on published static HTML pages. Extract plain text from eligible visible paragraphs and headings. Assign server-generated segment IDs pinned to the stored file and revision. Exclude attributes, links, markup, forms, scripts, styles, hidden content and generated UI. Skip ambiguous or unsupported pages and explain why before creating an invitation.
- Return only the allowed text. The server accepts segment IDs and plain replacement text. Encode for the destination HTML text context, preserve unrelated bytes and reject structural changes. Limit the pilot to five replacements and 2,000 replacement characters per proposal. Validate the resulting document. Render escaped comparisons in the Cockpit. Keep contributed code out of the owner origin.
- Keep proposals separate from ordinary publishable candidates. Helpers have no access to other projects, source files, uploads, signed downloads, history, operations, credentials, AI grants or owner tools. Derive the project from the grant. A user-supplied identifier can never widen access.
- Freeze submitted bytes and a digest of the proposal, target and base revision. The authenticated owner approves that exact digest through a CSRF-protected action. Recheck project, grant, deadline, visibility, revision and digest atomically before queuing publication. Serialize cancellation against approval and show when deployment has already started. Reuse existing publication checks, operation tracking and undo. Retry a failed deployment only against the same verified state.
- Record invitation, confirmation, client grant, submission, decision, revocation and resulting revision with timestamps and local actor IDs. Keep the audit trail on the installation. Purge expired or declined drafts within 24 hours and pilot event metadata after 30 days. Published snapshots follow the owner’s existing retention policy.

## Release gates

| Scenario | Required evidence |
|---|---|
| Family member uses only the browser | Invitation, correction, review, publication and undo succeed without opening Cloudflare |
| Helper uses personal ChatGPT and Claude.ai accounts | Separate live tests complete pairing, OAuth, proposal and owner review. Record model, plan, browser and connector setup time |
| Link is previewed, forwarded, replayed or expired | Preview leaves it usable, unknown claimant sees no assigned text, consumed or expired claim fails |
| Owner and helper share a browser | Explicit identity and correct consent, with no automatic privilege upgrade |
| Helper tries another site or hidden operation | Tool discovery, direct requests, guessed IDs and download routes all enforce the grant |
| Owner revokes while a request is in flight | No subsequent helper write commits. Old cookies, access tokens and refresh grants fail |
| Content changes, site goes offline or approval is replayed | Submission stays private, stale approval fails and only one publication can start |
| Helper enters markup or instruction-like text | Review stays inert, unrelated bytes remain identical and no extra operation runs |
| Existing owner upgrades or recovers access | Existing owner workflow remains usable. Recovery clears all delegated access |

Start behind an opt-in switch. Ship the browser pilot first, then enable each AI client only after its live checks pass. Keep disabling invitations available independently of the publishing service.

## Is this taking work off the owner’s plate?

Compare three routes on matched corrections with five owner/helper pairs. Rotate direct owner prompting, assisted browser correction and assisted AI correction. Include a second task where the helper knows the correct event details and the owner does not. Count owner decisions, active minutes, messages, setup retries, unexplained terms and accidental changes. Count helper effort separately and distinguish first use from repeat use.

Proceed if at least four owners finish unaided, all can explain who may publish, no unauthorized change occurs and median owner effort falls for the knowledge-transfer task. If direct prompting wins for simple changes, surface **Invite** beside the page’s sharing controls. Keep routine editing direct. If repeated pairing dominates effort, evaluate a remembered helper with fresh per-task approval.

## References

- [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization)
- [OpenAI app authentication](https://developers.openai.com/apps-sdk/build/auth/) and [Claude custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- [OWASP guidance on short-lived single-use links](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
- [Cloudflare roles for individual Workers](https://developers.cloudflare.com/workers/authorization/workers/) – Worker Editors can deploy and alter settings. The proposed helper role ends at a private suggestion.
