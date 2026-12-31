import { test } from "node:test";
import assert from "node:assert/strict";
import { Projects } from "../src/projects";
import { hasPhotoLocation } from "../src/photo-location";
import { TestStore } from "./helpers";

const project = () => new Projects(new TestStore(), "family");
const index = { "index.html": "<h1>Party at ours</h1>" };

function photo(format: string, little: boolean) {
  const tiff = new Uint8Array(104),
    t = new DataView(tiff.buffer);
  const u16 = (at: number, n: number) => t.setUint16(at, n, little);
  const u32 = (at: number, n: number) => t.setUint32(at, n, little);
  u16(0, little ? 0x4949 : 0x4d4d);
  u16(2, 42);
  u32(4, 8);
  u16(8, 1);
  u16(10, 0x8825);
  u16(12, 4);
  u32(14, 1);
  u32(18, 26);
  u16(26, 2);
  for (const [offset, tag, location] of [
    [28, 2, 56],
    [40, 4, 80],
  ]) {
    u16(offset, tag);
    u16(offset + 2, 5);
    u32(offset + 4, 3);
    u32(offset + 8, location);
    for (let n = 0; n < 3; n++) {
      u32(location + n * 8, 12 + n);
      u32(location + n * 8 + 4, 1);
    }
  }
  if (format === "png")
    return new Uint8Array([
      137,
      80,
      78,
      71,
      13,
      10,
      26,
      10,
      0,
      0,
      0,
      104,
      101,
      88,
      73,
      102,
      ...tiff,
      0,
      0,
      0,
      0,
    ]);
  if (format === "webp")
    return new Uint8Array([
      82,
      73,
      70,
      70,
      116,
      0,
      0,
      0,
      87,
      69,
      66,
      80,
      69,
      88,
      73,
      70,
      104,
      0,
      0,
      0,
      ...tiff,
    ]);
  return new Uint8Array([
    255,
    216,
    255,
    225,
    0,
    112,
    69,
    120,
    105,
    102,
    0,
    0,
    ...tiff,
    255,
    217,
  ]);
}

test("an actual pair of EXIF coordinates is required, in either byte order", () => {
  for (const format of ["jpg", "png", "webp"])
    for (const little of [true, false]) {
      const bytes = photo(format, little);
      assert.equal(hasPhotoLocation(bytes), true, format);
      for (let n = 0; n < bytes.length - 8; n++)
        assert.equal(hasPhotoLocation(bytes.slice(0, n)), false);
      const bad = bytes.slice();
      bad.fill(0, bad.length - 12, bad.length);
      assert.equal(hasPhotoLocation(bad), false);
    }
  const empty = photo("jpg", true);
  for (let offset = 68; offset < 116; offset += 8)
    empty.fill(0, offset, offset + 4);
  assert.equal(hasPhotoLocation(empty), false);
  const orientation = photo("jpg", true);
  orientation[22] = 0x12;
  orientation[23] = 0x01;
  assert.equal(hasPhotoLocation(orientation), false);
  assert.equal(
    hasPhotoLocation(new TextEncoder().encode("GPSLatitude GPSLongitude")),
    false,
  );
});

test("private drafts carry location warnings through unrelated edits and clear on repair", async () => {
  const projects = project(),
    original = photo("jpg", true);
  const draft = await projects.stage(
    { name: "party", base_revision: null, files: index },
    new Map([["garden.jpg", original]]),
  );
  assert.equal(draft.warnings.length, 1);
  assert.match(draft.warnings[0], /garden.jpg.*location/);
  assert.doesNotMatch(draft.warnings[0], /12|13|14/);
  assert.deepEqual(projects.bytes(draft.files["garden.jpg"]), original);
  const next = await projects.stage({
    project: draft.project,
    candidate: draft.id,
    base_revision: null,
    files: { "style.css": "body{}" },
  });
  assert.deepEqual(next.warnings, draft.warnings);
  assert.throws(() => projects.publish(next.id, null), /private/);
  const clean = await projects.stage({
    project: draft.project,
    candidate: next.id,
    base_revision: null,
    deletes: ["garden.jpg"],
  });
  assert.deepEqual(clean.warnings, []);
  assert.equal(projects.publish(clean.id, null).state, "staged");
});

