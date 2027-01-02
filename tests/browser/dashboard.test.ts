import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { dashboard } from "../../src/dashboard";
import { installationError, installationPage } from "../../src/installer/ui";
import {
  consentHelp,
  consentPage,
  ownerLogin,
  ownerSetup,
  setupHelp,
  sharingSetup,
} from "../../src/owner-ui";
import type { Operation } from "../../src/types";
import { form, page } from "../../src/ui";

type Input = Parameters<typeof dashboard>[0];
const now = Date.now();
const operation = (over: Partial<Operation>): Operation => ({
  id: "operation-" + Math.random(),
  project: "project-1",
  revision: "revision",
  base: "revision",
  kind: "publish",
  state: "published",
  attempts: 0,
  created: now,
  ...over,
});
function everyday(count: number): Input {
  return {
    origin: "https://publisher-c047d890.example.workers.dev",
    account: "test-account",
    version: "0.1.10",
    csrf: "test-csrf",
    key: "connected",
    projects: {
      projects: Array.from({ length: count }, (_, i) => ({
        id: `project-${i}`,
        name:
          i === 1
            ? "Dog tattoo: a lasting portrait of a very good boy"
            : "Website " + (i + 1),
        hostname: "site-" + i,
        url: `https://site-${i}.example.workers.dev`,
        head: "revision",
        live: i === 2 ? null : "revision",
        ...(i === 3
          ? { readers: ["robin@example.org", "sam@example.org"] }
          : {}),
        history: ["first", "revision"],
        created: now,
        owned: true,
      })),
      next_cursor: null,
      retained_bytes: 8832,
      limit_bytes: 262144000,
    },
    versions: () => [
      {
        number: 23,
        from: 22,
        created: now,
        files: { added: ["photo.png"], edited: ["index.html"], removed: [] },
      },
      {
        number: 22,
        from: 21,
        restored: 20,
        created: now - 60000,
        files: {
          added: [],
          edited: ["index.html", "a.html", "<b>.html", "d.html", "e.html"],
          removed: [],
        },
      },
      ...Array.from({ length: 18 }, (_, i) => ({
        number: 21 - i,
        from: 20 - i,
        created: now - 120000,
      })),
    ],
    operations: [
      operation({ created: now - 1000 }),
      operation({ project: "project-2", kind: "unpublish" }),
      operation({ project: "gone", name: "Old page", kind: "delete" }),
      operation({
        project: "project-3",
        state: "failed",
        error: { code: "cloudflare_error", message: "Cloudflare said no." },
      }),
      ...Array.from({ length: 6 }, () => operation({ project: "project-4" })),
    ],
    clients: ["ChatGPT", "Claude", "Claude Code"].map((name, i) => ({
      grant: "grant-" + i,
      name,
      callback: i === 2 ? "http://localhost:53682/callback" : "https://x.test/",
      approved: now,
      lastUsed: i ? undefined : now,
    })),
    localSignIn: true,
    localSignInForced: false,
    receipt: { publisher: "https://publisher-c047d890.example.workers.dev" },
  };
}
const review = (version: string): Input["update"] => ({
  id: "review",
  state: "review",
  from: "0.1.10",
  created: now,
  attempts: 0,
  release: {
    signature: "reviewed",
    manifest: {
      version,
      commit: "a".repeat(40),
      schema: 1,
      migration_tag: "v1",
      durable_object_class: "Publisher",
      compatibility_date: "2026-09-01",
      modules: [],
      notes: "Release notes remain readable",
    },
  },
});
const install = {
  csrf: "test-csrf",
  worker: "publisher-c047d890",
  subdomain: "example",
  setup: "token",
};
const cockpit = (input: Input) =>
  page("", dashboard(input), {
    cockpit: true,
    signOut: `<div class="signout">${form("/logout", "test-csrf", "<button>Sign out</button>")}</div>`,
  });
const failure =
  "Cloudflare could not complete the storage step (HTTP 403; error 10000). Check required permissions, account verification, account limits and workers.dev activation, then resume.";
