import { preview } from "./help-preview";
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
 const frame=document.querySelector("iframe[data-page]");
 const excerpts=document.querySelector("#excerpts");
 const nonce=document.currentScript.nonce;
 const modal=document.querySelector("#response");
 const replacement=document.querySelector("#replacement");
 const change=document.querySelector("#replace");
 const about=document.querySelector("#about");
 const switchMode=(writing)=>{
   reply.hidden=writing;change.hidden=!writing;
   (writing?replacement:note).focus();
 };
 const open=(id)=>{
   const f=id&&document.querySelector('#edits textarea[name="'+id+'"]');
   reply.reset();change.reset();
   reply.elements.passage.value=f?id:"";
   about.textContent=f?(f.dataset.location||"")+f.dataset.text:"The whole page";
   document.querySelector("#wording").hidden=!f;
   replacement.name=f?id:"";
   replacement.value=f?f.dataset.text:"";
   replacement.dataset.original=replacement.value;
   document.querySelector("#review-one").disabled=true;
   modal.showModal();switchMode(false);
 };
 if(reply){
   document.querySelector("#problem").onclick=()=>open("");
   for(const b of document.querySelectorAll("[data-passage]"))b.onclick=()=>open(b.dataset.passage);
   document.querySelector("#cancel-note").onclick=()=>modal.close();
   document.querySelector("#wording").onclick=()=>switchMode(true);
   document.querySelector("#leave-note").onclick=()=>switchMode(false);
   replacement.oninput=()=>{
     document.querySelector("#review-one").disabled=!replacement.value.trim()||replacement.value.trim()===replacement.dataset.original;
   };
   if(editor)editor.ontoggle=()=>{
     choices.hidden=editor.open;
     if(excerpts)excerpts.hidden=editor.open;
   };
 }
 if(frame){
   frame.onload=()=>{
     const doc=frame.contentDocument;
     if(!doc)return;
     const style=(text)=>{const tag=doc.createElement("style");tag.nonce=nonce;tag.textContent=text;doc.head.append(tag)};
     style(frame.dataset.css);
     style("html{overflow-wrap:anywhere}img{max-width:100%}*{animation:none!important;transition:none!important} [data-hit][role]{cursor:pointer!important} [data-hit][role]:hover,[data-hit]:focus-visible,[data-selected]{outline:3px solid #1462ee!important;outline-offset:2px!important;box-shadow:0 0 0 5px white!important}");
     const items=[...doc.querySelectorAll("[data-hit]")];
     frame.hidden=false;
     const visible=items.filter(el=>el.getClientRects().length && getComputedStyle(el).visibility==="visible" && getComputedStyle(el).opacity!=="0");
     if(!visible.length){
       // A site may hide its text until its own scripts run. Keep the plain list usable.
       frame.hidden=true;return;
     }
     const selected=visible.find(el=>el.hasAttribute("data-selected"));
     if(!reply&&!selected){frame.hidden=true;return}
     if(selected){
       const rect=selected.getBoundingClientRect();
       doc.documentElement.scrollTop=Math.max(0,rect.top-frame.clientHeight/3);
       return;
     }
     if(!reply)return;
     const pick=(target)=>{
       const el=target.closest("[data-hit]");
       open(el?.dataset.hit||"");
     };
     doc.addEventListener("click",e=>{e.preventDefault();pick(e.target)});
     doc.addEventListener("keydown",e=>{
       if((e.key==="Enter"||e.key===" ")&&e.target.closest("[data-hit]")){e.preventDefault();pick(e.target)}
     });
     document.querySelector("#plain").open=false;
     document.querySelector("#plain summary").hidden=false;
     document.querySelector("#guide").textContent="Tap the words you’d like to change.";
   };
   frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; img-src data:; style-src &apos;nonce-'+nonce+'&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;">'+frame.dataset.page;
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
  extraScript = "",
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
 iframe[data-page]{width:100%;height:clamp(260px,48dvh,590px);border:1px solid #bbb;border-radius:8px;background:white}
 #response{width:min(460px,94vw);border:0;border-radius:12px;padding:20px;max-height:90dvh;overflow:auto}
 #response::backdrop{background:#0007}
 #response #about{max-height:22dvh;overflow:auto;overflow-wrap:anywhere}
 #response .inline{justify-content:space-between}
 #response textarea{min-height:112px}
 #plain summary{font-size:14px;margin-top:8px}
 #plain[open] summary{margin-bottom:8px}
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
    script: js + extraScript,
    masthead: extraScript
      ? "<small>Website handover</small>"
      : "<small>Page review</small>",
    main: `<h1>${e(title)}</h1>${body}`,
    footer: extraScript
      ? "Each owner controls their own site."
      : "The site owner decides what goes live.",
    csp:
      "img-src data:; form-action 'self'" +
      (body.includes("<iframe ") ? "; frame-src 'self'" : ""),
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
const locationLabel = (part?: { occurrence?: string }) =>
  part?.occurrence ? " · " + e(part.occurrence) : "";
function comparison(inv: Invitations, i: Invitation) {
  const texts = inv.text(i);
  return (
    preview(
      inv,
      i,
      i.edits.map((x) => x.id),
    ) +
    i.edits
      .map(
        (edit) =>
          `<div class="change"><small>Before${locationLabel(texts.find((p) => p.id === edit.id))}</small><div>${e(texts.find((p) => p.id === edit.id)!.text)}</div><small>After</small><div><strong>${e(edit.text)}</strong></div></div>`,
      )
      .join("")
  );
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
      body!.get("visual") === "1",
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
        "<p>Choose a published HTML page to request feedback.</p>" + back,
      );
    const path = url.searchParams.get("path") ?? pages[0];
    requireThat(pages.includes(path), "page", "Choose a listed page.");
    const texts = inv.reviewSource({ project, base: p.head!, path });
    const parts = passages(texts);
    const choose =
      pages.length > 1
        ? `<form><div class="inline">${hidden("project", project)}<select class="field" name="path" aria-label="Page">${pages.map((v) => `<option ${path === v ? "selected" : ""}>${e(v)}</option>`).join("")}</select><button class="mini">Show page</button></div></form>`
        : "";
    return screen(
      "Invite someone to help",
      `<p>For <strong>${e(p.name)} / ${e(path)}</strong></p>${choose}` +
        (parts.length
          ? `<p>They can leave feedback or suggest wording. Their preview includes these passages, page styles and small linked images. You decide what goes live.</p>
      <details><summary>See exactly what they can edit (${parts.length})</summary>${parts.map((x) => "<p>" + e(x.text) + "</p>").join("")}</details>`
          : "<p>They can open the live page and send you a note.</p>") +
        "<p>Your connected AI can read their feedback when you ask. They can share what they see with their AI.</p>" +
        control(
          csrf,
          "",
          "create",
          "Create invitation",
          hidden("visual", "1") +
            hidden("project", project) +
            hidden("base", p.head) +
            hidden("path", path) +
            '<label>Their name<input class="field" name="name" maxlength="60" required autocomplete="off"></label><label>What should they check? (optional)<textarea class="field" name="note" placeholder="Could you check the time?" maxlength="300"></textarea></label>',
          true,
        ) +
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
          ? preview(inv, i, [reply.passage.id]) +
            `<div class="change"><small>On the page${locationLabel(reply.passage)}</small>${e(reply.passage.text)}</div>`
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
    <div id="excerpts">${
      parts.length
        ? `<p id="guide">Tap a passage to leave a note.</p>${preview(inv, i)}
    <details id="plain" open><summary hidden>Show plain text</summary>${parts.map((x) => `<button class="extract" type="button" data-passage="${x.id}">${e(x.text)}${locationLabel(x)}</button>`).join("")}</details>`
        : "<p>Open the page above, then come back here to reply.</p>"
    }</div>
    <p class="small">Your reply goes to the owner and can be read by their connected AI. Sending it ends your access.</p>
    <div id="answers"><div class="actions">
    ${form("/help", i.csrf!, hidden("action", "feedback") + hidden("answer", "looks_good") + '<button class="button">Looks good</button>')}
    <button type="button" class="button line" id="problem">Something’s wrong</button></div></div>
    <dialog id="response" aria-label="Your reply">
    <div class="inline"><strong>Your reply</strong><button type="button" id="cancel-note" class="mini">Cancel</button></div>
    <div id="about" class="change"></div>
    <form id="reply" method="post" action="/help">
    ${hidden("csrf", i.csrf)}${hidden("action", "feedback")}${hidden("answer", "needs_work")}${hidden("passage", "")}
    <label>What did you notice?<textarea class="field" id="comment" name="comment" required maxlength="1000" placeholder="I thought we agreed on a later start."></textarea></label>
    <div class="actions"><button class="button">Send note</button><button type="button" id="wording" class="mini">Suggest wording</button></div></form>
    <form id="replace" hidden method="post" action="/help">
    ${hidden("csrf", i.csrf)}${hidden("action", "preview")}${hidden("expected", "")}
    <label>Your wording<textarea class="field" id="replacement" required maxlength="2000"></textarea></label>
    <div class="actions"><button class="button" id="review-one" disabled>Review change</button><button class="mini" type="button" id="leave-note">Leave a note</button></div></form></dialog>`;
  const fields = parts
    .map(
      (p) =>
        `<label><span class="small muted" hidden>Before · ${e(p.text)}</span><textarea class="field" aria-label="Edit ${e(p.text.slice(0, 60))}" name="${p.id}" maxlength="2000" data-location="${p.occurrence ? e(p.occurrence) + " · " : ""}" data-text="${e(p.text)}">${e(i.edits.find((x) => x.id === p.id)?.text ?? p.text)}</textarea></label>`,
    )
    .join("");
  return screen(
    i.digest ? "Check your wording" : "Could you check this?",
    target(i) +
      (i.note
        ? `<div class="change"><small>Owner’s request</small>${e(i.note)}</div>`
        : "") +
      ask +
      (parts.length
        ? `<details id="corrections" ${i.digest ? "open" : ""}><summary>Suggest several changes</summary>` +
          (ai
            ? `<details><summary>Use my AI</summary><p>Add this connector in your AI app. Approve it here in this browser as ${e(i.name)}. Your AI can read this page’s text and suggest edits.</p>${copy(url.origin + "/help/mcp", "Copy address")}</details>`
            : "") +
          `<p>Edit the words below. You can change up to five passages.</p><form id="edits" method="post" action="/help">${hidden("csrf", i.csrf)}${hidden("expected", i.digest ?? "")}${hidden("action", "preview")}${fields}<div class="bar"><p role="status"></p><button class="button" data-preview disabled>Review changes</button></div></form></details>`
        : ""),
  );
}
