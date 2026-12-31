// Fixed hops only. The installer handles an opaque state and public origin.
// The invitation and first edit stay in the sender origin's tab storage.
export const publisherOrigin =
  /^https:\/\/(?:publisher-[a-f0-9]{8}|chatgpt-publisher)\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev$/;

export const continuation = (step: "install" | "setup" | "finish") => `(()=>{
 try {
  const step="${step}", key="jp-install-return";
  const peer=${publisherOrigin};
  const valid=p=>peer.test(p.get("from"))&&/^[a-f0-9-]{36}$/.test(p.get("flow")||"")&&Number(p.get("until"))>Date.now()&&Number(p.get("until"))<=Date.now()+3600000;
  if(step==="setup" || (step==="install" && location.hash)){
    sessionStorage.removeItem(key);
    const p=new URLSearchParams(location.hash.slice(1));
    if(location.hash)history.replaceState(null,"",location.pathname+location.search);
    if(!valid(p))return;
    const state=new URLSearchParams({from:p.get("from"),flow:p.get("flow"),until:p.get("until")}).toString();
    if(step==="setup"){
      const form=document.querySelector("#owner-password").form;
      const submit=form.querySelector("button");
      submit.textContent="Save and review the website";
      form.addEventListener("submit",()=>{
        sessionStorage.setItem(key,state);
        const field=document.createElement("input");
        field.type="hidden";field.name="resume";field.value="1";form.append(field);
      });
      return;
    }
    sessionStorage.setItem(key,state);
  }
  const p=new URLSearchParams(sessionStorage.getItem(key)||"");
  if(!valid(p)){sessionStorage.removeItem(key);return}
  if(step==="install"){
    const link=document.querySelector("#open-publisher");
    if(link && peer.test(link.origin) && link.origin!==p.get("from")){
      link.hash=p.toString();
      link.textContent="Choose my password and continue";
      link.addEventListener("click",()=>sessionStorage.removeItem(key));
    }
  }
  if(step==="finish" && peer.test(location.origin)){
    sessionStorage.removeItem(key);
    if(location.origin!==p.get("from"))location.replace(p.get("from")+"/take#"+new URLSearchParams({flow:p.get("flow"),to:location.origin}));
  }
 }catch{}
})();`;

// Coarse snapshot from this tab's last authenticated view. Never fetch owner
// information for a logged-out page or render storage values as markup.
export const activityScript = `(()=>{
 try {
   const key="jp-last-activity", panel=document.querySelector("[data-activity]");
   const clear=()=>{sessionStorage.removeItem(key);sessionStorage.removeItem("incoming-site");sessionStorage.removeItem("jp-install-return")};
   document.querySelector('form[action="/logout"]')?.addEventListener("submit",clear);
   if(panel){
     sessionStorage.setItem(key,JSON.stringify({state:panel.dataset.activity,until:Date.now()+3600000}));
   }
   const note=document.querySelector("#last-activity");
   if(!note)return;
   const incoming=sessionStorage.getItem("incoming-site");
   const message=new Map([["shared","Invitation created"],["opened","Invitation opened"],["review","Something needs your review"],["received","Copy received"],["published","Copy published"]]);
   const last=JSON.parse(sessionStorage.getItem(key)||"null");
   if(incoming && location.pathname==="/login" && document.querySelector('[name=return_to]').value==="/"){
     note.textContent="A website is waiting for you. Sign in to review it.";
     document.querySelector('[name=return_to]').value="/receive";
   }else if(last?.until>Date.now() && message.has(last.state)){
     note.textContent="Last seen in this tab · "+message.get(last.state);
   }else return;
   note.hidden=false;
 }catch{}
})();`;
