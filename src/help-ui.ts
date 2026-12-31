import { documentPage, escapeHtml as e, form, hidden } from "./ui";
import { publisherMark } from "./owner-assets";
import { ownerStyle } from "./style";
import { passages } from "./help-text";
import { randomToken, exactOrigin } from "./security";
import { requireThat } from "./types";
import { Invitations, type Invitation } from "./invitations";

const js = `(()=>{
 if(document.querySelector("[data-created]"))history.replaceState(null,"",document.querySelector("[data-created]").dataset.created);
 const secret=document.querySelector("[data-secret]");
 if(secret){
   secret.value=location.hash.slice(1);history.replaceState(null,"",location.pathname+location.search);
   if(!secret.value){secret.form.querySelector("button").disabled=true;document.querySelector("h1").textContent="Open the full invitation link";}
 }
 for(const b of document.querySelectorAll("[data-copy]"))b.onclick=async()=>{
   const field=b.previousElementSibling;
   try{await navigator.clipboard.writeText(field.value??field.textContent);b.textContent="Copied"}catch{if(field.select)field.select();else getSelection().selectAllChildren(field);b.textContent="Select and copy"}
 };
 for(const t of document.querySelectorAll("time"))t.textContent=new Date(t.dateTime).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
 const reply=document.querySelector("#reply");
 const note=document.querySelector("#comment");
 const choices=document.querySelector("#answers");
 const editor=document.querySelector("#corrections");
 if(reply){
   const open=(id)=>{
     if(id)reply.elements.passage.value=id;
     choices.hidden=editor.hidden=true;reply.hidden=false;
     note.focus();
   };
   document.querySelector("#problem").onclick=()=>open("");
   for(const b of document.querySelectorAll("[data-passage]"))b.onclick=()=>open(b.dataset.passage);
   document.querySelector("#cancel-note").onclick=()=>{
     reply.hidden=true;choices.hidden=editor.hidden=false;
     reply.reset();
   };
   editor.ontoggle=()=>{choices.hidden=document.querySelector("#excerpts").hidden=editor.open};
 }
 const fields=[...document.querySelectorAll("textarea[data-text]")];
 const button=document.querySelector("[data-preview]");
 function update(){
   let count=0,total=0;
   for(const f of fields){
     const changed=f.value.trim()!==f.dataset.text;
     if(changed){count++;total+=f.value.length}
     f.classList.toggle("edited",changed);f.previousElementSibling.hidden=!changed;
   }
   if(button){button.disabled=!count||count>5||total>2000;
     document.querySelector("[role=status]").textContent=count>5||total>2000?"Choose up to five changes and 2,000 characters.":""}
 }
 for(const f of fields)f.oninput=update;
 update();
 const edits=document.querySelector("#edits");
 if(edits)edits.onsubmit=()=>{for(const f of fields)if(f.value.trim()===f.dataset.text)f.disabled=true};
 const wait=document.querySelector("[data-watch]");
 if(wait)setInterval(async()=>{
   if(document.hidden)return;
   try{
    const r=await fetch(wait.dataset.watch,{redirect:"error",cache:"no-store"});
    if(!r.ok){if(r.status===403)location.replace(wait.id==="pair"?"/help":wait.dataset.watch.split("&")[0]);return}
    if((await r.json()).state!==wait.dataset.state){
      if(wait.id==="pair")wait.requestSubmit();else location.replace(wait.dataset.watch.split("&")[0]);
    }
   }catch{}
 },4000);
})();`;
export function screen(
  title: string,
  body: string,
  headers?: HeadersInit,
  status = 200,
) {
  const res = documentPage({
    status,
    title: title + " · Publisher",
    mark: publisherMark,
    style:
      ownerStyle +
      `
 .sheet{max-width:880px;grid-template-rows:auto 1fr auto;min-height:92vh}
 .masthead .brand{grid-column:span 8;font-size:32px}.masthead .brand img{width:35px;height:35px}
 .masthead small{grid-column:span 4;text-align:right}
 main{padding:clamp(12px,4vh,40px) 0;overflow-wrap:anywhere}
 h1{line-height:1;letter-spacing:-.055em;font-size:clamp(34px,5vw,54px)}
 main>*+*,form>*+*,details>*+*{margin-top:16px}
 .extract{margin-top:8px;display:block;text-align:left;white-space:pre-wrap;width:100%;background:white;color:inherit;font:inherit;overflow-wrap:anywhere;border:1px solid #ddd;border-radius:8px;padding:12px;cursor:pointer}
 .extract:hover,.extract:focus-visible{border-color:#00e}
 #reply select{width:100%;min-width:0;text-overflow:ellipsis}
 #answers .actions form{margin:0}#answers .button{margin:0}
 .pair{background:#f4f4f4;padding:20px;font-size:clamp(22px,4vw,34px);font-weight:700;letter-spacing:-.025em;border-radius:8px}
 .change{border:1px solid #ccc;border-radius:8px;padding:16px;white-space:pre-wrap}
 .change small{display:block;color:#595959;font-weight:bold}
 .change small+div+small{margin-top:12px;border-top:1px solid #ccc;padding-top:12px}
 .actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
 label{display:block;font-weight:600}textarea.field{font:inherit;font-weight:400;resize:vertical;min-height:64px}
 .edited{border:2px solid #14583a;background:#f4fff8}
 button:disabled{opacity:.5;cursor:default}
 .bar{position:sticky;bottom:0;background:white;border-top:1px solid;padding:12px 0}
 summary{font-weight:bold;cursor:pointer}
 .inline .button{margin:0}time{font-weight:600}
 @media(max-width:650px){.sheet{padding:12px 16px}.masthead{display:flex;justify-content:space-between}.masthead small{font-size:12px}.inline{flex-wrap:wrap}.inline .field{min-width:120px}}
 `,
    script: js,
    masthead: "<small>Page review</small>",
    main: `<h1>${e(title)}</h1>${body}`,
    footer: "The site owner decides what goes live.",
    csp: "img-src data:; form-action 'self'",
    headers,
  });
  res.headers.set("Referrer-Policy", "same-origin");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}