const sharingPage = (key: boolean, error?: string) => {
  const { main, aside } = sharingSetup({
    account: "test-account",
    csrf: "test-csrf",
    key,
    project: "project-1",
    base: "revision",
    expected: "",
    readers: "robin@example.org\nsam@example.org",
    error,
  });
  return page("Two things to set up first.", main, { aside });
};
let working = true;
const screens: Record<string, () => Response> = {
  "/": () => cockpit(everyday(8)),
  "/full": () => cockpit(everyday(20)),
  "/one": () => cockpit(everyday(1)),
  "/empty": () =>
    cockpit({
      ...everyday(0),
      key: "missing",
      operations: [],
      clients: [],
    }),
  "/refused": () =>
    cockpit({ ...everyday(20), key: "refused", update: review("0.1.11") }),
  "/connect": () => cockpit({ ...everyday(3), clients: [] }),
  "/current": () => cockpit({ ...everyday(8), update: review("0.1.10") }),
  "/available": () => cockpit({ ...everyday(20), update: review("0.1.11") }),
  "/setup": () =>
    page("Choose your password.", ownerSetup("https://p.test", "t", false), {
      aside: setupHelp,
    }),
  "/consent": () =>
    page(
      "Let ChatGPT in?",
      consentPage("ChatGPT", "http://localhost:53682/callback", "h", "c"),
      { aside: consentHelp },
    ),
  "/sharing-setup": () =>
    sharingPage(true, "Cloudflare did not accept this key. Copy it again."),
  "/sharing-zero-trust": () =>
    sharingPage(
      false,
      "Cloudflare says Zero Trust is not turned on yet. If you just did it, wait a minute and try again.",
    ),
  "/login": () => page("Welcome back.", ownerLogin("/", "Incorrect password.")),
  "/install": () => installationPage({ ...install, step: "authorize" }),
  "/install-account": () =>
    installationPage({
      ...install,
      step: "account",
      accounts: [{ id: "a", name: "Maria’s account" }],
    }),
  "/install-working": () => installationPage({ ...install, step: "storage" }),
  "/install-paused": () =>
    installationPage({ ...install, step: "storage", error: failure }),
  "/install-done": () => installationPage({ ...install, step: "complete" }),
  "/install-error": () => installationError(failure, 503, "test-csrf"),
};
const reviewDirectory = join(tmpdir(), "publisher-design-review");

