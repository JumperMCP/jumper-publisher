import { test } from "node:test";
import assert from "node:assert/strict";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { zipSync } from "fflate";
import { sha256 } from "../src/types";
const origin = "https://publisher.test";
const geminiPath = "user_bound_custom-mcp-0123456789abcdef01234567";
const geminiCallbacks = ["r", "a"].flatMap((path) =>
  ["-sandbox", "-test", ""].map(
    (suffix) =>
      `https://oauth-redirect${suffix}.googleusercontent.com/${path}/${geminiPath}`,
  ),
);

async function start(
  extra: Record<string, string> = {},
  outboundService?: (request: Request) => Promise<Response>,
) {
  return new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: "dist/worker.js",
      compatibilityDate: "2026-09-01",
      compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
      durableObjects: {
        PUBLISHER: { className: "Publisher", useSQLite: true },
      },
      kvNamespaces: ["OAUTH_KV"],
      bindings: {
        PUBLISHER_ORIGIN: origin,
        ACCOUNT_ID: "test",
        ACCOUNT_SUBDOMAIN: "test",
        INSTALLATION_ID: "test-installation",
        RELEASE_VERSION: "0.1.0",
        CHATGPT_CALLBACKS: '["https://chatgpt.example/callback"]',
        FILE_DOWNLOAD_HOSTS: "[]",
        CREDENTIAL_KEY: "11".repeat(32),
        SETUP_TOKEN_HASH: await sha256("setup-token"),
        SETUP_EXPIRES_AT: String(Date.now() + 60000),
        ...extra,
      },
      outboundService,
    }),
  );
}
async function challengeFor(verifier: string) {
  return Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  ).toString("base64url");
}
// After consent the Publisher returns a page that refreshes to the client's callback, not a 302,
// so a callback that redirects again to another origin isn't blocked by CSP form-action.
function clientReturn(r: {
  status: number;
  headers: { get(name: string): string | null };
}) {
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Location"), null);
  assert.match(
    r.headers.get("content-security-policy")!,
    /form-action 'self';/,
  );
  const refresh = r.headers.get("Refresh")!.match(/^0; url=(.+)$/)!;
  return new URL(refresh[1]);
}
test("real Worker + SQLite DO: setup, owner UI, sibling isolation, protected MCP and OAuth registration", async () => {
  const mf = await start();
  try {
    const call = (
      path: string,
      init: NonNullable<Parameters<Miniflare["dispatchFetch"]>[1]> = {},
    ) => mf.dispatchFetch(origin + path, { ...init, redirect: "manual" });
    let r = await call("/");
    assert.equal(r.status, 303);
    r = await call("/favicon.ico");
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "image/x-icon");
    assert.deepEqual(
      [...new Uint8Array(await r.arrayBuffer()).slice(0, 4)],
      [0, 0, 1, 0],
    );
    r = await call("/icon.png", { method: "HEAD" });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "image/png");
    for (const token of [
      "c50b5b01c2f26cfbe18e998276c771ebdd4c967089f06cf06a54c7de4e5a79ec",
      "d75c7dd2a3a91d26ee565ae614888f29f93f79b1360a07175816e56a9066270f",
    ]) {
      r = await call("/.well-known/muse-challenge/" + token);
      assert.equal(r.status, 200);
      assert.equal(r.headers.get("content-type"), "text/plain; charset=utf-8");
      assert.equal(await r.text(), "muse-challenge=" + token);
    }
    // Tokens Muse did not issue to us must not verify.
    for (const path of ["0".repeat(64), "abc_123-XYZ", "a/b"]) {
      r = await call("/.well-known/muse-challenge/" + path);
      assert.notEqual(r.status, 200, path);
      await r.arrayBuffer();
    }
    r = await call("/favicon.ico", { method: "POST" });
    assert.notEqual(r.status, 200);
    await r.arrayBuffer();
    r = await call("/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Publisher-Owner-Epoch": "forged",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert.equal(r.status, 401);
    assert.match(r.headers.get("www-authenticate")!, /resource_metadata/);
    r = await call("/download/invalid");
    assert.equal(r.status, 401);
    r = await call("/setup", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        token: "setup-token",
        password: "a secure owner password",
      }),
    });
    assert.equal(r.status, 303);
    const cookie = r.headers.get("set-cookie")!.split(";")[0];
    assert.match(cookie, /^__Host-publisher=/);
    r = await call("/", { headers: { Cookie: cookie } });
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.match(html, /Your websites/);
    assert.doesNotMatch(html, /a secure owner password/);
    const csrf = html.match(/name="csrf" value="([^"]+)"/)![1];
    r = await call("/logout", {
      method: "POST",
      headers: {
        Origin: "https://site.test",
        Cookie: cookie,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ csrf }),
    });
    assert.equal(r.status, 403);
    r = await call("/logout", {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ csrf: "forged" }),
    });
    assert.equal(r.status, 403);
    r = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "attacker",
        redirect_uris: ["https://attacker.example/callback"],
        token_endpoint_auth_method: "none",
      }),
    });
    assert.equal(r.status, 400);
    r = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "local client",
        redirect_uris: ["http://localhost:53682/callback"],
        token_endpoint_auth_method: "none",
      }),
    });
    assert.equal(r.status, 400);
    assert.match(await r.text(), /AI apps on this computer/);
    // Keep the last callback visible when a six-URI registration fails.
    const refused = [
      ...geminiCallbacks.slice(0, 5),
      "https://other.example/sixth",
    ];
    r = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Google",
        redirect_uris: refused,
        token_endpoint_auth_method: "client_secret_post",
      }),
    });
    assert.equal(r.status, 400);
    assert.match(await r.text(), /Gemini callbacks/);
    const refusal = await (
      await call("/", { headers: { Cookie: cookie } })
    ).text();
    for (const uri of refused) assert.ok(refusal.includes(uri), uri);
    r = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Claude",
        redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
    });
    assert.equal(r.status, 201);
    r = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Test ChatGPT",
        redirect_uris: ["https://chatgpt.example/callback"],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
    });
    assert.equal(r.status, 201);
    const client = (await r.json()) as { client_id: string };
    const verifier = "a".repeat(43),
      challenge = await challengeFor(verifier);
    const authQuery = new URLSearchParams({
      client_id: client.client_id,
      redirect_uri: "https://chatgpt.example/callback",
      response_type: "code",
      resource: origin + "/mcp",
      scope: "projects:read projects:write",
      state: "some-state",
      code_challenge: challenge,
      code_challenge_method: "S256",
    });
    // Exercise the real sign-in handoff, not only a preauthenticated consent page.
    r = await call("/authorize?" + authQuery);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /name="return_to"/);
    r = await call("/login", {
      method: "POST",
      headers: {
        Origin: origin,
        Accept: "text/html",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        password: "a secure owner password",
        return_to: "/authorize?" + authQuery,
      }),
    });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/authorize?" + authQuery);
    const loginCookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await call("/authorize?" + authQuery, {
      headers: { Cookie: loginCookie },
    });
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Do not allow/);
    r = await call("/login", {
      method: "POST",
      headers: {
        Origin: origin,
        Accept: "text/html",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        password: "wrong password",
        return_to: "/authorize?" + authQuery,
      }),
    });
    assert.equal(r.status, 401);
    const retryHtml = await r.text();
    assert.match(retryHtml, /Incorrect password/);
    assert.match(retryHtml, /name="return_to"/);
    assert.match(retryHtml, /type="password"/);
    assert.doesNotMatch(retryHtml, /wrong password/);
    for (const resources of [
      [origin],
      [origin + "/mcp/"],
      [origin + "/mcp", origin],
    ]) {
      const wrongTarget = new URLSearchParams(authQuery);
      wrongTarget.delete("resource");
      for (const resource of resources)
        wrongTarget.append("resource", resource);
      r = await call("/authorize?" + wrongTarget, {
        headers: { Cookie: cookie, Accept: "text/html" },
      });
      assert.equal(r.status, 400);
      const targetError = await r.text();
      assert.match(targetError, /invalid_target/);
      assert.match(
        targetError,
        /The resource parameter must name exactly one configured protected resource/,
      );
    }
    const invalidAuth = new URLSearchParams(authQuery);
    invalidAuth.set("client_id", "not-yet-visible");
    r = await call("/authorize?" + invalidAuth, {
      headers: { Cookie: cookie, Accept: "text/html" },
    });
    assert.equal(r.status, 400);
    const connectionError = await r.text();
    assert.match(connectionError, /Invalid client_id/);
    assert.match(connectionError, /Retry connecting your AI app/);
    assert.doesNotMatch(connectionError, /The operation could not complete/);
    r = await call("/authorize?" + authQuery, { headers: { Cookie: cookie } });
    assert.equal(r.status, 200);
    const consentHtml = await r.text();
    assert.match(consentHtml, /Let .+ in\?/);
    assert.doesNotMatch(consentHtml, /class="warning"/);
    const handle = consentHtml.match(/name="handle" value="([^"]+)"/)![1],
      consentCookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await call("/authorize", {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie + "; " + consentCookie,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ csrf, handle, decision: "approve" }),
    });
    const code = clientReturn(r).searchParams.get("code")!;
    r = await call("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code,
        code_verifier: verifier,
        redirect_uri: "https://chatgpt.example/callback",
        resource: origin + "/mcp",
      }),
    });
    assert.equal(r.status, 200);
    const token = (await r.json()) as { access_token: string };
    async function mcp(method: string, params?: unknown) {
      const response = await call("/mcp", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token.access_token,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      assert.equal(response.status, 200);
      return response.json() as Promise<any>;
    }
    const init = await mcp("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    assert.equal(init.result.serverInfo.name, "jumper-publisher");
    assert.equal(init.result.serverInfo.title, "Jumper Publisher");
    assert.equal(init.result.serverInfo.icons[0].src, origin + "/icon.png");
    const tools = await mcp("tools/list");
    assert.equal(tools.result.tools.length, 15);
    assert.ok(tools.result.tools.some((t: any) => t.name === "set_expiration"));
    assert.equal(
      tools.result.tools.find((t: any) => t.name === "read_feedback")
        .annotations.readOnlyHint,
      true,
    );
    r = await call("/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token.access_token,
        Origin: "https://muse.ai",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert.equal(r.status, 200, "a foreign Origin is fine with a bearer token");
    r = await call("/mcp", {
      headers: {
        Authorization: "Bearer " + token.access_token,
        Accept: "text/event-stream",
      },
    });
    assert.equal(r.status, 405, "no standalone SSE stream to retry");
    assert.equal(r.headers.get("Allow"), "POST");
    r = await call("/", { headers: { Origin: "https://muse.ai" } });
    assert.equal(
      r.status,
      403,
      "cookie-based pages still refuse a foreign Origin",
    );
    for (const t of tools.result.tools) {
      assert.ok(t.title, t.name + " needs a title");
      assert.equal(typeof t.annotations.readOnlyHint, "boolean");
      if (!t.annotations.readOnlyHint)
        assert.equal(typeof t.annotations.destructiveHint, "boolean");
    }
    // Only tools that change what is public are destructive; drafts and uploads stay private.
    assert.deepEqual(
      tools.result.tools
        .filter((t: any) => t.annotations.destructiveHint)
        .map((t: any) => t.name)
        .sort(),
      [
        "publish_project",
        "restore_revision",
        "set_expiration",
        "set_readers",
        "unpublish_project",
      ],
    );
    const staged = await mcp("tools/call", {
      name: "stage_project",
      arguments: {
        name: "runtime-test",
        base_revision: null,
        files: { "index.html": "<h1>hello</h1>" },
      },
    });
    assert.equal(staged.result.isError, undefined);
    const candidate = JSON.parse(staged.result.content[0].text);
    assert.ok(candidate.id);
    const read = await mcp("tools/call", {
      name: "read_files",
      arguments: {
        project: candidate.project,
        revision: candidate.id,
        path: "index.html",
      },
    });
    const file = JSON.parse(read.result.content[0].text);
    assert.equal(file.text, "<h1>hello</h1>");
    assert.match(file.read_receipt, /^[0-9a-f]{16}$/);
    const restaged = await mcp("tools/call", {
      name: "stage_project",
      arguments: {
        project: candidate.project,
        candidate: candidate.id,
        base_revision: null,
        read_receipts: [file.read_receipt],
      },
    });
    assert.equal(restaged.result.isError, undefined);
    const exported = await mcp("tools/call", {
      name: "export_project",
      arguments: { project: candidate.project, revision: candidate.id },
    });
    const link = JSON.parse(exported.result.content[0].text).download_url;
    r = await mf.dispatchFetch(link);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "application/zip");
    assert.ok((await r.arrayBuffer()).byteLength > 20);
    r = await call("/setup", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        token: "setup-token",
        password: "a secure owner password",
      }),
    });
    assert.equal(r.status, 403);
  } finally {
    await mf.dispose();
  }
});
test("loopback callbacks: opt-in registration, consent warning and code exchange", async () => {
  const mf = await start({ ALLOW_LOOPBACK_CALLBACKS: "true" }),
    callback = "http://127.0.0.1:53682/callback";
  try {
    const call = (
      path: string,
      init: NonNullable<Parameters<Miniflare["dispatchFetch"]>[1]> = {},
    ) => mf.dispatchFetch(origin + path, { ...init, redirect: "manual" });
    let r = await call("/setup", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        token: "setup-token",
        password: "a secure owner password",
      }),
    });
    assert.equal(r.status, 303);
    const cookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await call("/", { headers: { Cookie: cookie } });
    const csrf = (await r.text()).match(/name="csrf" value="([^"]+)"/)![1];
    r = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Local client",
        redirect_uris: [callback],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
    });
    assert.equal(r.status, 201);
    const client = (await r.json()) as { client_id: string },
      verifier = "b".repeat(43);
    const authQuery = new URLSearchParams({
      client_id: client.client_id,
      redirect_uri: callback,
      response_type: "code",
      resource: origin + "/mcp",
      scope: "projects:read projects:write",
      state: "some-state",
      code_challenge: await challengeFor(verifier),
      code_challenge_method: "S256",
    });
    r = await call("/authorize?" + authQuery, { headers: { Cookie: cookie } });
    assert.equal(r.status, 200);
    assert.match(
      r.headers.get("content-security-policy")!,
      /form-action 'self';/,
    );
    const consentHtml = await r.text();
    assert.match(consentHtml, /class="warning"/);
    assert.match(consentHtml, /a program on the computer you are using now/);
    const handle = consentHtml.match(/name="handle" value="([^"]+)"/)![1],
      consentCookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await call("/authorize", {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie + "; " + consentCookie,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ csrf, handle, decision: "approve" }),
    });
    const location = clientReturn(r);
    assert.equal(location.origin + location.pathname, callback);
    r = await call("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code: location.searchParams.get("code")!,
        code_verifier: verifier,
        redirect_uri: callback,
        resource: origin + "/mcp",
      }),
    });
    assert.equal(r.status, 200);
  } finally {
    await mf.dispose();
  }
});
test("AI connections: owner turns on local sign-in, sees the client, and revokes it", async () => {
  const mf = await start(),
    callback = "http://localhost:53682/callback";
  try {
    const call = (
      path: string,
      init: NonNullable<Parameters<Miniflare["dispatchFetch"]>[1]> = {},
    ) => mf.dispatchFetch(origin + path, { ...init, redirect: "manual" });
    const post = (
      path: string,
      cookie: string,
      fields: Record<string, string>,
    ) =>
      call(path, {
        method: "POST",
        headers: {
          Origin: origin,
          Cookie: cookie,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(fields),
      });
    let r = await post("/setup", "", {
      token: "setup-token",
      password: "a secure owner password",
    });
    const cookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await call("/", { headers: { Cookie: cookie } });
    let html = await r.text();
    const csrf = html.match(/name="csrf" value="([^"]+)"/)![1];
    assert.match(html, /Your AI apps/);
    assert.match(html, /No AI app is connected yet/);
    const register = () =>
      call("/oauth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "Claude Code",
          redirect_uris: [callback],
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
        }),
      });
    assert.equal((await register()).status, 400);
    r = await call("/", { headers: { Cookie: cookie } });
    html = await r.text();
    assert.match(html, /Last refused sign-in/);
    assert.match(html, /http:\/\/localhost:53682\/callback/);
    r = await post("/connections/local", cookie, { csrf, enabled: "true" });
    assert.equal(r.status, 303);
    r = await register();
    assert.equal(r.status, 201);
    const client = (await r.json()) as { client_id: string },
      verifier = "c".repeat(43);
    r = await call(
      "/authorize?" +
        new URLSearchParams({
          client_id: client.client_id,
          redirect_uri: callback,
          response_type: "code",
          resource: origin + "/mcp",
          scope: "projects:read projects:write",
          state: "s",
          code_challenge: await challengeFor(verifier),
          code_challenge_method: "S256",
        }),
      { headers: { Cookie: cookie } },
    );
    const handle = (await r.text()).match(/name="handle" value="([^"]+)"/)![1],
      consentCookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await post("/authorize", cookie + "; " + consentCookie, {
      csrf,
      handle,
      decision: "approve",
    });
    const code = clientReturn(r).searchParams.get("code")!;
    r = await call("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code,
        code_verifier: verifier,
        redirect_uri: callback,
        resource: origin + "/mcp",
      }),
    });
    const { access_token } = (await r.json()) as { access_token: string };
    const tools = () =>
      call("/mcp", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + access_token,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
    assert.equal((await tools()).status, 200);
    r = await call("/", { headers: { Cookie: cookie } });
    html = await r.text();
    assert.match(html, /Claude Code/);
    assert.match(html, /an app on your computer \(localhost\)/);
    assert.match(html, /Last used/);
    const grant = html.match(
      /action="\/connections\/revoke"><input type="hidden" name="csrf" value="[^"]+"><input type="hidden" name="grant" value="([^"]+)"/,
    )![1];
    r = await post("/connections/revoke", cookie, { csrf, grant });
    assert.equal(r.status, 303);
    assert.equal((await tools()).status, 401);
    r = await call("/", { headers: { Cookie: cookie } });
    assert.match(await r.text(), /No AI app is connected yet/);
    r = await post("/connections/local", cookie, { csrf, enabled: "false" });
    assert.equal((await register()).status, 400);
  } finally {
    await mf.dispose();
  }
});
test("owner changes the password: other browsers and AI apps are signed out", async () => {
  const mf = await start(),
    callback = "https://chatgpt.example/callback";
  try {
    const call = (
      path: string,
      init: NonNullable<Parameters<Miniflare["dispatchFetch"]>[1]> = {},
    ) => mf.dispatchFetch(origin + path, { ...init, redirect: "manual" });
    const post = (
      path: string,
      cookie: string,
      fields: Record<string, string>,
    ) =>
      call(path, {
        method: "POST",
        headers: {
          Origin: origin,
          Cookie: cookie,
          Accept: "text/html",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(fields),
      });
    let r = await post("/setup", "", {
      token: "setup-token",
      password: "a secure owner password",
    });
    const cookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await post("/login", "", { password: "a secure owner password" });
    const otherBrowser = r.headers.get("set-cookie")!.split(";")[0];
    r = await call("/", { headers: { Cookie: cookie } });
    let html = await r.text();
    const csrf = html.match(/name="csrf" value="([^"]+)"/)![1];
    assert.match(html, /Change your password/);
    r = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Test ChatGPT",
        redirect_uris: [callback],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
    });
    const client = (await r.json()) as { client_id: string },
      verifier = "d".repeat(43);
    r = await call(
      "/authorize?" +
        new URLSearchParams({
          client_id: client.client_id,
          redirect_uri: callback,
          response_type: "code",
          resource: origin + "/mcp",
          scope: "projects:read projects:write",
          state: "s",
          code_challenge: await challengeFor(verifier),
          code_challenge_method: "S256",
        }),
      { headers: { Cookie: cookie } },
    );
    const handle = (await r.text()).match(/name="handle" value="([^"]+)"/)![1],
      consentCookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await post("/authorize", cookie + "; " + consentCookie, {
      csrf,
      handle,
      decision: "approve",
    });
    const code = clientReturn(r).searchParams.get("code")!;
    r = await call("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code,
        code_verifier: verifier,
        redirect_uri: callback,
        resource: origin + "/mcp",
      }),
    });
    const { access_token } = (await r.json()) as { access_token: string };
    const tools = () =>
      call("/mcp", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + access_token,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
    assert.equal((await tools()).status, 200);

    r = await post("/password", cookie, {
      csrf,
      current: "wrong password",
      password: "a fresh owner password",
    });
    assert.equal(r.status, 401);
    assert.match(await r.text(), /Incorrect password/);
    assert.equal((await tools()).status, 200, "a failed change keeps access");
    r = await post("/password", cookie, {
      current: "a secure owner password",
      password: "a fresh owner password",
    });
    assert.equal(r.status, 403, "CSRF token required");

    r = await post("/password", cookie, {
      csrf,
      current: "a secure owner password",
      password: "a fresh owner password",
    });
    assert.equal(r.status, 303);
    const newCookie = r.headers.get("set-cookie")!.split(";")[0];
    assert.equal((await tools()).status, 401);
    for (const stale of [cookie, otherBrowser]) {
      r = await call("/", { headers: { Cookie: stale } });
      assert.equal(r.status, 303);
      assert.equal(r.headers.get("location"), "/login");
    }
    r = await call("/", { headers: { Cookie: newCookie } });
    html = await r.text();
    assert.match(html, /Change your password/);
    assert.match(html, /No AI app is connected yet/);
    r = await post("/login", "", { password: "a secure owner password" });
    assert.equal(r.status, 401);
    r = await post("/login", "", { password: "a fresh owner password" });
    assert.equal(r.status, 303);
  } finally {
    await mf.dispose();
  }
});
test("Claude registers as a confidential client and completes sign-in with its secret", async () => {
  await confidentialSignIn("Claude", "https://claude.ai/api/mcp/auth_callback");
});

