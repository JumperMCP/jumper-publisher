import { installationPage } from "../../src/installer/ui";
import { page as panel } from "../../src/ui";
import { ownerSetup, ownerLogin } from "../../src/owner-ui";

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
    await page.click("#existing summary");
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

test("same-tab install resumes a private edit through a separate authorization origin and Strict cookie", async () => {
  const from = "https://publisher-1234abcd.one.workers.dev",
    to = "https://publisher-4321dcba.two.workers.dev",
    installer = "https://publisher.jumpermcp.dev";
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE_PATH,
    args: ["--no-sandbox"],
  });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const requests: string[] = [];
    const receiver = new Handovers(
      new Projects(new TestStore(), "two"),
      to,
      () => "owner",
    );
    let complete = false;
    await page.route("**/*", async (route) => {
      const r = route.request(),
        u = new URL(r.url());
      if (!r.isNavigationRequest() && u.pathname !== "/take")
        return route.abort();
      const send = async (res: Response) =>
        route.fulfill({
          status: res.status,
          headers: Object.fromEntries(res.headers),
          body: await res.text(),
        });
      if (u.origin === from) {
        if (r.method() === "POST")
          return send(
            Response.json({
              parts: [{ id: "t1", text: "Sunday" }],
              name: "Secret Party",
              url: from,
              digest: "digest",
            }),
          );
        return send(await landing(receiver, new Request(u)));
      }
      requests.push([r.url(), r.postData(), r.headers().referer].join(" "));
      if (u.origin === installer)
        return send(
          installationPage({
            step: complete ? "complete" : "authorize",
            csrf: "test",
            worker: "publisher-4321dcba",
            subdomain: "two",
            setup: "setup-token",
          }),
        );
      if (u.origin === "https://example.org")
        return route.fulfill({
          contentType: "text/html",
          body: '<a href="' + installer + '/">Return</a>',
        });
      if (u.origin !== to) return route.abort();
      if (u.pathname === "/setup") {
        if (r.method() === "GET")
          return send(
            panel("Password", ownerSetup(to, "setup-token", false), {
              setup: "setup",
            }),
          );
        assert.equal(new URLSearchParams(r.postData()!).get("resume"), "1");
        return send(
          panel("Ready", "", {
            setup: "finish",
            headers: {
              "Set-Cookie":
                "__Host-publisher=test; Path=/; Secure; HttpOnly; SameSite=Strict",
            },
          }),
        );
      }
      if (u.pathname === "/receive")
        return send(
          (await r.headerValue("cookie"))?.includes("__Host-publisher=test")
            ? await ownerTransfer(receiver, u, "csrf")
            : receiveLogin(),
        );
      if (u.pathname === "/login") return send(panel("Welcome", ownerLogin()));
      return send(
        panel(
          "Home",
          '<p data-activity="opened">Private party</p><form action="/logout"><button>Sign out</button></form>',
          { cockpit: true },
        ),
      );
    });
    await page.goto(from + "/take?id=invitation-id#invitation-secret");
    await page.click("#try");
    await page.click("#trial summary");
    await page.fill("#edit", "Friday");
    await page.click("#install");
    await page.waitForURL(installer + "/");
    const state = await page.evaluate(() =>
      sessionStorage.getItem("jp-install-return"),
    );
    assert.ok(state && state.includes("flow="));
    assert.doesNotMatch(state, /Friday|invitation|Party|digest/);
    await page.goto("https://example.org/");
    complete = true;
    await page.click("a");
    await page.click("#open-publisher");
    await page.fill("#owner-password", "a safe test password");
    await page.click('button[type="submit"],button.main');
    await page.waitForSelector("#consent:not([hidden])");
    assert.equal(page.url(), to + "/receive");
    assert.equal(await page.innerText("#diff"), "Sunday → Friday");
    assert.equal(receiver.incoming().length, 0);
    assert.doesNotMatch(
      requests.join(" "),
      /Friday|invitation|Party|digest|flow=/,
    );
    const resume =
      from +
      "/take#" +
      new URLSearchParams({
        flow: new URLSearchParams(state).get("flow")!,
        to,
      });
    await page.goto(resume);
    assert.equal(await page.isDisabled("#try"), true);
    const flow = new URLSearchParams(state).get("flow")!;
    for (const [until, target] of [
      [Date.now() + 60000, to + ".example.org"],
      [Date.now() - 1000, to],
    ] as const) {
      await page.evaluate(
        ({ flow, until }) =>
          sessionStorage.setItem(
            "jp-outgoing",
            JSON.stringify({ flow, until, ticket: "fake" }),
          ),
        { flow, until },
      );
      await page.goto(
        from +
          "/take?retry=" +
          until +
          "#" +
          new URLSearchParams({ flow, to: target }),
      );
      assert.equal(await page.isDisabled("#try"), true);
      assert.equal(new URL(page.url()).origin, from);
    }
    await page.goto(to + "/login");
    assert.match(await page.innerText("#last-activity"), /waiting/);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(to + "/");
    await page.goto(to + "/login");
    assert.match(await page.innerText("#last-activity"), /Invitation opened/);
    assert.doesNotMatch(await page.innerText("body"), /Private party/);
    await page.goto(to + "/");
    await page.evaluate(() =>
      document.querySelector("form")!.dispatchEvent(new Event("submit")),
    );
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem("jp-last-activity")),
      null,
    );
    const fresh = await page.context().newPage();
    await fresh.route("**/*", async (route) => {
      const res = panel("Welcome", ownerLogin());
      await route.fulfill({
        body: await res.text(),
        headers: Object.fromEntries(res.headers),
      });
    });
    await fresh.goto(to + "/login");
    assert.equal(await fresh.isHidden("#last-activity"), true);
  } finally {
    await browser.close();
  }
});
