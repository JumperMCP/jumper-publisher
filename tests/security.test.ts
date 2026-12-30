import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Credentials,
  OwnerAuth,
  decrypt,
  encrypt,
  exactOrigin,
  getCookie,
  sessionCookie,
} from "../src/security";
import {
  BUILT_IN_CALLBACKS,
  callbacks,
  registrationAllowed,
} from "../src/oauth-policy";
import { sha256, type Env } from "../src/types";
import { TestStore } from "./helpers";
test("single-use setup, recovery, login throttling and epoch invalidation", async () => {
  const store = new TestStore(),
    env = {
      SETUP_TOKEN_HASH: await sha256("setup"),
      SETUP_EXPIRES_AT: String(Date.now() + 60000),
      RECOVERY_TOKEN_HASH: await sha256("recovery"),
      RECOVERY_EXPIRES_AT: String(Date.now() + 60000),
    },
    auth = new OwnerAuth(store, env);
  await assert.rejects(
    auth.setup("wrong", "a long secure password"),
    /invalid or expired/,
  );
  const first = await auth.setup("setup", "a long secure password");
  await assert.rejects(
    auth.setup("setup", "a long secure password"),
    /invalid or expired/,
  );
  const request = new Request("https://owner.example", {
    headers: { Cookie: sessionCookie(first.token) },
  });
  assert.equal((await auth.session(request)).csrf, first.csrf);
  await auth.setup("recovery", "a different long password", true);
  await assert.rejects(auth.session(request), /Sign in/);
  for (let i = 0; i < 10; i++)
    await assert.rejects(auth.login("incorrect"), /Incorrect/);
  await assert.rejects(
    auth.login("a different long password"),
    /Wait 15 minutes/,
  );
});
test("password change needs the current password, rotates the epoch and ends every session", async () => {
  const store = new TestStore(),
    auth = new OwnerAuth(store, {
      SETUP_TOKEN_HASH: await sha256("setup"),
      SETUP_EXPIRES_AT: String(Date.now() + 60000),
    });
  const first = await auth.setup("setup", "a long secure password");
  const other = await auth.login("a long secure password");
  const epoch = auth.epoch();
  const browser = (token: string) =>
    new Request("https://owner.example", {
      headers: { Cookie: sessionCookie(token) },
    });
  await assert.rejects(
    auth.changePassword("wrong current", "a brand new password"),
    /Incorrect password/,
  );
  await assert.rejects(
    auth.changePassword("a long secure password", "too short"),
    /12–256/,
  );
  await assert.rejects(
    auth.changePassword("a long secure password", "a long secure password"),
    /differs/,
  );
  assert.equal(auth.epoch(), epoch);
  const fresh = await auth.changePassword(
    "a long secure password",
    "a brand new password",
  );
  assert.notEqual(auth.epoch(), epoch);
  await assert.rejects(auth.session(browser(first.token)), /Sign in/);
  await assert.rejects(auth.session(browser(other.token)), /Sign in/);
  assert.equal((await auth.session(browser(fresh.token))).csrf, fresh.csrf);
  await assert.rejects(auth.login("a long secure password"), /Incorrect/);
  await auth.login("a brand new password");
  // Wrong current passwords count toward the sign-in throttle.
  for (let i = 0; i < 10; i++)
    await assert.rejects(
      auth.changePassword("guess " + i, "another new password"),
      /Incorrect/,
    );
  await assert.rejects(auth.login("a brand new password"), /Wait 15 minutes/);
});
test("untrusted sibling origins, missing CSRF and cookie tossing are rejected", async () => {
  const store = new TestStore(),
    auth = new OwnerAuth(store, {
      SETUP_TOKEN_HASH: await sha256("token"),
      SETUP_EXPIRES_AT: String(Date.now() + 60000),
    });
  const session = await auth.setup("token", "a secure owner password");
  const sibling = new Request("https://owner.account.workers.dev/delete", {
    method: "POST",
    headers: {
      Origin: "https://site.account.workers.dev",
      Cookie: sessionCookie(session.token),
    },
  });
  await assert.rejects(
    auth.mutate(sibling, "https://owner.account.workers.dev", session.csrf),
    /originate/,
  );
  const owner = new Request(sibling, {
    headers: {
      Origin: "https://owner.account.workers.dev",
      Cookie: sessionCookie(session.token),
    },
  });
  await assert.rejects(
    auth.mutate(owner, "https://owner.account.workers.dev", "wrong"),
    /expired/,
  );
  assert.throws(
    () =>
      getCookie(
        new Request("https://owner.example", {
          headers: { Cookie: "__Host-publisher=a; __Host-publisher=b" },
        }),
      ),
    /Ambiguous/,
  );
  assert.match(
    sessionCookie("a"),
    /Secure; HttpOnly; Path=\/; SameSite=Strict/,
  );
  assert.doesNotMatch(sessionCookie("a"), /Domain/);
});
test("callback registration fails closed; loopback destinations only when enabled", () => {
  const allowed = ["https://chatgpt.example/callback"],
    publicClient = (uri: string) => ({
      redirect_uris: [uri],
      token_endpoint_auth_method: "none",
    });
  for (const loopback of [false, true])
    assert.equal(
      registrationAllowed(publicClient(allowed[0]), allowed, loopback),
      true,
    );
  for (const redirect of [
    "https://chatgpt.example/callback/extra",
    "https://attacker.example/callback",
    "https://chatgpt.example/callback?next=attacker",
    "https://localhost:8080/callback",
    "http://localhost.attacker.example/callback",
    "http://127.0.0.1.attacker.example/callback",
    "http://user@localhost:8080/callback",
    "http://localhost:8080/callback?next=attacker",
    "http://localhost:8080/callback#fragment",
    "http://LOCALHOST:8080/callback",
    "http://10.0.0.1:8080/callback",
    "not a url",
  ])
    assert.equal(
      registrationAllowed(publicClient(redirect), allowed, true),
      false,
    );
  for (const loopback of [
    "http://localhost:53682/callback",
    "http://127.0.0.1:53682/callback",
    "http://[::1]:53682/callback",
  ]) {
    assert.equal(registrationAllowed(publicClient(loopback), [], false), false);
    assert.equal(registrationAllowed(publicClient(loopback), [], true), true);
    assert.equal(
      registrationAllowed(
        {
          redirect_uris: [loopback],
          token_endpoint_auth_method: "client_secret_post",
        },
        [],
        true,
      ),
      false,
    );
  }
  assert.equal(
    registrationAllowed({ redirect_uris: allowed }, allowed, true),
    true,
  );
  assert.equal(registrationAllowed(publicClient(allowed[0]), [], true), false);
});
test("credential encryption survives reload; rotation is serialized and interruption forces reconnect", async () => {
  const store = new TestStore(),
    key = "11".repeat(32);
  let calls = 0;
  const refresh = async () => {
    calls++;
    return {
      access_token: "new-access",
      refresh_token: "rotated-refresh",
      expires_at: Date.now() + 3600000,
      scopes: ["workers"],
    };
  };
  const credentials = new Credentials(store, key, refresh);
  await credentials.save({
    access_token: "expired",
    refresh_token: "old",
    expires_at: 1,
    scopes: ["workers"],
  });
  assert.deepEqual(
    await Promise.all([credentials.token(), credentials.token()]),
    ["new-access", "new-access"],
  );
  assert.equal(calls, 1);
  assert.equal(
    await new Credentials(store, key, refresh).token(),
    "new-access",
  );
  assert.doesNotMatch(
    JSON.stringify(store.get("credential")),
    /new-access|rotated-refresh/,
  );
  store.put("refresh-pending", true);
  await assert.rejects(
    new Credentials(store, key, refresh).token(),
    /interrupted/,
  );
  const encrypted = await encrypt({ token: "secret" }, key);
  assert.deepEqual(await decrypt(encrypted, key), { token: "secret" });
  await assert.rejects(decrypt(encrypted, "22".repeat(32)), /decryption/);
});