const copy = (value: string, label: string) =>
  `<div class="inline"><input readonly class="field" aria-label="${e(label)}" value="${e(value)}"><button type="button" class="button" data-copy>${e(label)}</button></div>`;
const target = (i: Invitation) =>
  `<p><a href="${e(i.url)}" target="_blank" rel="noreferrer">${e(i.url)}</a></p>`;
const back = '<p><a href="/">Back to my sites</a></p>';
export const redirect = (location: string, cookie?: string) =>
  new Response(null, {
    status: 303,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
      ...(cookie ? { "Set-Cookie": cookie } : {}),
    },
  });
const time = (ms: number) =>
  `<time datetime="${new Date(ms).toISOString()}">${e(new Date(ms).toUTCString())}</time>`;
const deadline = (i: Invitation) =>
  `<p class="muted">Ends ${time(i.expires)}</p>`;
function comparison(inv: Invitations, i: Invitation) {
  const texts = inv.text(i);
  return i.edits
    .map(
      (edit) =>
        `<div class="change"><small>Before</small><div>${e(texts.find((p) => p.id === edit.id)!.text)}</div><small>After</small><div><strong>${e(edit.text)}</strong></div></div>`,
    )
    .join("");
}
function control(
  csrf: string,
  id: string,
  action: string,
  label: string,
  fields = "",
  main = false,
) {
  return form(
    "/invitations",
    csrf,
    hidden("id", id) +
      hidden("action", action) +
      fields +
      `<button class="button${main ? "" : " line"}">${e(label)}</button>`,
  );
}
export async function ownerHelp(
  inv: Invitations,
  url: URL,
  csrf: string,
  body?: URLSearchParams,
) {
  inv.collect();
  const id = body?.get("id") ?? url.searchParams.get("id") ?? "";
  const project = body?.get("project") ?? url.searchParams.get("project") ?? "";
  const action = body?.get("action");
  if (action === "disable") {
    for (const i of inv.all()) inv.close(i, "disabled");
    inv.store.put("help-enabled", false);
    return redirect("/");
  }
  if (action === "enable") {
    inv.store.put("help-enabled", true);
    return redirect("/");
  }
  let link = "";
  if (action === "create") {
    const { token, invite } = await inv.create(
      project,
      body!.get("base") ?? "",
      body!.get("path") ?? "",
      body!.get("name") ?? "",
      body!.get("note") ?? "",
    );
    link = url.origin + "/help?id=" + invite.id + "#" + token;
  }
  const i = id ? inv.get(id) : inv.all().find((v) => v.project === project);
  if (!i) {
    requireThat(
      inv.store.get("help-enabled") !== false,
      "disabled",
      "Turn on invitations in Settings.",
      403,
    );
    requireThat(!body, "closed", "Start a fresh invitation.", 409);
    const pages = inv.pages(project),
      p = inv.projects.project(project);
    if (!pages.length)
      return screen(
        "Choose a different page",
        "<p>Text suggestions work on small static HTML pages.</p>" + back,
      );
    const path = url.searchParams.get("path") ?? pages[0];
    requireThat(pages.includes(path), "page", "Choose a listed page.");
    const texts = inv.source({ project, base: p.head!, path });
    const parts = passages(texts);
    const choose =
      pages.length > 1
        ? `<form><div class="inline">${hidden("project", project)}<select class="field" name="path" aria-label="Page">${pages.map((v) => `<option ${path === v ? "selected" : ""}>${e(v)}</option>`).join("")}</select><button class="mini">Show page</button></div></form>`
        : "";
    return screen(
      "Invite someone to help",
      `<p>For <strong>${e(p.name)} / ${e(path)}</strong></p>${choose}` +
        (parts.length
          ? `<p>They can leave feedback or suggest wording. You decide what goes live. Your connected AI can read their feedback when you ask. They can share the text they see with their AI.</p>
      <details><summary>See exactly what they can edit (${parts.length})</summary>${parts.map((x) => "<p>" + e(x.text) + "</p>").join("")}</details>` +
            control(
              csrf,
              "",
              "create",
              "Create invitation",
              hidden("project", project) +
                hidden("base", p.head) +
                hidden("path", path) +
                '<label>Their name<input class="field" name="name" maxlength="60" required autocomplete="off"></label><label>What should they check? (optional)<textarea class="field" name="note" placeholder="Could you check the time?" maxlength="300"></textarea></label>',
              true,
            )
          : "<p>This page needs a different kind of edit. Try a page with plain paragraphs or headings.</p>") +
        back,
    );
  }
  if (action === "cancel") {
    inv.close(
      i,
      i.feedback
        ? "dismissed"
        : i.state === "review"
          ? "declined"
          : "cancelled",
    );
    return redirect("/");
  }
  if (action === "publish") {
    await inv.publish(id, body!.get("digest") ?? "");
    return redirect("/");
  }
  if (action === "allow") {
    inv.allow(id, body!.get("phrase") ?? "");
    return redirect("/invitations?id=" + id);
  }
  if (url.searchParams.has("status"))
    return Response.json(
      { state: i.state },
      { headers: { "Cache-Control": "no-store" } },
    );
  const watch = `<span data-watch="/invitations?id=${i.id}&amp;status=1" data-state="${i.state}"></span>`;
  const cancel = control(
    csrf,
    i.id,
    "cancel",
    i.state === "review" ? "Decline" : "Stop sharing",
  );
  if (i.state === "review" && i.feedback) {
    const reply = inv.readFeedback(i.project);
    return screen(
      i.name + "’s reply",
      target(i) +
        `<p>Sent ${time(i.submitted!)}</p>` +
        (i.note
          ? `<div class="change"><small>Your question</small>${e(i.note)}</div>`
          : "") +
        ("passage" in reply && reply.passage
          ? `<div class="change"><small>On the page</small>${e(reply.passage.text)}</div>`
          : "") +
        `<div class="change"><small>${e(i.name)}</small>${i.feedback.answer === "looks_good" ? "Looks good" : e(i.feedback.comment)}</div>` +
        "<p>Your site is unchanged. You can ask your connected AI about this reply until you dismiss it or the invitation ends.</p>" +
        deadline(i) +
        back +
        control(csrf, i.id, "cancel", "Dismiss reply"),
    );
  }
  if (i.state === "review")
    return screen(
      "Review " + i.name + "’s changes",
      target(i) +
        `<p>Sent ${time(i.submitted!)}</p>` +
        comparison(inv, i) +
        `<div class="actions">${control(csrf, i.id, "publish", "Publish change", hidden("digest", i.digest), true)}${cancel}</div>` +
        deadline(i) +
        back,
    );
  if (i.state === "waiting")
    return screen(
      "Is this " + i.name + "?",
      target(i) +
        `<p>Ask ${e(i.name)} to send the code from their screen through your usual conversation. Allow access only if it matches.</p><div class="pair">${e(i.phrase)}</div><div class="actions">${control(csrf, i.id, "allow", "Allow " + i.name, hidden("phrase", i.phrase), true)}${cancel}</div>` +
        deadline(i) +
        back,
    );
  if (i.state === "sent")
    return screen(
      "Send this to " + i.name,
      target(i) +
        (link
          ? `<span data-created="/invitations?id=${i.id}"></span>` +
            copy(link, "Copy invitation")
          : "<p>Waiting for them to open the link. To make another link, stop sharing first.</p>") +
        "<p>Once they accept, compare the code here. You can come back from your sites.</p>" +
        watch +
        deadline(i) +
        cancel +
        back,
    );
  return screen(
    "Waiting for " + i.name,
    target(i) +
      "<p>Come back here to see their reply.</p>" +
      watch +
      deadline(i) +
      cancel +
      back,
  );
}

