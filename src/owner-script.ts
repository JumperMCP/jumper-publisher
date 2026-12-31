// Copy buttons, local times, deadline conversion and live progress.
// Everything else on the page works without it.
export const ownerScript = `(() => {
  const prepare = () => {
    for (const button of document.querySelectorAll("[data-copy]")) button.hidden = false;
    const wallTime = date => new Date(date.getTime() - date.getTimezoneOffset()*60000).toISOString().slice(0,16);
    for (const input of document.querySelectorAll("[data-expiration]")) {
      const form = input.form;
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      form.querySelector("[data-zone]").textContent = "(" + zone + ")";
      if (input.dataset.expiration) input.value = wallTime(new Date(input.dataset.expiration));
      input.oninput = () => input.setCustomValidity("");
      form.onsubmit = event => {
        const when = new Date(input.value);
        if (!Number.isFinite(when.getTime()) || wallTime(when) !== input.value || when <= new Date()) {
          event.preventDefault();
          input.setCustomValidity("Choose a future time that exists in your time zone.");
          input.reportValidity();
          return;
        }
        input.removeAttribute("name");
        const instant = document.createElement("input");
        instant.type = "hidden"; instant.name = "at"; instant.value = when.toISOString();
        form.append(instant);
      };
    }
    const today = new Date(), yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    for (const time of document.querySelectorAll("time[datetime]")) {
      const at = new Date(time.dateTime), day = at.toDateString();
      if (time.hasAttribute("data-deadline")) {
        time.textContent = at.toLocaleString("en-GB", {day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZoneName:"short"});
        continue;
      }
      const clock = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      time.textContent = day === today.toDateString() ? "Today, " + clock
        : day === yesterday.toDateString() ? "Yesterday, " + clock
        : at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: at.getFullYear() === today.getFullYear() ? undefined : "numeric" });
    }
  };
  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select and copy it";
    }
  });
  let loading = false;
  const refresh = async () => {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch("/", { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
      const html = await response.text();
      // From <main> on: some browsers report the head's styles, which carry another nonce, as blocked.
      const next = new DOMParser().parseFromString(html.slice(html.indexOf("<main")), "text/html").querySelector("main");
      // Never replace the page under an open dialog or a field in use.
      if (response.ok && next && !document.querySelector(":popover-open, input:focus")) {
        const focused = document.activeElement?.getAttribute("popovertarget");
        document.querySelector("main").replaceWith(next);
        prepare();
        if (focused) document.querySelector('main [popovertarget="' + CSS.escape(focused) + '"]')?.focus();
      }
    } catch {
      // Signed out, or updating right now: the next round or a reload sorts it out.
    } finally {
      loading = false;
    }
  };
  setInterval(() => {
    if (!document.hidden && document.querySelector("[data-busy]")) refresh();
  }, 3000);
  // Websites are published from a chat in another tab; show the result on return.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  prepare();
})();`;
