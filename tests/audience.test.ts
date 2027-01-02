import { test } from "node:test";
import assert from "node:assert/strict";
import { readerList } from "../src/audience";
import { Cloudflare } from "../src/cloudflare";
import { Projects } from "../src/projects";
import { Credentials } from "../src/security";
import { Problem } from "../src/types";
import { TestStore } from "./helpers";

const code = (expected: string) => (error: unknown) =>
  error instanceof Problem && error.code === expected;

/** Just enough of Cloudflare's Access API, plus the front door of one website. */
async function fixture() {
  const store = new TestStore(),
    projects = new Projects(store, "account"),
    credentials = new Credentials(store, "11".repeat(32), async () => {
      throw Error();
    });
  await credentials.save({ access_token: "token", scopes: [] });
  const r = await projects.stage({
      name: "Family photos",
      base_revision: null,
      files: { "index.html": "hello" },
    }),
    project = projects.project(r.project);
  store.put("remote:" + project.id, { id: "worker" });
  const cloud = {
    apps: [] as any[],
    providers: [{ id: "login", type: "cloudflare" }],
    writes: [] as string[],
    enabled: true,
    permitted: true,
    loseReply: false,
    visitor: () => new Response("hello"),
  };
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input)),
      method = init?.method ?? "GET",
      path = url.pathname.replace("/client/v4/accounts/account", "");
    if (url.hostname !== "api.cloudflare.com") return cloud.visitor();
    const ok = (result: unknown) => Response.json({ success: true, result });
    const refuse = (status: number, code: number) =>
      Response.json({ success: false, errors: [{ code }] }, { status });
    if (path === "/workers/workers/worker")
      return ok({
        id: "worker",
        name: project.hostname,
        tags: ["publisher:installation:" + project.id],
      });
    if (!cloud.permitted) return refuse(403, 10000);
    if (!cloud.enabled) return refuse(403, 9999);
    if (method !== "GET") cloud.writes.push(method + " " + path);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (path === "/access/organizations")
      return ok({ auth_domain: "team.cloudflareaccess.com" });
    if (path === "/access/identity_providers") {
      if (method === "GET") return ok(cloud.providers);
      cloud.providers.push({ id: "code", type: body.type });
      return ok({ id: "code" });
    }
    if (path === "/access/apps" && method === "GET") return ok(cloud.apps);
    if (path === "/access/apps") {
      const app = { id: "app-" + (cloud.apps.length + 1), ...body };
      cloud.apps.push(app);
      if (cloud.loseReply) {
        cloud.loseReply = false;
        throw Error("lost reply");
      }
      return ok(app);
    }
    const [, id, action] = path.match(
      /^\/access\/apps\/([^/]+)(\/revoke_tokens)?$/,
    )!;
    const at = cloud.apps.findIndex((app) => app.id === id);
    if (at < 0) return refuse(404, 11021);
    if (action) return ok({});
    if (method === "PUT") cloud.apps[at] = { id, ...body };
    if (method === "DELETE") return ok(cloud.apps.splice(at, 1)[0]);
    return ok(cloud.apps[at]);
  };
  const provider = new Cloudflare(
    "account",
    "installation",
    credentials,
    projects,
    fetcher,
  );
  const share = (...readers: string[]) =>
    provider.audience({ ...project, readers });
  return { store, credentials, project, provider, cloud, share };
}

test("lists are read the way people paste them, and mistakes are named", () => {
  assert.deepEqual(
    readerList(
      "Robin <Robin@Example.org>, sam@example.org\r\n\nrobin@example.org",
    ),
    ["robin@example.org", "sam@example.org"],
  );
  assert.throws(() => readerList("robin@example"), code("invalid_email"));
  assert.throws(() => readerList("*@example.org"), code("invalid_email"));
  assert.throws(() => readerList(" \n"), code("no_readers"));
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => `p${i}@example.org`);
  assert.equal(readerList(many(50)).length, 50);
  assert.throws(() => readerList(many(51)), code("too_many_readers"));
});