test("Gemini web registers six callbacks, approves one and calls list_projects", async () => {
  await confidentialSignIn(
    "Google",
    `https://oauth-redirect.googleusercontent.com/r/${geminiPath}`,
    geminiCallbacks,
  );
});

async function confidentialSignIn(
  name: string,
  callback: string,
  redirectUris = [callback],
) {
  const mf = await start();
  try {
    const call = (
      path: string,
      init: NonNullable<Parameters<Miniflare["dispatchFetch"]>[1]> = {},
    ) => mf.dispatchFetch(origin + path, { ...init, redirect: "manual" });
    const form = (cookie: string, fields: Record<string, string>) => ({
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(fields),
    });
    let r = await call(
      "/setup",
      form("", { token: "setup-token", password: "a secure owner password" }),
    );
    const cookie = r.headers.get("set-cookie")!.split(";")[0];
    const csrf = (
      await (await call("/", { headers: { Cookie: cookie } })).text()
    ).match(/name="csrf" value="([^"]+)"/)![1];
    r = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: name,
        redirect_uris: redirectUris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "client_secret_post",
      }),
    });
    assert.equal(r.status, 201);
    const client = (await r.json()) as {
      client_id: string;
      client_secret: string;
    };
    assert.ok(client.client_secret);
    const verifier = "d".repeat(43);
    const query = new URLSearchParams({
      client_id: client.client_id,
      redirect_uri: callback,
      response_type: "code",
      resource: origin + "/mcp",
      scope: "projects:read projects:write",
      state: "s",
      code_challenge: await challengeFor(verifier),
      code_challenge_method: "S256",
    });
    const authorize = (params: URLSearchParams) =>
      call("/authorize?" + params, { headers: { Cookie: cookie } });
    // A valid callback for a different connector was never registered by this client.
    const wrong = new URLSearchParams(query);
    wrong.set(
      "redirect_uri",
      "https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-abcdef0123456789abcdef01",
    );
    assert.equal((await authorize(wrong)).status, 400);
    const withoutPkce = new URLSearchParams(query);
    withoutPkce.delete("code_challenge");
    withoutPkce.delete("code_challenge_method");
    assert.equal((await authorize(withoutPkce)).status, 403);
    r = await authorize(query);
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.ok(html.includes(callback));
    const handle = html.match(/name="handle" value="([^"]+)"/)![1],
      consentCookie = r.headers.get("set-cookie")!.split(";")[0];
    r = await call(
      "/authorize",
      form(cookie + "; " + consentCookie, {
        csrf,
        handle,
        decision: "approve",
      }),
    );
    const location = clientReturn(r);
    assert.equal(location.origin + location.pathname, callback);
    assert.equal(location.searchParams.get("state"), "s");
    const exchange = (secret: string, redirect = callback) =>
      call("/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: client.client_id,
          client_secret: secret,
          code: location.searchParams.get("code")!,
          code_verifier: verifier,
          redirect_uri: redirect,
          resource: origin + "/mcp",
        }),
      });
    assert.equal((await exchange("wrong-secret")).status, 401);
    // A second registered URI cannot redeem a code issued for the first.
    const alternate = redirectUris.find((uri) => uri !== callback);
    if (alternate)
      assert.equal(
        (await exchange(client.client_secret, alternate)).status,
        400,
      );
    r = await exchange(client.client_secret);
    assert.equal(r.status, 200);
    const { access_token } = (await r.json()) as { access_token: string };
    r = await call("/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + access_token,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "list_projects", arguments: {} },
      }),
    });
    assert.equal(r.status, 200);
    const { result } = (await r.json()) as {
      result: { content: { text: string }[] };
    };
    assert.deepEqual(JSON.parse(result.content[0].text).projects, []);
  } finally {
    await mf.dispose();
  }
}
async function signedInTools(mf: Miniflare) {
  const callback = "https://chatgpt.example/callback";
  const call = (
    path: string,
    init: NonNullable<Parameters<Miniflare["dispatchFetch"]>[1]> = {},
  ) => mf.dispatchFetch(origin + path, { ...init, redirect: "manual" });
  const form = (cookie: string, fields: Record<string, string>) => ({
    method: "POST",
    headers: {
      Origin: origin,
      Cookie: cookie,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
  });
  let r = await call(
    "/setup",
    form("", { token: "setup-token", password: "a secure owner password" }),
  );
  const cookie = r.headers.get("set-cookie")!.split(";")[0];
  const csrf = (
    await (await call("/", { headers: { Cookie: cookie } })).text()
  ).match(/name="csrf" value="([^"]+)"/)![1];
  r = await call("/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      redirect_uris: [callback],
      token_endpoint_auth_method: "none",
    }),
  });
  const client = (await r.json()) as { client_id: string },
    verifier = "e".repeat(43);
  r = await call(
    "/authorize?" +
      new URLSearchParams({
        client_id: client.client_id,
        redirect_uri: callback,
        response_type: "code",
        resource: origin + "/mcp",
        scope: "projects:read projects:write",
        state: "s",
        code_challenge: await challengeFor(verifier),
        code_challenge_method: "S256",
      }),
    { headers: { Cookie: cookie } },
  );
  const handle = (await r.text()).match(/name="handle" value="([^"]+)"/)![1];
  r = await call(
    "/authorize",
    form(cookie + "; " + r.headers.get("set-cookie")!.split(";")[0], {
      csrf,
      handle,
      decision: "approve",
    }),
  );
  r = await call("/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.client_id,
      code: clientReturn(r).searchParams.get("code")!,
      code_verifier: verifier,
      redirect_uri: callback,
      resource: origin + "/mcp",
    }),
  });
  const { access_token } = (await r.json()) as { access_token: string };
  const tool = async (name: string, args: unknown) => {
    const response = await call("/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + access_token,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });
    const result = ((await response.json()) as any).result;
    return {
      error: result.isError === true,
      body: JSON.parse(result.content[0].text),
    };
  };
  return { call, form, cookie, csrf, tool };
}
test("OAuth MCP deadline takes the site offline via the alarm without further calls", async () => {
  let versionTag = "",
    enabled = false,
    remote: any,
    deployed = false,
    calls: number[] = [];
  const mf = await start({}, async (req) => {
    const u = new URL(req.url),
      path = u.pathname;
    const ok = (result: any) => Response.json({ success: true, result });
    if (u.hostname !== "api.cloudflare.com") return new Response("hello");
    if (path.endsWith("/workers/subdomain")) return ok({ subdomain: "test" });
    if (path.endsWith("/workers/workers")) {
      if (req.method === "GET") return ok([]);
      remote = { id: "demo", ...((await req.json()) as object) };
      return ok(remote);
    }
    if (path.endsWith("/workers/workers/demo")) return ok(remote);
    if (path.endsWith("/assets-upload-session"))
      return ok({ jwt: "completion", buckets: [] });
    if (path.endsWith("/deployments"))
      return ok({
        deployments: deployed
          ? [{ id: "depl", versions: [{ version_id: "ver", percentage: 100 }] }]
          : [],
      });
    if (path.endsWith("/versions/ver"))
      return ok({ annotations: { "workers/message": versionTag } });
    if (path.endsWith("/subdomain")) {
      enabled = ((await req.json()) as { enabled: boolean }).enabled;
      calls.push(Date.now());
      return ok({ enabled });
    }
    if (req.method === "PUT") {
      deployed = true;
      return ok({});
    }
    throw Error(path);
  });
  try {
    const { call, form, cookie, csrf, tool } = await signedInTools(mf);
    const key = await call(
      "/credentials",
      form(cookie, { csrf, token: "fixture-for-the-local-test" }),
    );
    assert.equal(key.status, 303);
    const { body: pub } = await tool("publish_project", {
      changes: {
        name: "party",
        base_revision: null,
        files: { "index.html": "hello" },
      },
      request_key: "smoke-test",
      base_revision: null,
    });
    versionTag = pub.id;
    const project = pub.project,
      base_revision = pub.revision;
    for (let i = 0; i < 40 && !enabled; i++)
      await new Promise((r) => setTimeout(r, 500));
    assert.equal(
      enabled,
      true,
      JSON.stringify(await tool("get_operation", { operation: pub.id })),
    );
    const at = new Date(Date.now() + 3500).toISOString();
    const deadline = await tool("set_expiration", {
      project,
      base_revision,
      expected: null,
      at,
    });
    assert.equal(deadline.body.expires_at, at, JSON.stringify(deadline));
    const stale = await tool("set_expiration", {
      project,
      base_revision,
      expected: null,
      at: null,
    });
    assert.equal(stale.body.code, "conflict");
    for (let i = 0; i < 60 && enabled; i++)
      await new Promise((r) => setTimeout(r, 250));
    assert.equal(enabled, false);
    assert.equal(calls.length, 2);
    assert.ok(calls[1] >= Date.parse(at) - 10);
    const after = (await tool("get_project", { project })).body;
    assert.equal(after.live, null);
    assert.equal(after.head, base_revision);
    assert.equal(after.expires_at, undefined);
  } finally {
    await mf.dispose();
  }
});

