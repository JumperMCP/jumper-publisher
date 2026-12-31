import { publisherOrigin } from "./continuation";
import { Handovers } from "./handover";
import { screen, redirect } from "./help-ui";
import { escapeHtml as e, form, hidden } from "./ui";
import { requireThat } from "./types";
import { exactOrigin } from "./security";
import { ownerLogin } from "./owner-ui";

const back = '<p><a href="/">Back to my sites</a></p>';
const copy = (value: string, label: string) =>
  `<div class="inline"><input class="field" aria-label="${label}" readonly value="${e(value)}"><button type="button" class="button" data-copy>${label}</button></div>`;
const action = (
  path: string,
  csrf: string,
  id: string,
  name: string,
  label: string,
  extra = "",
  secondary = false,
) =>
  form(
    path,
    csrf,
    hidden("id", id) +
      hidden("action", name) +
      extra +
      `<button class="button${secondary ? " line" : ""}">${label}</button>`,
  );

// Keep the invitation out of HTTP URLs, the installer, referrers and AI chats.
// Only the recipient's own signed-in Publisher gets the proposed change.
const script = `(()=>{
 const q=s=>document.querySelector(s);
 const hash=location.hash.slice(1);
 if(hash)history.replaceState(null,"",location.pathname+location.search);
 const start=q("#try");
 if(start){
   const peerPattern=${publisherOrigin};
   const resume=new URLSearchParams(hash);
   const key="jp-outgoing";
   if(resume.has("flow")){
     start.disabled=true;
     q("#info").textContent="Open the original invitation again and choose I already use Publisher.";
     try{
       const saved=JSON.parse(sessionStorage.getItem(key)||"null");
       const to=resume.get("to");
       if(!saved||saved.until<=Date.now()||saved.flow!==resume.get("flow")||!peerPattern.test(to)||to===location.origin)return;
       sessionStorage.removeItem(key);
       location.replace(to+"/receive#"+saved.ticket);
     }catch{}
     return;
   }
   const id=new URL(location.href).searchParams.get("id");
   const secret=hash;
   if(!secret){start.disabled=true;q("#info").textContent="Open the complete link from the sender."}
   start.onclick=async()=>{
    start.disabled=true;
    try{
     const r=await fetch("/take",{method:"POST",body:new URLSearchParams({id,secret})});
     if(!r.ok)throw Error();
     const d=await r.json();
     q("h1").textContent=d.name;
     q("#site").href=d.url;q("#site").textContent=d.url;
     q("#intro").hidden=true;q("#next").hidden=false;
     const list=q("#words"),edit=q("#edit");
     for(const item of d.parts)list.add(new Option(item.text.slice(0,90),item.id));
     q("#trial").hidden=!d.parts.length;
     const show=()=>{edit.value=d.parts[list.selectedIndex]?.text||""};
     edit.oninput=()=>{list.disabled=edit.value.trim()!==d.parts[list.selectedIndex].text};
     q("#reset").onclick=()=>{show();list.disabled=false};
     list.onchange=show;show();
     const ticket=()=>{
         const params=new URLSearchParams({id,secret,digest:d.digest,source:location.origin,name:d.name});
         const selected=d.parts[list.selectedIndex];
         if(selected&&edit.value.trim()!==selected.text){
           if(!edit.value.trim()||/[<>]/.test(edit.value)||edit.value.includes("{{")||edit.value.includes("$"+"{")){q("#error").textContent="Use plain wording for your change.";return}
           params.set("passage",selected.id);params.set("text",edit.value.trim());params.set("before",selected.text);
         }
         return params.toString();
     };
     q("#install").onclick=event=>{
       event.preventDefault();
       const value=ticket();
       if(!value)return;
       try{
         const flow=crypto.randomUUID(),until=Date.now()+3600000;
         sessionStorage.setItem(key,JSON.stringify({ticket:value,flow,until}));
         location.assign(q("#install").href+"#"+new URLSearchParams({flow,until,from:location.origin}));
       }catch{q("#error").textContent="Allow tab storage to continue, then try again."}
     };
     q("#continue").onsubmit=event=>{
       event.preventDefault();
       try{
         const peer=new URL(q("#address").value.trim());
         if(!peerPattern.test(peer.origin)||peer.origin===location.origin||peer.username||peer.password||peer.search||peer.hash||!["/","/mcp"].includes(peer.pathname))throw Error();
         const value=ticket();
         if(value)location.assign(peer.origin+"/receive#"+value);
       }catch{q("#error").textContent="Paste your Publisher’s address or its AI connection address."}
     };
    }catch{q("#info").textContent="Check your connection and try again. If this link was already accepted, open your Publisher.";start.disabled=false}
   };
 }
 if(location.pathname==="/receive"){
   const key="incoming-site";
   if(hash){
     try{sessionStorage.setItem(key,hash)}catch{q("h1").textContent="Allow tab storage and reopen the invitation.";return}
     // A cross-site GET omits the Strict session cookie. Retry once from here.
     if(q("#login-password")){location.replace("/receive");return}
   }
   if(q("#consent")){
     const params=new URLSearchParams(sessionStorage.getItem(key)||"");
     if(!params.get("id"))return;
     q("#missing").hidden=true;
     q("#consent").hidden=false;
     q("#from").textContent=params.get("source");
     q("#title").textContent=params.get("name");
     if(params.has("text"))q("#diff").textContent=params.get("before")+" → "+params.get("text");
     for(const input of q("#consent").querySelectorAll("[data-ticket]"))input.value=params.get(input.name)||"";
   }
   if(q("#clear")||q("#waiting"))sessionStorage.removeItem(key);
 }
 if(q("#waiting")||q("#sending"))setInterval(async()=>{
   if(document.hidden)return;
   try{
    const r=await fetch(location.pathname+location.search+"&poll=1",{cache:"no-store"});
    if(!r.ok)return;
    const status=await r.json();
    if(status.ready)location.replace(location.pathname+location.search);
    else if(status.opened && q("#sending"))q("#sending").textContent="Invitation opened. Waiting for a request.";
   }catch{}
 },5000);
})();`;
const show = (title: string, body: string) =>
  screen(title, body, undefined, 200, script);