test("only the named people are let in, by a code sent to their address", async () => {
  const { cloud, share } = await fixture();
  await share("a@example.org", "b@example.org");
  const [app] = cloud.apps;
  assert.deepEqual(app.destinations, [{ type: "worker", worker_id: "worker" }]);
  assert.deepEqual(app.allowed_idps, ["code"]);
  assert.equal(app.session_duration, "24h");
  assert.deepEqual(app.policies.length, 1);
  assert.deepEqual(app.policies[0].include, [
    { email: { email: "a@example.org" } },
    { email: { email: "b@example.org" } },
  ]);
  cloud.writes = [];
  await share("a@example.org", "b@example.org");
  assert.deepEqual(cloud.writes, [], "an unchanged list changes nothing");
});

test("removing someone ends open sessions; adding someone does not", async () => {
  const { cloud, share } = await fixture();
  await share("a@example.org");
  cloud.writes = [];
  await share("a@example.org", "b@example.org");
  assert.deepEqual(cloud.writes, ["PUT /access/apps/app-1"]);
  cloud.writes = [];
  await share("a@example.org");
  assert.deepEqual(cloud.writes, [
    "PUT /access/apps/app-1",
    "POST /access/apps/app-1/revoke_tokens",
  ]);
  assert.equal(cloud.apps[0].policies[0].include.length, 1);
});

test("a lost reply is reconciled without a second sign-in, also when opening up again", async () => {
  const f = await fixture();
  f.cloud.loseReply = true;
  await assert.rejects(f.share("a@example.org"));
  await f.share("a@example.org");
  assert.equal(f.cloud.apps.length, 1);
  await f.provider.audience(f.project);
  assert.equal(f.cloud.apps.length, 0);

  f.cloud.loseReply = true;
  await assert.rejects(f.share("a@example.org"));
  await f.provider.audience(f.project);
  assert.equal(f.cloud.apps.length, 0);
  assert.equal(f.store.get("access:" + f.project.id), undefined);
});

test("a sign-in the owner made in Cloudflare is never changed or removed", async () => {
  const f = await fixture();
  const own = {
    id: "own",
    name: "Mine",
    destinations: [{ type: "worker", worker_id: "worker" }],
    policies: [{ decision: "allow", include: [{ everyone: {} }] }],
  };
  f.cloud.apps.push(own);
  await assert.rejects(f.share("a@example.org"), code("access_conflict"));
  await f.provider.audience(f.project);
  assert.deepEqual(f.cloud.apps, [own]);
});

test("a rule somebody loosened in Cloudflare is put back", async () => {
  const f = await fixture();
  await f.share("a@example.org");
  f.cloud.apps[0].policies[0].include.push({ everyone: {} });
  await f.share("a@example.org");
  assert.deepEqual(f.cloud.apps[0].policies[0].include, [
    { email: { email: "a@example.org" } },
  ]);
  assert.ok(f.cloud.writes.at(-1)!.endsWith("/revoke_tokens"));
});

test("missing setup is told apart and never marks the key as refused", async () => {
  const f = await fixture();
  f.cloud.enabled = false;
  await assert.rejects(f.provider.access.ready(), code("access_disabled"));
  f.cloud.permitted = false;
  await assert.rejects(f.provider.access.ready(), code("access_permission"));
  assert.equal(f.credentials.status(), "connected");
  // An ordinary public website never needs the permission.
  await f.provider.audience(f.project);
});

test("a stranger's view: only Cloudflare's sign-in counts as closed", async () => {
  const f = await fixture();
  await f.share("a@example.org");
  const look = (response: () => Response) => {
    f.cloud.visitor = response;
    return f.provider.look(f.project, ["https://site.example/"]);
  };
  const to = (location: string) => () =>
    new Response(null, { status: 302, headers: { location } });
  assert.equal(
    await look(to("https://team.cloudflareaccess.com/cdn-cgi/access/login/x")),
    "closed",
  );
  assert.equal(await look(() => new Response("hello")), "open");
  assert.equal(await look(to("/other")), "open");
  assert.equal(
    await look(to("https://team.cloudflareaccess.com.evil.example/")),
    "open",
  );
  assert.equal(await look(() => new Response("", { status: 404 })), "unknown");
  assert.equal(
    await look(() => {
      throw Error("offline");
    }),
    "unknown",
  );
});