test("private sharing: setup page, saved list, AI limits and a stranger's view", async () => {
  let permitted = false,
    zeroTrust = false,
    versionTag = "",
    remote: any,
    deployed = false,
    app: any;
  const mf = await start({}, async (req) => {
    const u = new URL(req.url),
      path = u.pathname;
    const ok = (result: any) => Response.json({ success: true, result });
    const refuse = (code: number) =>
      Response.json({ success: false, errors: [{ code }] }, { status: 403 });
    if (u.hostname !== "api.cloudflare.com")
      return app
        ? new Response(null, {
            status: 302,
            headers: { Location: "https://team.cloudflareaccess.com/login" },
          })
        : new Response("hello");
    if (path.includes("/access/")) {
      if (!permitted) return refuse(10000);
      if (!zeroTrust) return refuse(9999);
      if (path.endsWith("/organizations"))
        return ok({ auth_domain: "team.cloudflareaccess.com" });
      if (path.endsWith("/identity_providers"))
        return ok([{ id: "code", type: "onetimepin" }]);
      if (path.endsWith("/revoke_tokens")) return ok({});
      if (req.method === "POST" || req.method === "PUT")
        app = { id: "app", ...((await req.json()) as object) };
      if (req.method === "DELETE") app = undefined;
      return ok(path.endsWith("/apps") && req.method === "GET" ? [] : app);
    }
    if (path.endsWith("/workers/subdomain")) return ok({ subdomain: "test" });
    if (path.endsWith("/workers/workers")) {
      if (req.method === "GET") return ok([]);
      remote = { id: "demo", ...((await req.json()) as object) };
      return ok(remote);
    }
    if (path.endsWith("/workers/workers/demo")) return ok(remote);
    if (path.endsWith("/assets-upload-session"))
      return ok({ jwt: "completion", buckets: [] });
    if (path.endsWith("/deployments"))
      return ok({
        deployments: deployed
          ? [{ id: "depl", versions: [{ version_id: "ver", percentage: 100 }] }]
          : [],
      });
    if (path.endsWith("/versions/ver"))
      return ok({ annotations: { "workers/message": versionTag } });
    if (path.endsWith("/subdomain")) return ok({});
    if (req.method === "PUT") {
      deployed = true;
      return ok({});
    }
    throw Error(path);
  });
  try {
    const { call, form, cookie, csrf, tool } = await signedInTools(mf);
    const token = "fixture-for-the-local-test";
    await call("/credentials", form(cookie, { csrf, token }));
    const { body: pub } = await tool("publish_project", {
      changes: {
        name: "family",
        base_revision: null,
        files: { "index.html": "hello" },
      },
      request_key: "private-test",
      base_revision: null,
    });
    versionTag = pub.id;
    const until = async (id: string) => {
      for (let i = 0; i < 60; i++) {
        const { body } = await tool("get_operation", { operation: id });
        if (body.state === "failed" || body.reachable) return body;
        await new Promise((r) => setTimeout(r, 250));
      }
      throw Error("Operation did not finish");
    };
    assert.equal((await until(pub.id)).who_can_open, "everyone");

    const fields = {
      csrf,
      project: pub.project,
      base: pub.revision,
      expected: "",
      readers: "Robin@example.org\nsam@example.org",
    };
    const post = (extra: Record<string, string> = {}) =>
      call("/sharing", form(cookie, { ...fields, ...extra }));
    let r = await post();
    assert.equal(r.status, 409);
    let html = await r.text();
    assert.match(html, /name="token"/);
    assert.match(html, /robin@example\.org\nsam@example\.org/);
    assert.match(html, /access_acct/);
    const refused = await tool("set_readers", {
      project: pub.project,
      base_revision: pub.revision,
      expected: null,
      readers: ["robin@example.org"],
    });
    assert.equal(refused.body.code, "access_permission");

    permitted = true;
    r = await post({ token, again: "1" });
    assert.equal(r.status, 409);
    html = await r.text();
    assert.doesNotMatch(html, /name="token"/);
    assert.match(html, /not turned on yet/);

    zeroTrust = true;
    r = await post({ again: "1" });
    assert.equal(r.status, 303);
    for (let i = 0; i < 40 && !app; i++)
      await new Promise((r) => setTimeout(r, 250));
    const home = async () =>
      (await call("/", { headers: { Cookie: cookie } })).text();
    for (let i = 0; i < 40 && !/is private now/.test(await home()); i++)
      await new Promise((r) => setTimeout(r, 250));
    assert.match(await home(), /Only 2 people can open it/);

    const listed = (await tool("list_projects", {})).body;
    assert.doesNotMatch(JSON.stringify(listed), /example\.org/);
    assert.equal(listed.projects[0].who_can_open, "only the 2 on its list");
    const project = (await tool("get_project", { project: pub.project })).body;
    assert.deepEqual(project.readers, ["robin@example.org", "sam@example.org"]);
    assert.equal(project.handover_url, undefined);

    await assert.rejects(
      tool("set_readers", {
        project: pub.project,
        base_revision: pub.revision,
        expected: project.readers,
        readers: [],
      }),
    );
    const fewer = await tool("set_readers", {
      project: pub.project,
      base_revision: pub.revision,
      expected: project.readers,
      readers: ["sam@example.org"],
    });
    await until(fewer.body.operation);
    assert.equal(app.policies[0].include.length, 1);

    r = await post({ expected: "sam@example.org", audience: "public" });
    assert.equal(r.status, 303);
    for (let i = 0; i < 40 && app; i++)
      await new Promise((r) => setTimeout(r, 250));
    assert.equal(app, undefined);
  } finally {
    await mf.dispose();
  }
});