async function open(
  run: (tab: Page, origin: string, posts: URLSearchParams[]) => Promise<void>,
) {
  const posts: URLSearchParams[] = [];
  const server = createServer(async (req, res) => {
    if (req.method === "POST") {
      let body = "";
      for await (const chunk of req) body += chunk;
      posts.push(new URLSearchParams(body + "&path=" + req.url));
      res.end("Saved");
      return;
    }
    if (req.url!.startsWith("/design/")) {
      res.setHeader(
        "Content-Type",
        {
          js: "application/javascript",
          png: "image/png",
          webp: "image/webp",
        }[req.url!.split(".").at(-1)!]!,
      );
      res.end(await readFile("public" + req.url));
      return;
    }
    // Chrome asks for /favicon.ico on stub pages without an icon link, as on a real Publisher.
    if (req.url === "/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    }
    const response = screens[req.url!]?.() ?? new Response("", { status: 404 });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE_PATH,
    args: ["--no-sandbox"],
    ignoreDefaultArgs: ["--hide-scrollbars"],
  });
  try {
    const tab = await browser.newPage();
    const errors: string[] = [];
    tab.on("pageerror", (error) => errors.push(error.message));
    tab.on("console", (msg) => {
      // A deliberate 503 page is reported as a failed resource.
      if (msg.type() === "error" && !msg.text().includes("503"))
        errors.push(msg.text());
    });
    await run(tab, `http://127.0.0.1:${address.port}`, posts);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
    await once(server, "close");
  }
}

test("every page fits one desktop screen without any scrolling, and phones never scroll sideways", async () => {
  await mkdir(reviewDirectory, { recursive: true });
  await open(async (tab, origin) => {
    const problems: string[] = [];
    for (const path of Object.keys(screens)) {
      await tab.goto(origin + path);
      for (const [width, height] of [
        [1920, 950],
        [1440, 780],
        [1366, 650],
        [1280, 640],
        [390, 844],
      ]) {
        await tab.setViewportSize({ width, height });
        const seen = await tab.evaluate(() => {
          const root = document.documentElement;
          // Content cut off or pushed out of its tile counts as not fitting either.
          const cut = [...document.querySelectorAll<HTMLElement>(".tile")]
            .filter(
              (el) =>
                el.scrollHeight > el.clientHeight + 1 ||
                el.scrollWidth > el.clientWidth + 1,
            )
            .map(
              (el) =>
                el.getAttribute("aria-label") ?? el.innerText.slice(0, 20),
            );
          return {
            height: root.scrollHeight,
            width: root.scrollWidth - root.clientWidth,
            cut,
            broken: [...document.images].filter((i) => !i.naturalWidth).length,
          };
        });
        if (
          seen.width > 0 ||
          seen.broken ||
          (width > 900 && (seen.height > height || seen.cut.length))
        )
          problems.push(`${path} ${width}x${height} ${JSON.stringify(seen)}`);
        if (width === 1440 || width === 390)
          await tab.screenshot({
            path: join(
              reviewDirectory,
              `${path.slice(1) || "everyday"}-${width}.png`,
            ),
            fullPage: true,
          });
      }
    }
    assert.deepEqual(problems, []);
  });
});

test("dialogs open without a script and carry the owner's forms", async () => {
  await open(async (tab, origin, posts) => {
    await tab.setViewportSize({ width: 1280, height: 640 });
    await tab.goto(origin);
    const dialog = tab.locator("#site-project-1");
    const manage = () =>
      tab.getByRole("button", { name: /^Manage Dog tattoo/ }).click();
    await manage();
    assert.ok(await dialog.isVisible());
    await tab.keyboard.press("Escape");
    assert.ok(!(await dialog.isVisible()));
    await manage();
    assert.match(
      await dialog.innerText(),
      /Version 23 \(current\), changed from version 22\s+Edited: index\.html\. Added: photo\.png\./,
    );
    const fits = () =>
      dialog.evaluate((el) => el.scrollHeight <= el.clientHeight + 1);
    assert.ok(await fits(), "the window shows everything without scrolling");
    await tab.screenshot({ path: join(reviewDirectory, "manage.png") });
    await dialog.getByText("Earlier versions (19)").click();
    assert.match(
      await dialog.innerText(),
      /Brought back version 20\. Edited: index\.html, a\.html, <b>\.html and 2 more\./,
    );
    await tab.screenshot({ path: join(reviewDirectory, "manage-all.png") });
    await dialog.getByText("Earlier versions (19)").click();
    await dialog.getByText("Delete for good…").click();
    const word = dialog.getByLabel("Type delete to confirm");
    await word.fill("project-1");
    await dialog.getByRole("button", { name: "Delete for good" }).click();
    assert.equal(posts.length, 0, "anything but the word is stopped");
    await word.fill("Delete");
    await dialog.getByRole("button", { name: "Delete for good" }).click();
    await tab.waitForURL(origin + "/delete");
    await tab.goto(origin);
    await manage();
    await dialog.getByRole("button", { name: /^Undo the last change/ }).click();
    await tab.waitForURL(origin + "/undo");
    await tab.goto(origin);
    await tab.getByRole("button", { name: "Manage Website 3" }).click();
    await tab.getByRole("button", { name: "Put back online" }).click();
    await tab.waitForURL(origin + "/republish");
    assert.deepEqual(
      posts.map((p) => [p.get("path"), p.get("project"), p.get("base")]),
      [
        ["/delete", "project-1", "revision"],
        ["/undo", "project-1", "revision"],
        ["/republish", "project-2", "revision"],
      ],
    );
    assert.ok(posts.every((p) => p.get("csrf") === "test-csrf"));

    await tab.goto(origin + "/empty");
    assert.ok(await tab.getByText("Your first website").isVisible());
    await tab.getByRole("button", { name: "Show me how" }).click();
    assert.ok(
      await tab.getByRole("textbox", { name: "Publishing key" }).isVisible(),
    );
    const keyForm = new URL(
      (await tab
        .getByRole("link", { name: "Open the form at Cloudflare" })
        .getAttribute("href"))!,
    );
    assert.equal(keyForm.searchParams.get("accountId"), "test-account");
    assert.deepEqual(
      JSON.parse(keyForm.searchParams.get("permissionGroupKeys")!),
      [{ key: "workers_scripts", type: "edit" }],
    );

    const update = () =>
      tab.getByRole("button", { name: "Update Publisher" }).count();
    await tab.goto(origin + "/current");
    assert.equal(await update(), 0);
    const current = tab.getByRole("region", { name: "Updates" });
    assert.ok(await current.getByText("0.1.10", { exact: true }).isVisible());
    assert.match(
      await current.innerText(),
      /Up to date: this is the newest version\. Last checked /,
    );
    await tab.goto(origin + "/refused");
    assert.equal(await update(), 1, "a refused key does not block updates");
    assert.ok(
      await tab.getByText("Publishing key: refused by Cloudflare").isVisible(),
    );
    await tab.goto(origin + "/available");
    assert.equal(await update(), 1);
    await tab.getByRole("button", { name: "What’s new?" }).click();
    assert.ok(await tab.getByText("Release notes remain readable").isVisible());
  });
});

test("the owner chooses who can open a website, and sets it up once", async () => {
  await open(async (tab, origin, posts) => {
    await tab.setViewportSize({ width: 1280, height: 640 });
    await tab.goto(origin);
    const publicSite = tab.locator("#site-project-1");
    await tab.getByRole("button", { name: /^Manage Dog tattoo/ }).click();
    await publicSite.getByText("Who can open this? Everyone").click();
    assert.equal(await publicSite.getByText("Let everyone open it").count(), 0);
    await tab.screenshot({ path: join(reviewDirectory, "share-public.png") });
    await publicSite
      .getByLabel("Email addresses, one per line")
      .fill("robin@example.org\nsam@example.org");
    await publicSite.getByRole("button", { name: "Make it private" }).click();
    await tab.waitForURL(origin + "/sharing");

    await tab.goto(origin);
    assert.ok(await tab.getByText("Only 2 people can open it").isVisible());
    const site = tab.locator("#site-project-3");
    await tab.getByRole("button", { name: "Manage Website 4" }).click();
    assert.equal(await site.getByText("Hand over a website").count(), 0);
    assert.ok(
      await site.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
    );
    await site.getByText("Who can open this? Only 2 people").click();
    await tab.screenshot({ path: join(reviewDirectory, "share-private.png") });
    await site.getByText("Let everyone open it…").click();
    await site.getByRole("button", { name: "Let everyone open it" }).click();
    await tab.waitForURL(origin + "/sharing");

    await tab.goto(origin + "/sharing-setup");
    const keyForm = new URL(
      (await tab
        .getByRole("link", { name: "Open the form at Cloudflare" })
        .getAttribute("href"))!,
    );
    assert.deepEqual(
      JSON.parse(keyForm.searchParams.get("permissionGroupKeys")!).map(
        (p: { key: string }) => p.key,
      ),
      ["workers_scripts", "access", "access_acct"],
    );
    await tab.getByLabel("New publishing key").fill("new-key");
    await tab
      .getByRole("button", { name: "Save key and make it private" })
      .click();
    await tab.waitForURL(origin + "/sharing");
    const lines = (p: URLSearchParams) => p.get("readers")?.split(/\r?\n/);
    assert.deepEqual(lines(posts[0]), ["robin@example.org", "sam@example.org"]);
    assert.equal(posts[1].get("audience"), "public");
    assert.equal(posts[1].get("expected"), "robin@example.org,sam@example.org");
    assert.deepEqual(lines(posts[2]), ["robin@example.org", "sam@example.org"]);
    assert.equal(posts[2].get("token"), "new-key");
  });
});

test("copy, local times and live progress", async () => {
  await open(async (tab, origin) => {
    await tab.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    screens["/"] = () =>
      cockpit({
        ...everyday(working ? 2 : 3),
        operations: working
          ? [operation({ state: "uploading", base: null })]
          : [operation({ base: null })],
      });
    await tab.goto(origin);
    await tab
      .getByLabel("Your AI apps")
      .getByRole("button", { name: "Copy the connection address" })
      .click();
    assert.equal(
      await tab.evaluate(() => navigator.clipboard.readText()),
      "https://publisher-c047d890.example.workers.dev/mcp",
    );
    assert.match(
      await tab
        .getByLabel("Recent activity")
        .locator("time")
        .first()
        .innerText(),
      /^Today, \d\d:\d\d$/,
    );
    assert.ok(await tab.getByText("Is going online…").isVisible());
    // An open dialog is left alone; the page catches up once it is closed.
    await tab.getByRole("button", { name: "Manage Website 1" }).click();
    working = false;
    await tab.waitForTimeout(3500);
    assert.ok(await tab.locator("#site-project-0").isVisible());
    await tab.keyboard.press("Escape");
    await tab
      .getByRole("button", { name: "Manage Website 3" })
      .waitFor({ timeout: 8000 });
    assert.equal(await tab.locator("[data-busy]").count(), 0);
  });
});
