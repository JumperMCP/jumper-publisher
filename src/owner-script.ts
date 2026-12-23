// The control panel's only script: copy buttons, local times and live progress.
// Everything else on the page works without it.
export const ownerScript = `(() => {
  const prepare = () => {
    for (const button of document.querySelectorAll("[data-copy]")) button.hidden = false;
    const today = new Date(), yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    for (const time of document.querySelectorAll("time[datetime]")) {
      const at = new Date(time.dateTime), day = at.toDateString();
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