const cookieName = "__Host-jp-helper";
const cookie = (token: string, seconds: number, name = cookieName) =>
  name +
  "=" +
  token +
  "; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
  seconds;
export function tokenFrom(r: Request, name = cookieName) {
  const values = (r.headers.get("cookie") ?? "")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.startsWith(name + "="));
  requireThat(
    values.length === 1,
    "pair",
    "Open this in the browser where you accepted the invitation.",
    403,
  );
  return values[0].slice(name.length + 1);
}
export async function helperPage(
  inv: Invitations,
  request: Request,
  body: URLSearchParams | undefined,
  ai: boolean,
) {
  const url = new URL(request.url),
    action = body?.get("action");
  if (body) exactOrigin(request, url.origin);
  if (action === "accept") {
    const token = tokenFrom(request, "__Host-jp-claim");
    requireThat(
      token === body!.get("csrf"),
      "expired",
      "Open the invitation again.",
      403,
    );
    const next = await inv.claim(
      body!.get("id") ?? "",
      body!.get("secret") ?? "",
    );
    return redirect("/help", cookie(next, 900));
  }
  const id = url.searchParams.get("id");
  if (!body && id) {
    const i = inv.get(id);
    requireThat(
      i.state === "sent",
      "claimed",
      "This link has already been used. Open the paired browser.",
      403,
    );
    const csrf = randomToken();
    return screen(
      "Could you check this?",
      `<p>${e(new URL(i.url).hostname)} invites you to check a page. Send the owner a short code first.</p>` +
        form(
          "/help",
          csrf,
          hidden("id", id) +
            hidden("action", "accept") +
            '<input type="hidden" name="secret" data-secret><button class="button">Accept invitation</button>',
        ),
      { "Set-Cookie": cookie(csrf, 900, "__Host-jp-claim") },
    );
  }
  const token = tokenFrom(request),
    i = await inv.session(token);
  if (body)
    requireThat(
      !!i.csrf && i.csrf === body.get("csrf"),
      "session",
      "Reload the page.",
      403,
    );
  if (!body && url.searchParams.has("status"))
    return Response.json(
      { state: i.state },
      { headers: { "Cache-Control": "no-store" } },
    );
  if (action === "pair" && i.state === "allowed")
    return redirect("/help", cookie(await inv.rotate(token), 7 * 86400));
  if (i.state === "waiting" || i.state === "allowed") {
    return screen(
      "Send this code to the owner",
      `<div class="actions"><div class="pair">${e(i.phrase)}</div><button class="mini" data-copy>Copy code</button></div><p>Use the conversation where you received the link. This page opens automatically after approval.</p><form id="pair" data-watch="/help?status=1" data-state="waiting" action="/help" method="post">${hidden("csrf", i.csrf)}${hidden("action", "pair")}<button class="button line">Check for approval</button></form>` +
        deadline(i),
    );
  }
  inv.editing(i.id);
  if (action === "feedback") {
    inv.respond(
      i.id,
      body!.get("answer") ?? "",
      body!.get("comment") ?? "",
      body!.get("passage") ?? "",
    );
    return screen(
      "Thanks, you’re done.",
      "<p>The owner has your reply. You can close this page.</p>",
      { "Set-Cookie": cookie("", 0) },
    );
  }
  if (action === "send") {
    inv.submit(i.id, body!.get("digest") ?? "");
    return screen(
      "Sent for review",
      "<p>Your suggestion is in the owner’s Cockpit. Your access has ended. You can send them this link.</p>" +
        copy(url.origin + "/invitations?id=" + i.id, "Copy review link"),
      { "Set-Cookie": cookie("", 0) },
    );
  }
  if (action === "preview") {
    const edits = [...body!]
      .filter(([k]) => /^t\d+$/.test(k))
      .map(([id, text]) => ({ id, text: text.trim() }));
    const draft = await inv.propose(i.id, edits, body!.get("expected") ?? "");
    return screen(
      "Check your changes",
      comparison(inv, draft) +
        form(
          "/help",
          i.csrf!,
          hidden("action", "send") +
            hidden("digest", draft.digest) +
            '<button class="button">Send for review</button>',
        ) +
        '<p><a href="/help">Keep editing</a></p>',
    );
  }
  const parts = inv.text(i);
  const ask = i.digest
    ? ""
    : `
    <div id="excerpts"><p>Open the page above or tap a passage below to leave a note.</p>
    ${parts.map((x) => `<button class="extract" type="button" data-passage="${x.id}">${e(x.text)}</button>`).join("")}</div>
    <p class="small">Your reply goes to the owner and can be read by their connected AI. Sending it ends your access.</p>
    <div id="answers"><div class="actions">
    ${form("/help", i.csrf!, hidden("action", "feedback") + hidden("answer", "looks_good") + '<button class="button">Looks good</button>')}
    <button type="button" class="button line" id="problem">Something’s wrong</button></div></div>
    <form id="reply" hidden method="post" action="/help">
    ${hidden("csrf", i.csrf)}${hidden("action", "feedback")}${hidden("answer", "needs_work")}
    <label>About<select class="field" name="passage"><option value="">The whole page</option>${parts.map((x) => `<option value="${x.id}">${e(x.text)}</option>`).join("")}</select></label>
    <label>What did you notice?<textarea class="field" id="comment" name="comment" required maxlength="1000" placeholder="I thought we agreed on a later start."></textarea></label>
    <div class="actions"><button class="button">Send note</button><button type="button" id="cancel-note" class="mini">Cancel</button></div></form>`;
  const fields = parts
    .map(
      (p) =>
        `<label><span class="small muted" hidden>Before · ${e(p.text)}</span><textarea class="field" aria-label="Edit ${e(p.text.slice(0, 60))}" name="${p.id}" maxlength="2000" data-text="${e(p.text)}">${e(i.edits.find((x) => x.id === p.id)?.text ?? p.text)}</textarea></label>`,
    )
    .join("");
  return screen(
    i.digest ? "Check your wording" : "Could you check this?",
    target(i) +
      (i.note
        ? `<div class="change"><small>Owner’s request</small>${e(i.note)}</div>`
        : "") +
      ask +
      `<details id="corrections" ${i.digest ? "open" : ""}><summary>Suggest wording</summary>` +
      (ai
        ? `<details><summary>Use my AI</summary><p>Add this connector in your AI app. Approve it here in this browser as ${e(i.name)}. Your AI can read this page’s text and suggest edits.</p>${copy(url.origin + "/help/mcp", "Copy address")}</details>`
        : "") +
      `<p>Edit the words below. You can change up to five passages.</p><form id="edits" method="post" action="/help">${hidden("csrf", i.csrf)}${hidden("expected", i.digest ?? "")}${hidden("action", "preview")}${fields}<div class="bar"><p role="status"></p><button class="button" data-preview disabled>Review changes</button></div></form></details>`,
  );
}