test("public browser keys, contact details, identifiers and documentation do not prompt", async () => {
  const projects = project();
  const r = await projects.stage({
    name: "invitation",
    base_revision: null,
    files: {
      "index.html":
        "<p>RSVP at family@example.org or +1 212 555 0188. Bring the rest unchanged.</p>",
      "sample.txt":
        "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----",
      "app.js":
        'const apiKey="pk_live_' +
        "a".repeat(32) +
        '", token="sk_test_' +
        "b".repeat(32) +
        '", invite="' +
        crypto.randomUUID() +
        '";',
      "map.json": JSON.stringify({
        lat: 40.123,
        lng: -71.456,
        password: "party",
        key: "abcd".repeat(24),
      }),
    },
  });
  assert.deepEqual(r.warnings, []);
});

test("distinctive private formats stay private and diagnostics never quote their values", async () => {
  for (const value of [
    "gh" + "p_" + "ABc012".repeat(6),
    "sk_" + "live_" + "aB1234".repeat(4),
    "sk-" + "proj-" + "tE5t_".repeat(14),
    [
      "-----BEGIN " + "PRIVATE KEY-----",
      "YWJj".repeat(35),
      "-----END " + "PRIVATE KEY-----",
    ].join("\n"),
  ]) {
    const projects = project();
    const input = {
      base_revision: null,
      files: { ...index, "config.txt": value },
    };
    const result = await projects.combined(
      input,
      "review-" + crypto.randomUUID(),
    );
    assert.ok("candidate" in result);
    assert.equal(result.review_required, true);
    assert.match(
      result.candidate.warnings.join(" "),
      /config.txt.*private key/,
    );
    assert.equal(JSON.stringify(result).includes(value.slice(0, 18)), false);
    assert.equal(projects.active(result.candidate.project), undefined);
    assert.throws(() => projects.publish(result.candidate.id, null), /private/);
  }
});

test("an acknowledged unchanged photo stays quiet, replacing it with a geotagged photo warns again", async () => {
  const projects = project();
  const original = await projects.stage(
    { name: "photos", base_revision: null, files: index },
    new Map([["one.jpg", photo("jpg", true)]]),
  );
  const op = projects.publish(original.id, null, true);
  projects.store.put("operation:" + op.id, { ...op, state: "published" });
  const p = projects.project(original.project);
  projects.store.put("project:" + p.id, {
    ...p,
    head: original.id,
    live: original.id,
    history: [original.id],
  });
  const edit = {
    project: p.id,
    base_revision: original.id,
    files: { "index.html": "Party tomorrow" },
  };
  assert.deepEqual((await projects.stage(edit)).warnings, []);
  assert.equal(
    (await projects.stage(edit, new Map([["one.jpg", photo("jpg", false)]])))
      .warnings.length,
    1,
  );
});

test("a second staged edit cannot hide an incomplete rewrite", async () => {
  const projects = project();
  const first = await projects.stage({
    name: "example",
    base_revision: null,
    files: { "index.html": "<p>Party</p>".repeat(150) },
  });
  const p = projects.project(first.project);
  projects.store.put("project:" + p.id, {
    ...p,
    head: first.id,
    live: first.id,
    history: [first.id],
  });
  const draft = await projects.stage({
    project: p.id,
    base_revision: first.id,
    files: { "index.html": "<!-- rest unchanged -->" },
  });
  const next = await projects.stage({
    project: p.id,
    base_revision: first.id,
    candidate: draft.id,
    files: { "app.js": "let name='Party'" },
  });
  assert.equal(next.warnings.length, 2);
  assert.throws(() => projects.publish(next.id, first.id), /private/);
});

test("one location decision covers an album", async () => {
  const r = await project().stage(
    { name: "album", base_revision: null, files: index },
    new Map(
      Array.from({ length: 7 }, (_, i) => [i + ".jpg", photo("jpg", true)]),
    ),
  );
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /4 more/);
});