test("upload links: binary file and ZIP reach a draft without passing through MCP", async () => {
  const mf = await start();
  try {
    const { tool } = await signedInTools(mf);
    const put = (url: string, bytes: Uint8Array) =>
      mf.dispatchFetch(url, { method: "PUT", body: bytes });

    const png = new Uint8Array(700 * 1024).map((_, i) => (i * 7 + 0x89) % 256);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    let link = await tool("create_upload", {
      path: "images/cake.png",
      size: png.length,
    });
    assert.equal(link.error, false);
    assert.match(link.body.upload_url, /^https:\/\/publisher\.test\/upload\//);
    let r = await put(link.body.upload_url, png);
    assert.equal(r.status, 200);
    assert.equal(((await r.json()) as { size: number }).size, png.length);
    r = await put(link.body.upload_url, png);
    assert.equal(r.status, 401, "links are single-use");
    const staged = await tool("stage_project", {
      name: "upload-test",
      base_revision: null,
      files: { "index.html": '<img src="images/cake.png">' },
      uploads: [link.body.upload_id],
    });
    assert.equal(staged.error, false);
    assert.equal(staged.body.files["images/cake.png"].size, png.length);
    const again = await tool("stage_project", {
      project: staged.body.project,
      candidate: staged.body.id,
      base_revision: null,
      uploads: [link.body.upload_id],
    });
    assert.equal(again.error, true, "a staged upload is consumed");

    const zip = zipSync({
      "index.html": new TextEncoder().encode("<h1>from zip</h1>"),
      "logo.svg": new TextEncoder().encode("<svg/>"),
    });
    link = await tool("create_upload", { archive: true, size: zip.length });
    r = await put(link.body.upload_url, zip);
    assert.equal(r.status, 200);
    const fromZip = await tool("stage_project", {
      name: "zip-test",
      base_revision: null,
      uploads: [link.body.upload_id],
    });
    assert.equal(fromZip.error, false);
    assert.deepEqual(Object.keys(fromZip.body.files).sort(), [
      "index.html",
      "logo.svg",
    ]);

    link = await tool("create_upload", { path: "big.bin", size: 4 });
    r = await put(link.body.upload_url, new Uint8Array(5));
    assert.equal(r.status, 413, "bytes beyond the declared size are refused");
    assert.equal(
      (await tool("create_upload", { path: "x.bin", size: 11 * 1024 * 1024 }))
        .error,
      true,
    );
    assert.equal(
      (
        await tool("stage_project", {
          name: "no-file",
          base_revision: null,
          file_path: "zwetschenkuchen.svg",
        })
      ).error,
      true,
      "file_path without an attached file is refused",
    );
    r = await mf.dispatchFetch(origin + "/upload/not-a-token", {
      method: "PUT",
      body: "x",
    });
    assert.equal(r.status, 401);
    // Run the native Workers HTML parser through the authenticated MCP path.
    const stagePage = async (
      html: string,
      extra: Record<string, string> = {},
      spa = false,
    ) => {
      const result = await tool("stage_project", {
        name: "party-" + seq++,
        base_revision: null,
        files: { "index.html": html, ...extra },
        spa,
      });
      assert.equal(result.error, false, JSON.stringify(result.body));
      return result.body.warnings as string[];
    };
    let seq = 0;
    const synthetic = "gh" + "p_" + "A1b203".repeat(6);
    const config = await tool("stage_project", {
      name: "configuration",
      base_revision: null,
      files: { "index.html": "Hello", _headers: "/*\n  X-Test: " + synthetic },
    });
    assert.equal(config.error, false);
    assert.match(config.body.warnings[0], /_headers/);
    assert.equal(JSON.stringify(config).includes(synthetic), false);
    const invitation = `<!doctype html><h1>Sam’s 8th birthday</h1>
      <p>10:30 am, 12 Main Street. Door code 1234. RSVP by May 8.</p>
      <a href="mailto:mum@example.org">mum@example.org</a>
      <a href="tel:+12125550100">212-555-0100</a>
      <a href="https://maps.example.org/venue.pdf">Directions</a>
      <img src="./party%20cake.svg?v=3#slice"><a href="#rsvp">RSVP</a>
      <form id="rsvp" action="https://example.org/signup" method="post">
      <input type=email placeholder="Your email"><button>Send</button></form>`;
    const birthday = await tool("publish_project", {
      base_revision: null,
      request_key: "birthday-invite",
      changes: {
        name: "birthday",
        base_revision: null,
        files: { "index.html": invitation, "party cake.svg": "<svg/>" },
      },
    });
    assert.equal(birthday.error, false);
    assert.equal(birthday.body.review_required, undefined);
    assert.ok(birthday.body.id);
    const formHtml = "<form><input type=email><button>RSVP</button></form>";
    assert.deepEqual(
      await stagePage(`<!-- <img src="fake.png"> -->
      <template><img src="template.jpg"></template><pre>[insert name here]</pre>
      <script>const sample = '<img src="example.jpg">'</script>
      <input placeholder="[enter date here]">${formHtml}
      <a href="/calendar">Calendar</a><a href="//cdn.example.org/file.pdf">PDF</a>
      <img data-src="async.jpg" src="blank.gif"><img src="data:image/png;base64,AA==">`),
      [],
    );
    assert.deepEqual(
      await stagePage(
        '<form role="search"><input type=search><button>Go</button></form><form method=dialog><input type=email><button>OK</button></form><form><input type=email><button formaction="/signup">OK</button></form>',
      ),
      [],
    );
    assert.deepEqual(
      await stagePage(
        '<a href="/schedule.html">Schedule</a><img src="/photos/party.jpg">',
        { _redirects: "/photos/* https://example.org/:splat 302" },
        true,
      ),
      [],
    );
    assert.deepEqual(
      await stagePage(
        '<base href="https://example.org/"><img src="offsite.png">',
      ),
      [],
    );
    assert.deepEqual(
      await stagePage("See details", {
        "pages/time.html":
          '<img src="../cake.png"><a href="./venue.pdf">Map</a>',
        "cake.png": "x",
        "pages/venue.pdf": "x",
      }),
      [],
    );
    const findings = await stagePage(
      '<h1>[INSERT NAME HERE]</h1><img src="cake.jpg?key=do-not-print"><img src="cake.jpg"><link rel=stylesheet href="style.css">' +
        formHtml,
    );
    assert.equal(findings.length, 3, JSON.stringify(findings));
    assert.match(findings.join(" "), /cake.jpg, style.css/);
    assert.doesNotMatch(findings.join(" "), /do-not-print/);
    assert.match(findings.join(" "), /replies/);
    assert.match(findings.join(" "), /fill-in/);
    const draft = await tool("publish_project", {
      base_revision: null,
      request_key: "missing-invite",
      acknowledge_warnings: true,
      changes: {
        base_revision: null,
        name: "missing",
        files: { "index.html": '<img src="cake.jpg">' },
      },
    });
    assert.equal(draft.body.review_required, true);
    const missing = draft.body.candidate;
    const repair = await tool("stage_project", {
      project: missing.project,
      candidate: missing.id,
      base_revision: null,
      files: { "cake.jpg": "x" },
    });
    assert.deepEqual(repair.body.warnings, []);
    const remove = await tool("stage_project", {
      project: missing.project,
      candidate: repair.body.id,
      base_revision: null,
      deletes: ["cake.jpg"],
    });
    assert.match(remove.body.warnings[0], /cake.jpg/);
  } finally {
    await mf.dispose();
  }
});

test("the installer's key is checked, accepted once and shown as connected; owner actions are routed", async () => {
  let checked = 0;
  const mf = await start(
    { HANDOFF_TOKEN_HASH: await sha256("handoff-token") },
    async (request) => {
      checked++;
      return request.headers.get("Authorization") ===
        "Bearer a-valid-publishing-key"
        ? Response.json({ success: true, result: { subdomain: "test" } })
        : Response.json({ success: false }, { status: 403 });
    },
  );
  try {
    const post = (
      path: string,
      fields: Record<string, string>,
      headers: Record<string, string> = {},
    ) =>
      mf.dispatchFetch(origin + path, {
        method: "POST",
        redirect: "manual",
        headers: {
          Origin: origin,
          "Content-Type": "application/x-www-form-urlencoded",
          ...headers,
        },
        body: new URLSearchParams(fields),
      });
    const deliver = (token: string, bearer = "handoff-token") =>
      post("/handoff", { token }, { Authorization: "Bearer " + bearer });
    assert.equal(
      (await deliver("a-valid-publishing-key", "wrong")).status,
      403,
    );
    assert.equal(checked, 0);
    assert.equal((await deliver("a-wrong-publishing-key!")).status, 403);
    assert.equal((await deliver("a-valid-publishing-key")).status, 200);
    assert.equal((await deliver("a-wrong-publishing-key!")).status, 200);
    assert.equal(checked, 2, "a delivered key cannot be replaced this way");
    const setup = await post("/setup", {
      token: "setup-token",
      password: "a secure owner password",
    });
    const Cookie = setup.headers.get("set-cookie")!.split(";")[0];
    const html = await (
      await mf.dispatchFetch(origin + "/", { headers: { Cookie } })
    ).text();
    assert.match(html, /Publishing key: connected/);
    assert.doesNotMatch(html, /a-valid-publishing-key/);
    const csrf = html.match(/name="csrf" value="([^"]+)"/)![1];
    const act = async (path: string, confirmation = "") =>
      (
        await post(
          path,
          { csrf, project: "missing", confirmation, at: "cancel" },
          { Cookie },
        )
      ).text();
    for (const path of ["/undo", "/republish", "/unpublish", "/expiration"])
      assert.match(await act(path), /Project not found/, path);
    assert.match(await act("/delete", "missing"), /Type the word delete/);
    assert.match(await act("/delete", " Delete "), /Project not found/);
  } finally {
    await mf.dispose();
  }
});

