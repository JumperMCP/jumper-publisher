import { publisherOrigin as peerPattern } from "./continuation";
import { z } from "zod";
import { Projects } from "./projects";
import { readBounded, safePath, servingSettings } from "./files";
import { randomToken } from "./security";
import { passages, replacePassages, type Edit } from "./help-text";
import {
  canonical,
  decoder,
  encoder,
  LIMITS,
  MiB,
  Problem,
  requireThat,
  sha256,
  type Project,
  type Operation,
} from "./types";

// One current public snapshot. The wire format is a length-prefixed manifest
// followed by the exact file bytes in manifest order. Never deserialize a Project.
const cap = 8 * MiB,
  headerLimit = 128 * 1024,
  week = 7 * 86400000;
const hex = z.string().regex(/^[a-f0-9]{64}$/);
const manifest = z
  .object({
    name: z.string().min(1).max(120),
    base: z.string().uuid(),
    spa: z.boolean(),
    files: z
      .array(
        z
          .object({
            path: z.string().max(240),
            size: z.number().int().min(0).max(cap),
            hash: hex,
          })
          .strict(),
      )
      .min(1)
      .max(LIMITS.files),
  })
  .strict();
type Manifest = z.infer<typeof manifest>;
const claim = z
  .object({ destination: z.string().regex(peerPattern), key: hex, digest: hex })
  .strict();
type Out = {
  id: string;
  project: string;
  base: string;
  digest: string;
  epoch: string;
  expires: number;
  secret?: string;
  destination?: string;
  key?: string;
  code?: string;
  opened?: boolean;
  delivered?: boolean;
  live?: string;
};
type Incoming = {
  id: string;
  source: string;
  epoch: string;
  expires: number;
  digest: string;
  keyHash: string;
  pairingKey?: string;
  code: string;
  edit?: Edit;
  project?: string;
};
const out = (id: string) => "give:" + id;
const inbox = (id: string) => "accept:" + id;
const deny = (ok: unknown): void =>
  requireThat(
    ok,
    "handover_closed",
    "This link has ended or the source changed. Ask for a new link.",
    403,
  );
