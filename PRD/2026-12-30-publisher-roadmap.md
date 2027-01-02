# Jumper Publisher roadmap

30 December 2026 · Product direction · Ordered by priority, with the first five agreed

**What does the owner get to stop remembering, understanding or doing?** Every proposed feature needs a specific answer. A dashboard full of new choices gives the work back to the owner.

A capable agent with [Cloudflare API MCP](https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/) can already deploy a site, write a scheduler or call several APIs in sequence. Some of these ideas are easy for it. The test for Jumper is what happens after the chat ends, when the next person takes over or when something goes wrong. Keep the repeated decisions and recovery work inside the owner's Publisher.

## The front door

Take the homepage’s invitation to skip the reading seriously. A person should be able to start with a sentence like “Put this online until Sunday evening.” Return the public address and the exact local end time. Keep **Change** and **Keep online** next to that promise. A permanent site gets its address and carries on as usual.

- Show one useful next action where the need occurs. Reserve the Cockpit for checking, changing and recovering decisions.
- Let people describe the outcome in chat. Give them the same controls without chat when the agent is unavailable.
- Choose reversible defaults. Ask when a decision changes the audience, grants authority, shares data, risks losing work or depends on missing information.
- Count owner decisions, reminders, files moved by hand and recovery steps. Compare the full job with a capable agent using Cloudflare MCP, including follow-up in a fresh chat. Drop a control if it saves no work.

## First five

### 01 · Expiration

**“Take the invitation down after the party.”** Remove the calendar reminder and the job of remembering where the site was hosted.

