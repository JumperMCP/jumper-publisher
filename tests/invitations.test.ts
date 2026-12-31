import { test } from "node:test";
import assert from "node:assert/strict";
import { Invitations } from "../src/invitations";
import { passages, replacePassages } from "../src/help-text";
import { Projects } from "../src/projects";
import { TestStore } from "./helpers";
const page =
  '<h1>Open &amp; ready</h1><p>  Noon  </p><p>Noon</p><p hidden>secret</p><aside aria-hidden="true"><p>skip</p></aside><p style="display:none">hidden</p><script>bad()</script><p><b>nested</b></p>';
async function fixture() {
  let now = 100,
    epoch = "a";
  const projects = new Projects(new TestStore(), "family", () => now);
  const r = await projects.stage({
    name: "garden",
    base_revision: null,
    files: { "index.html": page, "other.html": "<p>Other</p>" },
  });
  const p = {
    ...projects.project(r.project),
    owned: true,
    live: r.id,
    head: r.id,
    history: [r.id],
  };
  projects.store.put("project:" + p.id, p);
  const inv = new Invitations(
    projects,
    () => epoch,
    () => now,
  );
  const create = () =>
    inv.create(p.id, r.id, "index.html", "Robin", "Fix time");
  const { invite, token } = await create();
  const pair = async () => {
    const pending = await inv.claim(invite.id, token);
    inv.allow(invite.id, inv.get(invite.id).phrase!);
    const browser = await inv.rotate(pending);
    return { pending, browser };
  };
  return {
    inv,
    projects,
    p,
    create,
    pair,
    token,
    id: invite.id,
    tick: (v: number) => (now += v),
    recover: () => (epoch = "b"),
  };
}
test("only plain text is selectable, preserving entities, whitespace and repeated paragraphs", () => {
  assert.deepEqual(
    passages(page).map((p) => p.text),
    ["Open & ready", "Noon", "Noon"],
  );
  assert.equal(
    replacePassages(page, [{ id: "t1", text: "Salt & pepper" }]),
    page.replace("  Noon  ", "  Salt &amp; pepper  "),
  );
  for (const edits of [
    [{ id: "t0", text: "<img>" }],
    [{ id: "t0", text: "a".repeat(2001) }],
    [{ id: "t1", text: "{{x}}" }],
    [
      { id: "t1", text: "x" },
      { id: "t1", text: "y" },
    ],
    [{ id: "other", text: "x" }],
  ])
    assert.throws(() => replacePassages(page, edits));
});
test("one-time claim, separate pairing, cancelled access, and automatic expiry", async () => {
  const { inv, id, token, create, tick } = await fixture();
  await assert.rejects(create);
  const waiting = await inv.claim(id, token);
  await assert.rejects(inv.claim(id, token));
  await assert.rejects(inv.rotate(waiting));
  assert.throws(() => inv.allow(id, "wrong"));
  tick(900000);
  assert.throws(() => inv.get(id));
  const fresh = await create();
  tick(86400000);
  await assert.rejects(inv.claim(fresh.invite.id, fresh.token));
  inv.collect();
  assert.equal(inv.all().length, 0);
});
test("ending access invalidates browser, edits and outstanding approvals", async () => {
  for (const scenario of [
    "revoke",
    "recover",
    "expire",
    "offline",
    "revision",
  ]) {
    const { inv, pair, id, projects, p, recover, tick } = await fixture();
    const { pending, browser } = await pair();
    await assert.rejects(inv.session(pending));
    const edits = [{ id: "t2", text: "Evening" }];
    const pendingWrite = inv.propose(id, edits, "");
    if (scenario === "revoke") inv.close(inv.get(id), "cancelled");
    if (scenario === "recover") recover();
    if (scenario === "expire") tick(7 * 86400000);
    if (scenario === "offline")
      projects.store.put("project:" + p.id, { ...p, live: null });
    if (scenario === "revision")
      projects.store.put("project:" + p.id, { ...p, head: "new" });
    await assert.rejects(pendingWrite);
    await assert.rejects(inv.session(browser));
    assert.throws(() => inv.editing(id));
    assert.equal(projects.active(p.id), undefined);
  }
});
test("submitting freezes the exact proposal and only a matching, current approval queues once", async () => {
  const { inv, pair, id, projects, p } = await fixture();
  const { browser } = await pair();
  const first = await inv.propose(id, [{ id: "t1", text: "One" }], "");
  const next = await inv.propose(
    id,
    [{ id: "t1", text: "Two" }],
    first.digest!,
  );
  assert.throws(() => inv.submit(id, first.digest!));
  inv.submit(id, next.digest!);
  await assert.rejects(inv.session(browser));
  await assert.rejects(inv.publish(id, first.digest!));
  assert.equal(projects.active(p.id), undefined);
  const op = await inv.publish(id, next.digest!);
  assert.equal(
    projects.read(p.id, op.revision, "index.html").text,
    page.replace("Noon", "Two"),
  );
  await assert.rejects(inv.publish(id, next.digest!));
  assert.equal(projects.store.list("operation:").length, 1);
});
test("stale review, declined suggestion and password recovery all leave production untouched", async () => {
  for (const action of ["change", "decline", "recover"]) {
    const { inv, pair, id, projects, p, recover, tick } = await fixture();
    await pair();
    const change = await inv.propose(id, [{ id: "t1", text: "One" }], "");
    inv.submit(id, change.digest!);
    if (action === "recover") recover();
    if (action === "decline") inv.close(inv.get(id), "declined");
    if (action === "change")
      projects.store.put("project:" + p.id, { ...p, head: "next" });
    await assert.rejects(inv.publish(id, change.digest!));
    assert.equal(projects.active(p.id), undefined);
    inv.collect();
    assert.equal(inv.all().length, 0);
    tick(31 * 86400000);
    inv.collect();
    assert.equal(projects.store.list("help-event:").length, 0);
  }
});