function size(m: Manifest) {
  const n = m.files.reduce((sum, f) => sum + f.size, 0);
  requireThat(
    n <= cap,
    "size",
    "Handovers currently support sites up to 8 MiB.",
  );
  return n;
}
function unpack(bytes: Uint8Array) {
  requireThat(bytes.length >= 4, "packet", "The copy is incomplete.");
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0);
  requireThat(
    len <= headerLimit && len + 4 <= bytes.length,
    "packet",
    "Check the file list.",
  );
  const parsed = manifest.safeParse(
    JSON.parse(decoder.decode(bytes.subarray(4, 4 + len))),
  );
  requireThat(parsed.success, "packet", "Check the file list.");
  return { m: parsed.data, offset: 4 + len };
}
export class Handovers {
  constructor(
    readonly projects: Projects,
    readonly origin: string,
    private epoch: () => string | undefined,
    private send: typeof fetch = (url, init) => fetch(url, init),
    private now = Date.now,
  ) {}
  get store() {
    return this.projects.store;
  }
  private owner() {
    const epoch = this.epoch();
    requireThat(epoch, "owner", "Set up Publisher first.", 403);
    return epoch;
  }
  private peer(origin: string) {
    requireThat(
      peerPattern.test(origin) &&
        origin !== this.origin &&
        new URL(origin).origin === origin,
      "address",
      "Use a different Publisher’s workers.dev address.",
    );
  }
  describe(project: string, base: string) {
    const p = this.projects.project(project);
    requireThat(
      p.id === project &&
        p.head === base &&
        p.live === base &&
        !this.projects.active(project),
      "changed",
      "Choose a live site once publishing finishes.",
      409,
    );
    requireThat(
      !("expires_at" in p && p.expires_at),
      "restricted",
      "Review the scheduled end date before handing this site over.",
    );
    requireThat(
      !p.readers,
      "restricted",
      "Only people on a list can open this website. Its copy would not keep that list, so let everyone open it before handing it over.",
    );
    const r = this.projects.revision(base, p.id);
    const m: Manifest = {
      name: p.name,
      base,
      spa: r.settings.not_found_handling === "single-page-application",
      files: Object.entries(r.files).map(([path, f]) => ({
        path,
        size: f.size,
        hash: f.hash,
      })),
    };
    size(m);
    requireThat(
      canonical(
        servingSettings(
          r.files,
          (path) => decoder.decode(this.projects.bytes(r.files[path])),
          m.spa,
        ),
      ) === canonical(r.settings),
      "settings",
      "Review the serving rules before handing over.",
    );
    return m;
  }
  collect() {
    for (const prefix of ["give:", "accept:"])
      for (const [k, row] of this.store.list<Out | Incoming>(prefix)) {
        if (
          row.expires <= this.now() ||
          row.epoch !== this.epoch() ||
          (row.project && !this.store.get("project:" + row.project))
        ) {
          this.store.delete(k);
          continue;
        }
        if ("base" in row && !row.delivered) {
          const p = this.store.get<Project>("project:" + row.project);
          if (p?.live !== row.base || p.head !== row.base) this.store.delete(k);
        }
      }
  }
  outgoing() {
    this.collect();
    return this.store.list<Out>("give:").map(([, o]) => o);
  }
  incoming() {
    this.collect();
    return this.store.list<Incoming>("accept:").map(([, o]) => o);
  }
  get(id: string) {
    this.collect();
    const o = this.store.get<Out>(out(id));
    deny(o);
    return o!;
  }
  async start(project: string, base: string) {
    const m = this.describe(project, base);
    requireThat(
      !this.outgoing().some((x) => x.project === project),
      "busy",
      "Close the previous handover first.",
    );
    requireThat(
      peerPattern.test(this.origin),
      "address",
      "Handovers need an installer-issued workers.dev address.",
    );
    const secret = randomToken();
    const o: Out = {
      id: crypto.randomUUID(),
      project,
      base,
      digest: await sha256(canonical(m)),
      secret: await sha256(secret),
      epoch: this.owner(),
      expires: this.now() + week,
    };
    this.store.put(out(o.id), o);
    return { o, link: this.origin + "/take?id=" + o.id + "#" + secret };
  }
  cancel(id: string) {
    this.get(id);
    this.store.delete(out(id));
  }
  decline(id: string) {
    this.store.delete(inbox(id));
  }
  async inspect(id: string, token: string) {
    const o = this.get(id);
    deny(o.secret && !o.destination && (await sha256(token)) === o.secret);
    // Re-read after hashing so an intervening cancellation or claim wins.
    const current = this.get(id);
    deny(current.secret === o.secret && !current.destination);
    if (!current.opened) this.store.put(out(id), { ...current, opened: true });
    const m = this.describe(o.project, o.base);
    const f = this.projects.revision(o.base, o.project).files["index.html"];
    const parts =
      f.size <= 131072
        ? passages(decoder.decode(this.projects.bytes(f))).map(
            ({ id, text }) => ({ id, text }),
          )
        : [];
    return {
      name: m.name,
      url: this.projects.url(this.projects.project(o.project)),
      parts,
      digest: o.digest,
      count: m.files.length,
    };
  }
  private async post(
    origin: string,
    action: string,
    id: string,
    token: string,
    body: Uint8Array,
  ) {
    this.peer(origin);
    try {
      const r = await this.send(origin + "/bridge/" + action + "/" + id, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/octet-stream",
        },
        body: body as BodyInit,
      });
      if (r.ok)
        return JSON.parse(decoder.decode(await readBounded(r.body, 4096)));
    } catch {
      /* Only show a local error. Peer response bodies can contain private data. */
    }
    throw new Problem(
      "delivery",
      "Couldn’t confirm delivery. Check both Publishers are up to date and try again.",
      409,
    );
  }
  async accept(
    source: string,
    id: string,
    secret: string,
    digest: string,
    edit?: Edit,
  ) {
    this.peer(source);
    requireThat(
      peerPattern.test(this.origin),
      "address",
      "Handovers need an installer-issued workers.dev address.",
    );
    requireThat(
      z.string().uuid().safeParse(id).success &&
        hex.safeParse(secret).success &&
        hex.safeParse(digest).success,
      "ticket",
      "Open the original handover link.",
    );
    if (edit)
      requireThat(
        /^t[0-9]{1,2}$/.test(edit.id) &&
          edit.text.trim() &&
          edit.text.length <= 2000 &&
          !/[<>\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]|\{\{|\$\{/.test(
            edit.text,
          ),
        "edit",
        "Use plain wording for your change.",
      );
    const previous = this.incoming();
    const repeat = previous.find((x) => x.id === id);
    if (repeat) {
      deny(repeat.source === source && repeat.digest === digest);
      if (!repeat.pairingKey) return repeat;
    }
    requireThat(
      repeat || previous.length < LIMITS.projects,
      "capacity",
      "Finish a handover first.",
    );
    requireThat(
      this.projects.list().projects.length < LIMITS.projects,
      "capacity",
      "Make room for another site before accepting.",
    );
    const key = repeat?.pairingKey ?? randomToken(),
      code = (await sha256(key)).slice(0, 8).toUpperCase();
    const record: Incoming = {
      id,
      source,
      epoch: this.owner(),
      expires: this.now() + week,
      keyHash: await sha256(key),
      pairingKey: key,
      digest,
      code,
      edit,
    };
    // Persist before calling the sender so a lost response can be retried
    // only with this exact destination and receive capability.
    this.store.put(inbox(id), record);
    const result = await this.post(
      source,
      "claim",
      id,
      secret,
      encoder.encode(JSON.stringify({ destination: this.origin, key, digest })),
    );
    deny(result?.paired === true);
    delete record.pairingKey;
    this.store.put(inbox(id), record);
    return record;
  }
  async deliver(id: string, code: string) {
    const o = this.get(id);
    deny(!o.delivered && o.destination && o.key && o.code === code);
    const m = this.describe(o.project, o.base);
    deny((await sha256(canonical(m))) === o.digest);
    const h = encoder.encode(JSON.stringify(m));
    requireThat(h.length <= headerLimit, "size", "The file list is too large.");
    const bytes = new Uint8Array(4 + h.length + size(m));
    new DataView(bytes.buffer).setUint32(0, h.length);
    bytes.set(h, 4);
    let pos = 4 + h.length;
    const r = this.projects.revision(o.base, o.project);
    for (const file of m.files) {
      bytes.set(this.projects.bytes(r.files[file.path]), pos);
      pos += file.size;
    }
    const receipt = await this.post(
      o.destination!,
      "deliver",
      id,
      o.key!,
      bytes,
    );
    deny(receipt?.received === o.digest);
    o.delivered = true;
    delete o.secret;
    this.store.put(out(id), o);
  }
  async check(id: string) {
    const o = this.get(id);
    deny(o.delivered && o.key && o.destination);
    const result = await this.post(
      o.destination!,
      "status",
      id,
      o.key!,
      new Uint8Array(),
    );
    const address = result?.live;
    if (
      typeof address === "string" &&
      /^https:\/\/[a-z0-9-]{2,48}\.[a-z0-9-]+\.workers\.dev$/.test(address) &&
      new URL(address).host.split(".").slice(1).join(".") ===
        new URL(o.destination!).host.split(".").slice(1).join(".")
    )
      o.live = address;
    else delete o.live;
    this.store.put(out(id), o);
  }
  // A peer gets only three narrow operations. Serialized with owner changes by Publisher.
  async bridge(request: Request, action: string, id: string) {
    const bearer = request.headers
      .get("authorization")
      ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    deny(request.method === "POST" && bearer);
    const hash = await sha256(bearer!);
    const json = (value: unknown) =>
      Response.json(value, { headers: { "Cache-Control": "no-store" } });
    if (action === "claim") {
      const o = this.get(id);
      deny(o.secret && hash === o.secret);
      const c = claim.safeParse(
        JSON.parse(decoder.decode(await readBounded(request.body, 2048))),
      );
      requireThat(c.success, "claim", "Check the receiving Publisher.");
      const { key, destination, digest } = c.data;
      this.peer(destination);
      deny(digest === o.digest);
      if (o.destination) {
        deny(!o.delivered && o.destination === destination && o.key === key);
        return json({ paired: true });
      }
      this.store.put(out(id), {
        ...o,
        key,
        destination,
        code: (await sha256(key)).slice(0, 8).toUpperCase(),
      });
      return json({ paired: true });
    }
    this.collect();
    const rec = this.store.get<Incoming>(inbox(id));
    requireThat(
      rec && !rec.pairingKey && rec.keyHash === hash,
      "closed",
      "This handover has ended.",
      403,
    );
    if (action === "status") {
      const p =
        rec.project && this.store.get<Project>("project:" + rec.project);
      const verified =
        p &&
        p.live &&
        this.store
          .list<Operation>("operation:")
          .some(
            ([, op]) =>
              op.project === p.id &&
              op.revision === p.live &&
              op.state === "published" &&
              op.reachable,
          );
      return json({ live: p && verified ? this.projects.url(p) : null });
    }
    deny(action === "deliver");
    if (!rec.project) {
      const bytes = await readBounded(request.body, cap + headerLimit + 4);
      const { m, offset } = unpack(bytes);
      deny(
        (await sha256(canonical(m))) === rec.digest &&
          offset + size(m) === bytes.length,
      );
      const files = new Map<string, Uint8Array>();
      let at = offset;
      for (const f of m.files) {
        const path = safePath(f.path),
          chunk = bytes.subarray(at, at + f.size);
        deny(
          path === f.path &&
            !files.has(path) &&
            (await sha256(chunk)) === f.hash,
        );
        files.set(path, chunk);
        at += f.size;
      }
      if (rec.edit) {
        const page = files.get("index.html");
        requireThat(
          page && page.length <= 131072,
          "edit",
          "Check the start page.",
        );
        files.set(
          "index.html",
          encoder.encode(
            replacePassages(
              new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
                page,
              ),
              [rec.edit],
            ),
          ),
        );
      }
      deny(rec.expires > this.now() && rec.epoch === this.epoch());
      const rev = await this.projects.stage(
        {
          name: m.name,
          hostname: "site-" + randomToken().slice(0, 12),
          base_revision: null,
          spa: m.spa,
        },
        files,
      );
      deny(rec.expires > this.now() && rec.epoch === this.epoch());
      this.store.transaction(() => {
        const p = this.projects.project(rev.project);
        p.head = rev.id;
        p.received = true;
        this.store.put("project:" + p.id, p);
        rec.project = p.id;
        delete rec.edit;
        this.store.put(inbox(id), rec);
      });
    }
    return json({ received: rec.digest });
  }
}