**Cloudflare plus an agent.** Taking a Worker offline now is straightforward. Acting later needs a durable trigger, a way to identify the right site after edits, authorization at execution time, retries and a way to change the deadline. A scheduled chat can work if its connection still works then. Cloudflare also offers [Durable Object alarms](https://developers.cloudflare.com/durable-objects/api/alarms/).

**Publisher.** Keep sites online by default. Add one optional end time under the existing site controls. Use local time in the browser and an unambiguous instant over MCP. Carry the deadline across edits and restores. Use the installed alarm and the existing offline operation. Preserve files and history. Show a failed takedown prominently with a recovery action. Reopening an expired site starts without the old timer. The first release covers Publisher-managed workers.dev serving. Independently configured routes require separate handling.

**Proof.** Close the chat, edit from another client, wait for the deadline and restore the same address without finding a ZIP.

### 02 · Pre-publication checks

**“Tell me if I’m about to publish something I’ll regret.”** Remove the manual inspection of AI-generated files.

**Cloudflare plus an agent.** A model can inspect files it receives and crawl a public page. Each session must remember the checks and see the entire final artifact. [Workers static assets cannot be listed or downloaded by version](https://developers.cloudflare.com/workers/static-assets/direct-upload/). A post-deployment discovery can come too late.

**Publisher.** Scan the exact private candidate before publication. Combine existing rewrite warnings with broken local paths, likely secrets, location metadata, placeholder text and forms without destinations. Mask sensitive values. Group findings by consequence. A clean site proceeds normally. Show one concrete fix for each actionable problem. Treat intentionally public contact details as context-dependent. Require a fresh check after a change.

**Proof.** Catch a missing image and a synthetic credential before either becomes public. A deliberate business telephone number should be easy to keep.

### 03 · Invite someone to help

**“Can you fix this for me? I’ll check it before it goes live.”** Remove account administration from a request for help.

**Cloudflare plus an agent.** [Individual Worker roles](https://developers.cloudflare.com/workers/authorization/workers/) already exist. A Worker Editor can deploy and change settings. A one-page suggestion with owner approval needs a narrower identity, private proposal and review process.

**Publisher.** Share a short-lived invitation through an existing conversation. Pair the helper’s browser, offer a direct text edit or their own AI, show the owner one exact diff and close access automatically. Start with the [one-page pilot](https://github.com/JumperMCP/jumper-publisher/pull/8).

**Proof.** The owner can explain who may publish and finish a correction without sharing credentials or remembering to revoke access.

#### Collaboration priorities within the invitation pilot

A birthday page may belong to one person while someone else knows when swimming practice ends. That person should be able to help on the strength of what they know. As with Awesome List Builder, the useful contribution is their judgment. Publisher handles the mechanics. A question worth testing with helpers is **“Could you check the time?”** The invitation itself can do the explaining.

**Words to keep for the helper**

- “All you need to know is what you already know.”
- “Bring your expertise. Learn nothing” — the provocative version. Try it alongside a concrete example of someone giving a useful answer in seconds.

[Pi Roam’s live feedback demo](https://www.youtube.com/watch?v=4f5IDVTUNkg&t=185s) shows why it helps to keep the answer beside the work. In Publisher, a page and its current version give people enough shared context to work at different times and with different AI apps.

**1 · Could you check this?** Ship together with 2.

- **Why.** A helper may know a time is wrong without knowing the right wording. Requiring a replacement loses that expertise. Cloudflare MCP can host a form, but an agent would still have to build private delivery, bind each answer to the invited person and page, and close access on submission.
- **Publisher.** Use the existing invitation. Show the owner's question, the page and two quick answers. **Looks good** finishes in one tap. **Something’s wrong** takes a short note, optionally attached to a passage. Keep precise wording changes available. The helper needs only a browser.
- **Proof.** A helper can flag a scheduling conflict on a phone without writing copy. A positive answer ends the task without a follow-up message.

**2 · Let my AI pick up the answer.** The other half of 1.

- **Why.** Today the owner often becomes the courier between a family chat and an AI chat. Cloudflare can store an answer. A fresh agent still needs to know where to find it, whose answer it is, which version it concerns and whether it still applies.
- **Publisher.** Keep one private reply in the owner’s installation. An owner can read it in the Cockpit or ask “What did Robin say about Field Day?” in a fresh chat. Return the reply with the original question, passage if selected, version and time. Treat the reply as someone’s observation. The owner decides on any subsequent change. Close obsolete requests automatically.
- **Proof.** Switch AI clients after sending the invitation. Recover the right reply without copying a message. Reading it leaves the live page untouched. After a new version, the old answer drops out.

**3 · Suggest a change in place.** Follow the first pilot.

- **Why.** Matching a sentence in an editing form to a busy page takes work, especially when the same words occur twice. A frontier agent can generate an overlay, but reliably mapping a rendered selection to one editable source passage across versions and isolating site scripts from the owner interface takes dedicated work.
- **Publisher.** Open a private preview at phone or desktop size. Tap the words to comment or suggest a replacement. Resolve the selection against the pinned version and show the same context to the owner. Fall back to a page note when the mapping is uncertain.
- **Proof.** On a page with two identical dates, a helper selects the second and the owner sees exactly which one would change.

**4 · Let the next person’s agent take over.** Continue with [website handover](#05--hand-over-a-website).

- **Why.** A review sometimes ends with “I’ll look after the site from here.” Cloudflare MCP in one account cannot establish the recipient’s intent, transfer the right work to another account and verify that their next chat can edit it without a separate agreement between the two installations.
- **Publisher.** Offer handover only when ownership should change. Reuse the familiar link and confirmation pattern with fresh approval from both sides. Deliver the current working site and serving rules. Keep private replies behind. Confirm the recipient can make a first edit before offering to retire the original.
- **Proof.** The recipient completes the first requested change with their own agent. Nobody exchanges a ZIP, credentials or an account role.

### 04 · Private sharing

**“Only the parents on this list should see it.”** Remove the work of designing an access policy and checking every way around it.

**Cloudflare plus an agent.** An agent can configure Access where the account and hostname support it. The owner still depends on the right identity method, recipient policy, asset coverage and treatment of preview addresses, alternate routes and future deployments.

**Publisher.** Start with **Who can open this?** Default a request for restricted sharing to named recipients. Check prerequisites before exposing content. Combine recipient verification, route protection and signed-out tests. Keep the site private until checks pass. Explain any domain or account prerequisite once. Treat “anyone with the link” as public. Keep reader access separate from editing rights.

**Proof.** An invited reader succeeds. A signed-out visitor cannot fetch the page, a direct image or a preview. Removing a reader ends access under a stated session policy.

### 05 · Hand over a website

**“My agent published this. Your agent can take it from here.”** Remove the job of turning a finished site into somebody else’s deployment project.

**Cloudflare plus an agent.** A competent builder can export a ZIP in seconds if they kept the files. The recipient still has to identify the current copy, import it, recreate serving rules, check the result, decide what happens to the old address and work out how their next chat will find the site. Two independently authorized agents also need a trusted way to agree on the same revision and confirm receipt.

**Publisher.** Transfer a working, editable project between two owner-controlled installations. Let the agents coordinate through the Publishers. The people make the trust decisions. The proof of delivery is a successful first edit by the recipient.

1. The sender chooses **Hand over** on the current site. Publisher freezes a manifest of the current files and serving rules. Show the sender exactly what leaves their account. Exclude old drafts, past versions, form responses, credentials, helper grants and private notes by default. Flag unlinked files and any unresolved restrictions.
2. The recipient opens a one-use invitation, selects their own Publisher or completes guided installation, then confirms the destination. Pair the destination with the sender before releasing files. Each AI keeps its own connection. A short-lived transfer authorization covers one snapshot and one destination.
3. The receiving Publisher pulls the files privately, checks hashes, imports a draft, validates routing and creates a project its connected agents can discover. Test a private change such as correcting a name. Show what works and exactly which capabilities still need setup. Hold the transfer if privacy or expiry would silently change.
4. The recipient approves publication at the displayed address. Verify it and send a receipt identifying the accepted revision and URL. If the source changed, ask whether to send the newer work. An interrupted transfer resumes safely or expires with the original intact.
5. The sender sees **Received and editable** and can retire the original. Keep the original unchanged until an explicit decision. A workers.dev address belongs to its account. For an existing custom domain, offer a separately approved cutover with rollback after verification. Say whose address visitors will use before either person commits.

**A deeper simplification.** At the moment a client asks for a first change, let the recipient say “Change Saturday to Sunday on the site Stefan sent me.” Their agent finds the pending handover, prepares the edit privately and presents the incoming site and requested change together. The recipient’s first useful action completes onboarding. Preserve separate consent for acceptance and publication.

**Proof.** Two people, two accounts, two different AI clients. The recipient’s first edit works in a fresh chat, the sender can step away, and neither handles a file or exchanges an API key. Test cancellation, a changed source and a recipient who declines.

## Following opportunities

The order below is provisional. Reuse the first five features’ mechanisms where possible.

### 06 · Scheduled changes

**“Put the new prices up on Monday.”** Remove the need to be available at the moment of publication.

**Cloudflare plus an agent.** Scheduling a deployment is feasible. Pinning the reviewed bytes, handling time zones and preventing an intervening edit from being overwritten need extra state and rules.

**Publisher.** Add **Publish later** to an already reviewed draft. Reuse the expiration clock, show the local instant and one cancel action. Pause on revision conflict or an offline site. Surface a single comparison when a choice is needed.

**Proof.** An intervening correction survives a scheduled price change.

### 07 · Simple forms

**“Let people RSVP.”** Remove the work of connecting a static form to somewhere answers can go.

**Cloudflare plus an agent.** It can build a Worker, validation, storage and abuse controls. The person collecting replies still has to find them, restrict access and decide what survives after the event.

**Publisher.** Start with one RSVP template and the fewest necessary fields. Combine a bounded endpoint, validation, abuse controls and an owner-only response list. Show the retention date before activation. Keep responses outside the public site, exports and handovers. Offer a private download.

**Proof.** An owner can answer “How many are coming?” without opening a database. Visitors cannot read other replies.

### 08 · Automatic backups

**“Can I recover the site if I lose this installation?”** Remove recurring exports and uncertainty about recovery.

**Cloudflare plus an agent.** A scheduled copy is easy to script. Reliable recovery also needs a separate failure boundary, retention, integrity checks and a tested restore path. Worker rollback and snapshots inside one installation address different failures.

**Publisher.** Connect one owner-controlled destination once. Explain what a same-account backup covers. Save encrypted, deduplicated project snapshots with bounded retention. Verify restore into a private draft. Keep recovery material separately under owner control. Show the last verified recovery point and alert on failure.

**Proof.** Recover on a fresh installation after losing the original, using only the documented owner-held recovery materials.

### 09 · Custom domain assistance

**“Put this at events.example.org.”** Remove DNS vocabulary and the risk of displacing a working service.

**Cloudflare plus an agent.** The API calls are straightforward for an authorized zone. Discovering conflicting records, limiting permissions, waiting for certificates and restoring the previous state span several services.

**Publisher.** Ask for the address. Inspect ownership and conflicts with the minimum additional access. Show the existing destination before replacement. Preserve the working URL while verifying HTTPS and offer one rollback. Give a single precise instruction when another registrar requires action.

**Proof.** An occupied hostname stays untouched without approval. An available one works over HTTPS.

### 10 · Site duplication

**“Make another one for next year.”** Remove sorting reusable material from last year’s private data and settings.

**Cloudflare plus an agent.** This is an easy win for an agent with a complete source tree. The harder part is knowing which connections and personal data should follow the copy.

**Publisher.** Duplicate the current files and routing into an independent private draft. Reset deadlines, recipients, submissions, grants, domain bindings and analytics. Highlight old dates and external form destinations for review. Ask only for the new name when needed.

**Proof.** Editing the copy leaves the original intact and sends no submissions to last year’s organizer.

### 11 · Plain-language visitor statistics

**“Did anyone look at it?”** Remove dashboard navigation and interpretation of ambiguous traffic numbers.

**Cloudflare plus an agent.** An authorized model can summarize analytics well. Consistent project attribution across hosts, excluding Publisher’s own probes and explaining which metrics are actually available require context.

**Publisher.** Show one answer on demand with a date range and comparison period. Prefer existing aggregate data. Label requests, page views and estimated visitors accurately. Explain gaps and likely automation. Ask separately before adding any tracking or new permissions.

**Proof.** An owner can tell whether sharing the link increased activity and what the number measures.

### 12 · Before and after for AI edits

**“What did it change on my page?”** Remove the need to compare two versions of a page by eye or take the AI’s summary on trust.

**Cloudflare plus an agent.** An agent can compare two files it has at hand. A fresh chat first needs the earlier version, and the summary comes from the same AI that made the edit. Worker version history does not show an owner which words changed.

**Publisher.** Manage already lists the files each change edited, added or removed. Let the owner open an edited page there and read the changed wording before and after, as in the review of a helper’s suggestion. Compare the stored versions, so the answer does not depend on the chat. Show visible text first. Say plainly when only code, styling or pictures changed. Offer the same comparison for a private draft before it goes online. Keep **Undo** next to it.

**Proof.** An owner asks for a new opening time and sees that the AI also reworded the address, without opening a file.

## Review after each release

Watch a first-time owner and a returning owner complete the same task. Ask what they think will happen when the browser closes. Count steps they took only because they had to understand Publisher or Cloudflare. Those steps are the next design work.