export function receiveLogin() {
  return show(
    "Review a website",
    "<p>Sign in to review the invitation. You decide whether to accept.</p>" +
      ownerLogin("/receive"),
  );
}
export async function landing(
  h: Handovers,
  request: Request,
  body?: URLSearchParams,
) {
  if (body) {
    exactOrigin(request, h.origin);
    return Response.json(
      await h.inspect(body.get("id") ?? "", body.get("secret") ?? ""),
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  return show(
    "A website for you",
    `<div id="intro"><p id="info">Look around and try a change before you sign up. The original stays online.</p><button class="button" id="try">Open invitation</button></div>
 <section id="next" class="stack" hidden>
 <a id="site" target="_blank" rel="noreferrer"></a>
 <details id="trial"><summary>Try a change</summary><label>Choose a passage<select id="words" class="field"></select></label><label>Your wording<textarea maxlength="2000" class="field" id="edit"></textarea></label><p>Your change goes into your private copy.</p><button type="button" id="reset" class="mini">Reset wording</button></details>
 <h2>Keep your own copy</h2>
 <p>Cloudflare hosts your copy. <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noreferrer">Create an account</a> if you need one, then verify your email.</p>
 <p><a class="button" id="install" href="https://publisher.jumpermcp.dev/" rel="noreferrer">Install Publisher</a></p>
 <p>Finish setup in this tab within an hour. You’ll come straight back to review your copy.</p>
 <p role="alert" id="error"></p>
 <details id="existing"><summary>I already use Publisher</summary>
 <form id="continue"><label>Your Publisher address<input class="field" required type="url" autocomplete="off" id="address" placeholder="https://publisher-…workers.dev/mcp"></label><button class="button">Continue</button></form></details></section>`,
  );
}
export async function ownerTransfer(
  h: Handovers,
  url: URL,
  csrf: string,
  b?: URLSearchParams,
) {
  h.collect();
  const id = b?.get("id") ?? url.searchParams.get("id") ?? "",
    op = b?.get("action");
  if (url.pathname === "/receive") {
    if (op === "accept") {
      const row = await h.accept(
        b!.get("source") ?? "",
        id,
        b!.get("secret") ?? "",
        b!.get("digest") ?? "",
        b!.get("passage")
          ? { id: b!.get("passage")!, text: b!.get("text") ?? "" }
          : undefined,
      );
      return redirect("/receive?id=" + row.id);
    }
    if (op === "decline") {
      h.decline(id);
      return redirect("/");
    }
    if (!id)
      return show(
        "Receive a website",
        `<p id="missing">Open the original invitation and choose I already use Publisher.</p>
   <div id="consent" hidden><strong id="title"></strong><p>From <span id="from"></span></p><p id="diff" class="change"></p>
   <p>Only accept a site from someone you trust. This makes a private copy in your account. You decide when to publish. The sender can check delivery and see your new public address for seven days.</p>
   ${form("/receive", csrf, hidden("action", "accept") + ["id", "source", "secret", "digest", "passage", "text"].map((k) => '<input type="hidden" data-ticket name="' + k + '">').join("") + '<button class="button">Accept private copy</button>')}</div>${back}`,
      );
    const row = h.incoming().find((r) => r.id === id);
    if (url.searchParams.has("poll"))
      return Response.json(
        { ready: !row || !!row.project },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (!row) return show("This handover has ended", back);
    if (row.pairingKey)
      return show(
        "Finish connecting",
        `<p>Try accepting the invitation again in the same tab. If the sender cancelled it, close this request and ask for a fresh link.</p><p><a href="/receive">Try again</a></p>${action("/receive", csrf, id, "decline", "Close request", "", true)}${back}`,
      );
    if (!row.project)
      return show(
        "One last check",
        `<p id="waiting">Send this code to the person who gave you the site, in your usual conversation. This page updates when they approve.</p>${copy(row.code, "Copy code")}<p>You can return from your websites.</p>${action("/receive", csrf, id, "decline", "Decline", "", true)}${back}`,
      );
    const p = h.projects.project(row.project);
    return show(
      "Your copy is ready",
      `<p id="clear"><strong>${e(p.name)}</strong> is in your account. The original stays with its owner.</p><p>Ask your connected AI to open your copy and make a change, or use Manage to publish it yourself.</p>${copy("Open my received Publisher project " + p.id + ". Show me the start page and wait before publishing.", "Copy prompt")}${back}`,
    );
  }
  if (op === "cancel") {
    h.cancel(id);
    return redirect("/");
  }
  if (op === "create") {
    const { o, link } = await h.start(
      b!.get("project") ?? "",
      b!.get("base") ?? "",
    );
    return show(
      "Send this link",
      `<span data-created="/give?id=${o.id}"></span><p>Anyone with this link can preview the start page’s editable text. It lasts seven days. Share it directly with the recipient.</p>${copy(link, "Copy invitation")}<p id="sending">This page updates when they accept. You can also come back from your websites.</p><a href="/give?id=${o.id}">Check for a request</a>${back}`,
    );
  }
  if (op === "send") {
    await h.deliver(id, b!.get("code") ?? "");
    return redirect("/give?id=" + id);
  }
  if (op === "status") {
    await h.check(id);
    return redirect("/give?id=" + id);
  }
  if (id) {
    const o = h.get(id);
    if (url.searchParams.has("poll"))
      return Response.json(
        { ready: !!o.code, opened: !!o.opened },
        { headers: { "Cache-Control": "no-store" } },
      );
    const name = e(h.projects.project(o.project).name);
    return show(
      o.delivered
        ? "Received and editable"
        : o.code
          ? "Check the recipient"
          : "Waiting for the recipient",
      `<p><strong>${name}</strong></p>` +
        (o.delivered
          ? `<p>They have an independent copy. You decide when to take your original offline.</p>${o.live ? `<p><a rel="noreferrer" target="_blank" href="${e(o.live)}">Open their published site</a></p>` : "<p>Publication is still unconfirmed.</p>"}${action("/give", csrf, id, "status", "Check publication")}`
          : o.code
            ? `<p>Only send the files if the intended recipient gave you this code.</p><div class="pair">${e(o.code)}</div><p>Destination · ${e(o.destination)}</p>${action("/give", csrf, id, "send", "Codes match. Send copy", hidden("code", o.code))}`
            : o.opened
              ? '<p id="sending">Invitation opened. Waiting for a request.</p>'
              : '<p id="sending">This page updates when they accept. To create another link, cancel this one first.</p>') +
        action(
          "/give",
          csrf,
          id,
          "cancel",
          o.delivered ? "Close receipt" : "Cancel handover",
          "",
          true,
        ) +
        back,
    );
  }
  const p = h.projects.project(url.searchParams.get("project") ?? "");
  const existing = h.outgoing().find((x) => x.project === p.id);
  if (existing) return redirect("/give?id=" + existing.id);
  const m = h.describe(p.id, p.head ?? "");
  return show(
    "Hand over " + p.name,
    `<p>The recipient gets a private copy and can publish it at a new address. Your site stays online. Your history, private replies and account access stay with you.</p><p>The full copy includes all ${m.files.length} files, even those with no links to them, and the serving rules. Remove anything private first. A custom domain needs a separate move.</p><div class="change">${m.files.map((f) => e(f.path)).join("\n")}</div>${action("/give", csrf, "", "create", "Create handover link", hidden("project", p.id) + hidden("base", p.head))}${back}`,
  );
}
