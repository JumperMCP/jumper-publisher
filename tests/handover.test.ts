import { test } from "node:test";
import assert from "node:assert/strict";
import { Handovers } from "../src/handover";
import { Projects } from "../src/projects";
import { TestStore } from "./helpers";
import { type Project } from "../src/types";

const source = "https://publisher-12345678.from.workers.dev",
  dest = "https://publisher-87654321.to.workers.dev";
const original = "<h1>Wedding</h1><p>Saturday</p><p>Saturday</p>";
async function pair() {
  let now = 100,
    epoch = "one",
    fault = "";
  const projects = new Projects(new TestStore(), "from", () => now),
    other = new Projects(new TestStore(), "to", () => now);
  const first = await projects.stage({
    name: "party",
    base_revision: null,
    files: { "index.html": "<p>private old copy</p>" },
  });
  const r = await projects.stage(
    {
      project: first.project,
      candidate: first.id,
      base_revision: null,
      spa: true,
      files: {
        "index.html": original,
        _headers: "/*\n  X-Test: hello",
        "nested/a.txt": "hey",
      },
    },
    new Map([["image.png", new Uint8Array([0, 255, 97])]]),
  );
  const p = {
    ...projects.project(r.project),
    head: r.id,
    live: r.id,
    history: [first.id, r.id],
    owned: true,
  };
  projects.store.put("project:" + p.id, p);
  const send: typeof fetch = async (input, init) => {
    assert.equal(init?.redirect, "manual");
    const request = new Request(input, init),
      url = new URL(request.url);
    const [, bridge, action, id] = url.pathname.split("/");
    assert.equal(bridge, "bridge");
    assert.ok([source, dest].includes(url.origin));
    const target = url.origin === source ? a : b;
    if (fault === "damage" && action === "deliver") {
      const bytes = new Uint8Array(await request.arrayBuffer());
      bytes[bytes.length - 1] ^= 1;
      return target.bridge(
        new Request(request.url, {
          method: "POST",
          body: bytes,
          headers: request.headers,
        }),
        action,
        id,
      );
    }
    const res = await target.bridge(request, action, id);
    if (fault === action) throw Error("lost reply");
    return res;
  };
  const a: Handovers = new Handovers(
    projects,
    source,
    () => epoch,
    send,
    () => now,
  );
  const b: Handovers = new Handovers(
    other,
    dest,
    () => epoch,
    send,
    () => now,
  );
  const { o, link } = await a.start(p.id, r.id);
  const secret = new URL(link).hash.slice(1);
  const accept = () =>
    b.accept(source, o.id, secret, o.digest, { id: "t2", text: "Sunday" });
  return {
    p,
    r,
    a,
    b,
    o,
    other,
    projects,
    secret,
    accept,
    fault: (s: string) => (fault = s),
    recover: () => (epoch = "two"),
    expire: () => (now += 7 * 86400000),
  };
}
test("sender pins a snapshot, recipient owns an editable private copy and can report a verified address", async () => {
  const { a, b, p, r, o, secret, accept, other, projects } = await pair();
  await assert.rejects(a.inspect(o.id, "wrong"));
  assert.equal(a.get(o.id).opened, undefined);
  assert.equal((await a.inspect(o.id, secret)).parts.length, 3);
  assert.equal(a.get(o.id).opened, true);
  const { code } = await accept();
  assert.equal(other.list().projects.length, 0);
  await assert.rejects(a.inspect(o.id, secret));
  await assert.rejects(a.deliver(o.id, "wrong"));
  await a.deliver(o.id, code);
  await assert.rejects(a.deliver(o.id, code));
  const copy = other.list().projects[0];
  assert.equal(copy.live, null);
  assert.ok(copy.head);
  assert.equal(copy.received, true);
  assert.deepEqual(copy.history, []);
  assert.equal(
    other.read(copy.id, undefined, "index.html").text,
    "<h1>Wedding</h1><p>Saturday</p><p>Sunday</p>",
  );
  assert.equal(
    other.get(copy.id).manifest!.files["image.png"].hash,
    r.files["image.png"].hash,
  );
  assert.deepEqual(other.get(copy.id).manifest!.settings, r.settings);
  assert.equal(projects.read(p.id, undefined, "index.html").text, original);
  const edit = await other.stage({
    project: copy.id,
    base_revision: copy.head,
    patches: [{ path: "nested/a.txt", old_string: "hey", new_string: "hello" }],
  });
  assert.equal(other.read(copy.id, edit.id, "nested/a.txt").text, "hello");
  assert.equal(other.active(copy.id), undefined);
  await a.check(o.id);
  assert.equal(a.get(o.id).live, undefined);
  const stored = other.project(copy.id);
  other.store.put("project:" + copy.id, {
    ...stored,
    live: edit.id,
    head: edit.id,
    owned: true,
  } satisfies Project);
  other.store.put("operation:" + edit.id, {
    project: copy.id,
    revision: edit.id,
    state: "published",
    reachable: true,
  });
  await a.check(o.id);
  assert.equal(a.get(o.id).live, copy.url);
  assert.equal(projects.project(p.id).live, r.id);
  assert.equal(b.incoming()[0].edit, undefined);
});
test("retries after corrupted data and lost acknowledgement never create a second copy", async () => {
  const { a, o, other, accept, fault } = await pair();
  const { code } = await accept();
  fault("damage");
  await assert.rejects(a.deliver(o.id, code));
  assert.equal(other.list().projects.length, 0);
  fault("deliver");
  await assert.rejects(a.deliver(o.id, code));
  assert.equal(other.list().projects.length, 1);
  fault("");
  await a.deliver(o.id, code);
  assert.equal(other.list().projects.length, 1);
});
test("a recipient can decline, the sender can cancel and changes close an uncompleted transfer", async () => {
  for (const mode of [
    "decline",
    "offline",
    "changed",
    "cancel",
    "expire",
    "recover",
  ]) {
    const { a, b, p, o, other, projects, accept, expire, recover } =
      await pair();
    const { code } = await accept();
    if (mode === "decline") b.decline(o.id);
    if (mode === "cancel") a.cancel(o.id);
    if (mode === "offline")
      projects.store.put("project:" + p.id, { ...p, live: null });
    if (mode === "changed")
      projects.store.put("project:" + p.id, { ...p, head: "another" });
    if (mode === "expire") expire();
    if (mode === "recover") recover();
    await assert.rejects(a.deliver(o.id, code));
    assert.equal(other.list().projects.length, 0);
  }
});
test("a private website is never handed over, also when it became private after the offer", async () => {
  const { a, o, projects, p, accept } = await pair();
  const { code } = await accept();
  projects.store.put("project:" + p.id, {
    ...projects.project(p.id),
    readers: ["a@example.org"],
  });
  await assert.rejects(a.deliver(o.id, code), /Only people on a list/);
});
test("only a different installation on the supported host can pair", async () => {
  const { o, b, secret } = await pair();
  for (const target of [
    dest,
    "http://localhost",
    source + "/anything",
    source + ".example.org",
    source + "@example.org",
    source + "?other=1",
  ]) {
    await assert.rejects(b.accept(target, o.id, secret, o.digest));
  }
  await assert.rejects(b.accept(source, o.id, "1".repeat(64), o.digest));
});
test("losing the first pairing response allows only the same recipient to retry", async () => {
  const { a, b, o, accept, fault, secret } = await pair();
  fault("claim");
  await assert.rejects(accept());
  const before = a.get(o.id);
  await assert.rejects(a.inspect(o.id, secret));
  await assert.rejects(
    a.bridge(
      new Request(source, {
        method: "POST",
        headers: { Authorization: "Bearer " + secret },
        body: JSON.stringify({
          destination: "https://publisher-55555555.other.workers.dev",
          key: "9".repeat(64),
          digest: o.digest,
        }),
      }),
      "claim",
      o.id,
    ),
  );
  fault("");
  const row = await accept();
  assert.equal(row.code, before.code);
  await a.deliver(o.id, row.code);
  assert.equal(b.projects.list().projects.length, 1);
});
