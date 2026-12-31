import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { Projects } from "../../src/projects";
import { Handovers } from "../../src/handover";
import { landing, ownerTransfer, receiveLogin } from "../../src/handover-ui";
import { TestStore } from "../helpers";

test("try a change before signup and keep it through receiver login without sharing it with the installer", async () => {
  const origin = "https://publisher-1234abcd.one.workers.dev",
    dest = "https://publisher-4321dcba.two.workers.dev";
  const projects = new Projects(new TestStore(), "one");
  const rev = await projects.stage({
    base_revision: null,
    name: "Party",
    files: { "index.html": "<h1>Party</h1><p>Sunday</p>" },
  });
  projects.store.put("project:" + rev.project, {
    ...projects.project(rev.project),
    head: rev.id,
    live: rev.id,
    owned: true,
    history: [rev.id],
  });
  const sender = new Handovers(projects, origin, () => "first");
  const receiver = new Handovers(
    new Projects(new TestStore(), "two"),
    dest,
    () => "second",
  );
  const { link } = await sender.start(rev.project, rev.id);
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE_PATH,
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 830 },
    });
    let signedIn = false;
    const requested: string[] = [];
    await page.route("**/*", async (route) => {
      const r = route.request(),
        url = new URL(r.url());
      requested.push(r.url());
      if (![origin, dest].includes(url.origin)) return route.abort();
      const res =
        url.origin === origin
          ? await landing(
              sender,
              new Request(url, { headers: { Origin: origin } }),
              r.method() === "POST"
                ? new URLSearchParams(r.postData()!)
                : undefined,
            )
          : signedIn
            ? await ownerTransfer(receiver, url, "csrf")
            : receiveLogin();
      return route.fulfill({
        status: res.status,
        headers: Object.fromEntries(res.headers),
        body: await res.text(),
      });
    });
    await page.goto(link);
    assert.equal(new URL(page.url()).hash, "");
    await page.click("#try");
    await page.click("#trial summary");
    await page.selectOption("#words", "t1");
    await page.fill("#edit", "Friday");
    assert.equal(
      await page
        .locator('a:has-text("Install Publisher")')
        .getAttribute("href"),
      "https://publisher.jumpermcp.dev/",
    );
    await page.fill("#address", dest + "/mcp");
    await page.click('button:text-is("Continue")');
    await page.waitForSelector("#login-password");
    assert.equal(new URL(page.url()).hash, "");
    signedIn = true;
    await page.goto(dest + "/receive");
    assert.equal(await page.innerText("#diff"), "Sunday → Friday");
    assert.equal(await page.inputValue('[name="passage"]'), "t1");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.ok(
      requested.every(
        (url) => !url.includes("Friday") && !url.includes(link.split("#")[1]),
      ),
    );
    assert.equal(receiver.incoming().length, 0);
    assert.equal(
      projects.read(rev.project, rev.id, "index.html").text,
      "<h1>Party</h1><p>Sunday</p>",
    );
  } finally {
    await browser.close();
  }
});