test("Cloudflare scopes are validated before provisioning and refresh rejects revoked credentials", async () => {
  const { validateScopes, exchangeCloudflare } =
    await import("../src/cloudflare-oauth");
  assert.throws(
    () => validateScopes("read", ["read", "write"]),
    /every required/,
  );
  assert.deepEqual(validateScopes("write read", ["read", "write"]), [
    "write",
    "read",
  ]);
  const response: typeof fetch = async () =>
    Response.json({
      access_token: "new",
      token_type: "bearer",
      expires_in: 3600,
      scope: "read",
    });
  await assert.rejects(
    exchangeCloudflare(
      new URLSearchParams({ client_id: "client" }),
      ["write"],
      undefined,
      response,
    ),
    /every required/,
  );
  const revoked: typeof fetch = async () => new Response(null, { status: 401 });
  await assert.rejects(
    exchangeCloudflare(new URLSearchParams(), ["write"], undefined, revoked),
    /Reconnect/,
  );
});
test("callbacks: built-in ChatGPT, Claude, Antigravity, Muse, Cursor and Grok, plus ALLOWED_CALLBACKS or legacy CHATGPT_CALLBACKS", () => {
  const env = (vars: Record<string, string>) => vars as unknown as Env;
  assert.deepEqual(callbacks(env({})), BUILT_IN_CALLBACKS);
  for (const uri of [
    "https://chatgpt.com/connector_platform_oauth_redirect",
    "https://claude.ai/api/mcp/auth_callback",
    "https://antigravity.google/oauth-callback",
    "https://agent.meta.ai/api/hatch/oauth/callback",
    "https://platform.muse.ai/oauth/credential-test/callback",
    "https://muse.ai/api/hatch/oauth/callback",
    "https://www.cursor.com/agents/mcp/oauth/callback",
    "https://grok.com/connectors-oauth-exchange-code/",
  ])
    assert.ok(callbacks(env({})).includes(uri), uri);
  assert.ok(
    callbacks(
      env({ CHATGPT_CALLBACKS: '["https://legacy.example/cb"]' }),
    ).includes("https://legacy.example/cb"),
  );
  const both = callbacks(
    env({
      ALLOWED_CALLBACKS: '["https://new.example/cb"]',
      CHATGPT_CALLBACKS: '["https://legacy.example/cb"]',
    }),
  );
  assert.ok(both.includes("https://new.example/cb"));
  assert.ok(!both.includes("https://legacy.example/cb"));
  assert.ok(
    !callbacks(
      env({ ALLOWED_CALLBACKS: '["http://plain.example/cb"]' }),
    ).includes("http://plain.example/cb"),
  );
});
test("Gemini web accepts only the six Google relay routes for one custom connector", () => {
  const id = "0123456789abcdef01234567";
  const callbacks = ["", "-sandbox", "-test"].flatMap((suffix) =>
    ["r", "a"].map(
      (path) =>
        `https://oauth-redirect${suffix}.googleusercontent.com/${path}/user_bound_custom-mcp-${id}`,
    ),
  );
  const register = (uris: string[], method = "client_secret_post") =>
    registrationAllowed(
      { redirect_uris: uris, token_endpoint_auth_method: method },
      BUILT_IN_CALLBACKS,
      true,
    );
  const first = callbacks[0];
  assert.ok(register(callbacks));
  assert.ok(register([first], "none"));
  assert.ok(register(callbacks, "client_secret_basic"));
  assert.ok(!register(callbacks, "private_key_jwt"));
  for (const uri of [
    first.replace("https:", "http:"),
    first.replace("oauth-redirect", "oauth-redirect-dev"),
    first.replace("oauth-redirect", "other.oauth-redirect"),
    first.replace(".com/", ".com.example/"),
    first.replace(".com/", ".com:443/"),
    first.replace("https://", "https://user@"),
    first.replace("/r/", "/x/"),
    first.replace("/r/", "/extra/../r/"),
    first.replace("/r/", "/%72/"),
    first.replace("custom-mcp", "other"),
    first.replace(id, id.slice(1)),
    first.replace(id, id.toUpperCase()),
    first.replace(id, "g".repeat(24)),
    first + "a",
    first + "/",
    first + "?extra=1",
    first + "#fragment",
    first + "\n",
  ]) {
    assert.ok(!register([uri]), uri);
    assert.ok(!register([...callbacks, uri]), uri);
  }
  for (const other of [
    first.replace(id, "b".repeat(24)),
    "https://antigravity.google/oauth-callback",
    "http://localhost:1234/callback",
  ]) {
    assert.ok(register([other], "none"));
    assert.ok(!register([first, other], "none"));
    assert.ok(!register([other, first], "none"));
  }
});
test("Muse and Grok register as public clients on their hosted callbacks", () => {
  for (const uris of [
    ["https://agent.meta.ai/api/hatch/oauth/callback"],
    // Muse's connector review (refused 2026-12-29 before these were built in).
    [
      "https://platform.muse.ai/oauth/credential-test/callback",
      "https://muse.ai/api/hatch/oauth/callback",
    ],
    ["https://grok.com/connectors-oauth-exchange-code/"],
  ])
    assert.equal(
      registrationAllowed(
        { redirect_uris: uris, token_endpoint_auth_method: "none" },
        callbacks({} as Env),
        false,
      ),
      true,
      uris.join(", "),
    );
  // Exact match: Grok's callback without the trailing slash is a different URI.
  assert.equal(
    registrationAllowed(
      {
        redirect_uris: ["https://grok.com/connectors-oauth-exchange-code"],
        token_endpoint_auth_method: "none",
      },
      callbacks({} as Env),
      false,
    ),
    false,
  );
});
test("Cursor: web and Cloud Agents register on the hosted callback; the desktop app also needs local sign-in", () => {
  const web = "https://www.cursor.com/agents/mcp/oauth/callback",
    desktop = [web, "http://localhost:8787/callback"],
    allowed = callbacks({} as Env);
  const register = (uris: string[], loopback: boolean) =>
    registrationAllowed(
      { redirect_uris: uris, token_endpoint_auth_method: "none" },
      allowed,
      loopback,
    );
  assert.equal(register([web], false), true);
  assert.equal(register(desktop, false), false);
  assert.equal(register(desktop, true), true);
});
test("hosted callbacks may register with a client secret; loopback stays public", () => {
  const claude = "https://claude.ai/api/mcp/auth_callback",
    allowed = [claude];
  for (const method of [
    undefined,
    "none",
    "client_secret_basic",
    "client_secret_post",
  ])
    assert.equal(
      registrationAllowed(
        { redirect_uris: [claude], token_endpoint_auth_method: method },
        allowed,
        false,
      ),
      true,
      String(method),
    );
  assert.equal(
    registrationAllowed(
      {
        redirect_uris: [claude],
        token_endpoint_auth_method: "private_key_jwt",
      },
      allowed,
      false,
    ),
    false,
  );
  assert.equal(
    registrationAllowed(
      { redirect_uris: [claude, "https://attacker.example/cb"] },
      allowed,
      false,
    ),
    false,
  );
  assert.equal(
    registrationAllowed(
      { redirect_uris: ["http://localhost:1234/callback"] },
      allowed,
      true,
    ),
    false,
  );
});
