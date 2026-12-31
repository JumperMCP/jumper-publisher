import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { TestStore } from "../helpers";
import { Projects } from "../../src/projects";
import { Invitations } from "../../src/invitations";
import { helperPage, ownerHelp } from "../../src/help-ui";

test("private review on a phone targets the second identical date and shows the owner the same occurrence", async () => {
  const projects = new Projects(new TestStore(), "family");
  const source = `<link rel="stylesheet" href="day.css"><style>body {background:url(https://example.org/beacon)}</style>
 <h1>First event</h1><p>Sunday</p><h2>Second event</h2><p data-hit="t1">Sunday</p>
 <script>window.unwanted = true</script><form><input value="private"></form><p hidden>private</p>
 <a href="https://example.org/"><img src="https://example.org/img"></a>`;
  const rev = await projects.stage({
    name: "party",
    base_revision: null,
    files: {
      "index.html": source,
      "day.css": "@media(max-width:500px){p{color:rgb(7,8,9)}}",
    },
  });
  const p = projects.project(rev.project);
  projects.store.put("project:" + p.id, {
    ...p,
    live: rev.id,
    head: rev.id,
    owned: true,
    history: [rev.id],
  });
  const inv = new Invitations(projects, () => "epoch");
  const { invite, token } = await inv.create(
    p.id,
    rev.id,
    "index.html",
    "Robin",
    "Check Sunday",
    true,
  );
  const waiting = await inv.claim(invite.id, token);
  inv.allow(invite.id, inv.get(invite.id).phrase!);
  const session = await inv.rotate(waiting);
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE_PATH,
    args: ["--no-sandbox"],
  });
  try {
    const tab = await browser.newPage({
      viewport: { width: 375, height: 760 },
    });
    tab.setDefaultTimeout(6000);
    const requests: string[] = [];
    const origin = "https://review.test";
    await tab.route("**/*", async (route) => {
      const r = route.request();
      if (!r.url().startsWith(origin + "/")) {
        requests.push(r.url());
        return route.abort();
      }
      const body = r.postData()
        ? new URLSearchParams(r.postData()!)
        : undefined;
      const res = r.url().startsWith(origin + "/invitations")
        ? await ownerHelp(inv, new URL(r.url()), "owner")
        : await helperPage(
            inv,
            new Request(r.url(), {
              headers: { cookie: "__Host-jp-helper=" + session, origin },
            }),
            body,
            false,
          );
      await route.fulfill({
        status: res.status,
        headers: Object.fromEntries(res.headers),
        body: await res.text(),
      });
    });
    await tab.goto(origin + "/help");
    const frame = tab.frameLocator("iframe");
    const second = frame.locator('[data-hit="t3"]');
    await second.click();
    assert.equal(await tab.innerText("#about"), "2 of 2 · Sunday");
    assert.equal(
      await second.evaluate((x) => getComputedStyle(x).color),
      "rgb(7, 8, 9)",
    );
    assert.equal(
      await frame.locator("script,form,input,a,[hidden]").count(),
      0,
    );
    assert.equal(await tab.inputValue('[name="passage"]'), "t3");
    await tab.click("#cancel-note");
    await second.press("Enter");
    await tab.click("#wording");
    assert.equal(await tab.inputValue("#replacement"), "Sunday");
    await tab.fill("#replacement", "Monday");
    await tab.click("#review-one");
    await tab.getByText("Send for review", { exact: true }).click();
    await tab.getByText("Sent for review", { exact: true }).waitFor();
    assert.deepEqual(inv.get(invite.id).edits, [{ id: "t3", text: "Monday" }]);
    await tab.setViewportSize({ width: 1280, height: 900 });
    await tab.goto(origin + "/invitations?id=" + invite.id);
    await frame.locator("[data-selected][data-hit=t3]").waitFor();
    assert.equal(await frame.locator("[data-selected]").count(), 1);
    assert.deepEqual(requests, []);
    assert.equal(projects.project(p.id).live, rev.id);
  } finally {
    await browser.close();
  }
});