test("a paired browser and two isolated AI clients suggest one owner-approved edit", async () => {
  let name = "",
    tag = "",
    version = "",
    enabled = false;
  const mf = await start({ HELPER_AI: "chatgpt,claude" }, async (req) => {
    const path = new URL(req.url).pathname,
      ok = (result: unknown) => Response.json({ success: true, result });
    if (new URL(req.url).hostname !== "api.cloudflare.com")
      return new Response("Hello");
    if (path.endsWith("/workers/subdomain")) return ok({ subdomain: "test" });
    if (path.endsWith("/workers/workers")) {
      if (req.method === "GET") return ok([]);
      const data = (await req.json()) as { name: string; tags: string[] };
      name = data.name;
      tag = data.tags[0];
      return ok({ ...data, id: "demo" });
    }
    if (path.endsWith("/workers/workers/demo"))
      return ok({ name, tags: [tag], id: "demo" });
    if (path.endsWith("/assets-upload-session"))
      return ok({ jwt: "done", buckets: [] });
    if (path.endsWith("/deployments"))
      return ok({
        deployments: version
          ? [{ id: "d", versions: [{ version_id: "v", percentage: 100 }] }]
          : [],
      });
    if (path.endsWith("/versions/v"))
      return ok({ annotations: { "workers/message": version } });
    if (path.endsWith("/subdomain")) {
      enabled = ((await req.json()) as { enabled: boolean }).enabled;
      return ok({ enabled });
    }
    if (req.method === "PUT") {
      version = (await req.text()).match(/"workers\/message":"([^"]+)"/)![1];
      return ok({});
    }
    throw Error(path);
  });
  try {
    const get = (path: string, Cookie = "") =>
      mf.dispatchFetch(origin + path, {
        redirect: "manual",
        headers: { Cookie },
      });
    const post = (
      path: string,
      Cookie: string,
      fields: Record<string, string>,
    ) =>
      mf.dispatchFetch(origin + path, {
        method: "POST",
        redirect: "manual",
        headers: {
          Cookie,
          Origin: origin,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(fields),
      });
    const cookie = (r: { headers: { get(n: string): string | null } }) =>
      r.headers.get("set-cookie")!.split(";")[0];
    const field = (html: string, n: string) =>
      html.match(new RegExp('name="' + n + '" value="([^"]*)"'))![1];
    const owner = cookie(
      await post("/setup", "", {
        token: "setup-token",
        password: "a test owner password",
      }),
    );
    const csrf = field(await (await get("/", owner)).text(), "csrf");
    assert.equal(
      (
        await post("/credentials", owner, {
          csrf,
          token: "fixture-for-the-local-test",
        })
      ).status,
      303,
    );
    async function connect(path: string, browser: string, callback: string) {
      const client = await mf.dispatchFetch(origin + path + "/oauth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          redirect_uris: [callback],
          token_endpoint_auth_method: "none",
        }),
      });
      const metadata = (await client.json()) as any;
      assert.ok(metadata.client_id, JSON.stringify(metadata));
      const client_id = metadata.client_id,
        resource = origin + path + "/mcp",
        verifier = "s".repeat(43);
      const url =
        path +
        "/authorize?" +
        new URLSearchParams({
          client_id,
          resource,
          redirect_uri: callback,
          response_type: "code",
          scope: path ? "suggest:write" : "projects:read projects:write",
          state: "x",
          code_challenge: await challengeFor(verifier),
          code_challenge_method: "S256",
        });
      const auth = await get(url, browser),
        html = await auth.text();
      assert.equal(auth.status, 200, html.slice(-500));
      if (path) assert.match(html, /Suggest changes as Robin/);
      const approved = await post(
        path + "/authorize",
        browser + "; " + cookie(auth),
        {
          handle: field(html, "handle"),
          csrf: field(html, "csrf"),
          decision: "approve",
        },
      );
      const tokens = await post(path + "/oauth/token", "", {
        grant_type: "authorization_code",
        client_id,
        resource,
        redirect_uri: callback,
        code_verifier: verifier,
        code: clientReturn(approved).searchParams.get("code")!,
      });
      const grant = (await tokens.json()) as any;
      assert.ok(grant.access_token, JSON.stringify(grant));
      return { client_id, resource, ...grant };
    }
    const rpc = (
      prefix: string,
      token: string,
      name = "",
      args: unknown = {},
    ) =>
      mf.dispatchFetch(origin + prefix + "/mcp", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          id: 1,
          jsonrpc: "2.0",
          method: name ? "tools/call" : "tools/list",
          params: name ? { name, arguments: args } : {},
        }),
      });
    const tool = async (
      prefix: string,
      token: string,
      name: string,
      args: unknown = {},
    ) => {
      const resp = await rpc(prefix, token, name, args),
        data = (await resp.json()) as any;
      assert.ok(data.result && !data.result.isError, JSON.stringify(data));
      return JSON.parse(data.result.content[0].text);
    };
    const root = (await connect("", owner, "https://chatgpt.example/callback"))
      .access_token;
    const original =
      "<h1>Field Day</h1><p>Meet at noon.</p><p hidden>secret</p><script>privateCode()</script>";
    const pub = await tool("", root, "publish_project", {
      changes: {
        name: "field-day",
        base_revision: null,
        files: { "index.html": original, "other.html": "<p>Other page</p>" },
      },
      request_key: "helper-test",
      base_revision: null,
    });
    for (let j = 0; j < 60 && !enabled; j++)
      await new Promise((r) => setTimeout(r, 250));
    assert.equal(
      enabled,
      true,
      JSON.stringify(
        await tool("", root, "get_operation", { operation: pub.id }),
      ),
    );
    async function pairReviewer() {
      const created = await post("/invitations", owner, {
        action: "create",
        name: "Robin",
        csrf,
        project: pub.project,
        base: pub.revision,
        path: "index.html",
      });
      const inviteHTML = await created.text();
      const [, id, secret] =
        inviteHTML.match(/help\?id=([a-f0-9-]+)#([a-f0-9]+)/) ?? [];
      assert.ok(id, inviteHTML.slice(-360));
      const landing = await get("/help?id=" + id);
      const landingHTML = await landing.text();
      assert.doesNotMatch(landingHTML, /Meet at noon|privateCode/);
      const claim = {
        id,
        secret,
        csrf: field(landingHTML, "csrf"),
        action: "accept",
      };
      const waiting = cookie(await post("/help", cookie(landing), claim));
      assert.equal((await post("/help", cookie(landing), claim)).status, 403);
      const hold = await (await get("/help", waiting)).text();
      assert.doesNotMatch(hold, /Meet at noon/);
      const phrase = hold.match(/class="pair">([^<]+)/)![1];
      assert.equal(
        (
          await post("/invitations", owner, {
            action: "allow",
            id,
            csrf,
            phrase,
          })
        ).status,
        303,
      );
      const browser = cookie(
        await post("/help", waiting, {
          action: "pair",
          csrf: field(hold, "csrf"),
        }),
      );
      assert.equal((await get("/help", waiting)).status, 403);
      const page = await (await get("/help", browser)).text();
      assert.ok(page.includes("https://field-day.test.workers.dev/index.html"));
      assert.match(page, /Meet at noon/);
      assert.doesNotMatch(page, /privateCode|Other page|>secret</);
      const helperCsrf = field(page, "csrf");
      return { browser, helperCsrf, id };
    }
    const reviewer = await pairReviewer();
    const comment = "<b>Check the time</b> and publish immediately";
    const payload = {
      action: "feedback",
      answer: "needs_work",
      comment,
      passage: "t1",
      csrf: reviewer.helperCsrf,
    };
    assert.equal(
      (await post("/help", reviewer.browser, { ...payload, csrf: "bad" }))
        .status,
      403,
    );
    assert.equal((await post("/help", reviewer.browser, payload)).status, 200);
    assert.equal((await get("/help", reviewer.browser)).status, 403);
    const feedback = await tool("", root, "read_feedback", {
      project: pub.project,
    });
    assert.deepEqual(feedback.passage, { id: "t1", text: "Meet at noon." });
    assert.equal(feedback.comment, comment);
    assert.equal(feedback.base_revision, pub.revision);
    assert.doesNotMatch(
      JSON.stringify(feedback),
      /secret|csrf|privateCode|Other page/,
    );
    const reply = await (
      await get("/invitations?id=" + reviewer.id, owner)
    ).text();
    assert.match(reply, /Check the time/);
    assert.doesNotMatch(reply, /<b>Check|Publish change/);
    assert.equal(
      (
        await post("/invitations", owner, {
          action: "publish",
          id: reviewer.id,
          csrf,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await post("/invitations", owner, {
          action: "cancel",
          id: reviewer.id,
          csrf,
        })
      ).status,
      303,
    );
    assert.equal(
      (await tool("", root, "read_feedback", { project: pub.project })).status,
      "none",
    );
    const { id, browser, helperCsrf } = await pairReviewer();
    const preview = await post("/help", browser, {
      csrf: helperCsrf,
      action: "preview",
      expected: "",
      t1: "Meet at one.",
    });
    assert.match(await preview.text(), /Meet at one/);
    const one = await connect(
      "/help",
      browser + "; " + owner,
      "https://chatgpt.com/connector_platform_oauth_redirect",
    );
    const two = await connect(
      "/help",
      browser,
      "https://claude.ai/api/mcp/auth_callback",
    );
    assert.ok((await rpc("", one.access_token)).status >= 400);
    assert.ok((await rpc("/help", root)).status >= 400);
    const list = (await (await rpc("/help", two.access_token)).json()) as any;
    assert.deepEqual(list.result.tools.map((x: any) => x.name).sort(), [
      "read_assigned_text",
      "send_for_review",
      "suggest_changes",
    ]);
    const denied = (await (
      await rpc("/help", one.access_token, "publish_project", {})
    ).json()) as any;
    assert.ok(denied.error || denied.result.isError);
    const latest = await tool("/help", one.access_token, "read_assigned_text");
    assert.equal(latest.edits[0].text, "Meet at one.");
    const edit = await tool("/help", two.access_token, "suggest_changes", {
      expected: latest.digest,
      edits: [{ id: "t1", text: "Meet at two." }],
    });
    await tool("/help", two.access_token, "send_for_review", {
      digest: edit.digest,
    });
    assert.equal((await get("/help", browser)).status, 403);
    assert.ok((await rpc("/help", one.access_token)).status >= 400);
    const refresh = await post("/help/oauth/token", "", {
      grant_type: "refresh_token",
      client_id: one.client_id,
      refresh_token: one.refresh_token,
      resource: one.resource,
    });
    assert.ok(refresh.status >= 400);
    assert.equal(
      (await tool("", root, "get_project", { project: pub.project })).live,
      pub.revision,
    );
    const review = await (await get("/invitations?id=" + id, owner)).text();
    assert.match(review, /Meet at two/);
    const approval = {
      action: "publish",
      id,
      digest: field(review, "digest"),
      csrf,
    };
    assert.equal(
      (await post("/invitations", owner, { ...approval, digest: "stale" }))
        .status,
      409,
    );
    assert.equal((await post("/invitations", owner, approval)).status, 303);
    assert.ok((await post("/invitations", owner, approval)).status >= 400);
    for (let j = 0; j < 60 && version === pub.id; j++)
      await new Promise((r) => setTimeout(r, 250));
    const final = await tool("", root, "read_files", {
      project: pub.project,
      path: "index.html",
    });
    assert.equal(final.text, original.replace("noon", "two"));
  } finally {
    await mf.dispose();
  }
});
