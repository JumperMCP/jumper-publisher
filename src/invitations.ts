import { Projects } from "./projects";
import { randomToken } from "./security";
import { canonical, requireThat, sha256, type Project } from "./types";
import { passages, replacePassages, type Edit } from "./help-text";

const day = 86400000;
export interface Invitation {
  id: string;
  project: string;
  base: string;
  path: string;
  url: string;
  name: string;
  note: string;
  epoch: string;
  expires: number;
  state: "sent" | "waiting" | "allowed" | "editing" | "review";
  visual?: boolean;
  secret?: string;
  phrase?: string;
  session?: string;
  csrf?: string;
  edits: Edit[];
  digest?: string;
  submitted?: number;
  feedback?:
    | { answer: "looks_good" }
    | { answer: "needs_work"; comment: string; passage?: string };
}
const key = (id: string) => "invite:" + id;
export class Invitations {
  constructor(
    readonly projects: Projects,
    private epoch: () => string | undefined,
    readonly now = Date.now,
  ) {}
  get store() {
    return this.projects.store;
  }
  log(i: Invitation, action: string, actor: string, revision?: string) {
    this.store.put("help-event:" + crypto.randomUUID(), {
      id: i.id,
      project: i.project,
      at: this.now(),
      action,
      actor,
      revision,
    });
  }
  limit(bucket: string, max: number) {
    const k = "help-limit:" + bucket;
    let v = this.store.get<{ until: number; n: number }>(k);
    if (!v || v.until <= this.now()) v = { until: this.now() + 60000, n: 0 };
    requireThat(
      ++v.n <= max,
      "slow_down",
      "Please wait a minute and try again.",
      429,
    );
    this.store.put(k, v);
  }
  all() {
    return this.store.list<Invitation>("invite:").map(([, i]) => i);
  }
  current(i: Invitation) {
    const p = this.store.get<Project>("project:" + i.project);
    return (
      !!p &&
      i.epoch === this.epoch() &&
      i.expires > this.now() &&
      p.live === i.base &&
      p.head === i.base
    );
  }
  get(id: string) {
    const i = this.store.get<Invitation>(key(id));
    requireThat(
      i && this.current(i),
      "closed",
      "This invitation has ended or the page changed. Ask for a fresh invitation.",
      403,
    );
    return i;
  }
  close(i: Invitation, reason: string, revision?: string) {
    this.store.delete(key(i.id));
    if (i.state === "editing") this.store.put("help-revoke:" + i.id, true);
    this.log(
      i,
      reason,
      reason === "expired or site changed" ? "publisher" : "owner",
      revision,
    );
  }
  collect() {
    for (const i of this.all())
      if (!this.current(i)) this.close(i, "expired or site changed");
    for (const [k, v] of this.store.list<{ expires: number }>("help-consent:"))
      if (v.expires <= this.now()) this.store.delete(k);
    for (const [k, v] of this.store.list<{ at: number }>("help-event:"))
      if (v.at + 30 * day <= this.now()) this.store.delete(k);
  }
  pages(project: string) {
    const p = this.projects.project(project);
    requireThat(
      p.live && p.head === p.live && !this.projects.active(p.id),
      "unavailable",
      "Choose an online site once publishing finishes.",
      409,
    );
    return Object.entries(this.projects.revision(p.live, p.id).files)
      .filter(([path]) => path.endsWith(".html"))
      .map(([path]) => path)
      .sort((a, b) => Number(b === "index.html") - Number(a === "index.html"));
  }
  source(i: Pick<Invitation, "base" | "project" | "path">) {
    const f = this.projects.revision(i.base, i.project).files[i.path];
    requireThat(
      f && f.size <= 131072,
      "unsupported",
      "Choose a small HTML page.",
    );
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      this.projects.bytes(f),
    );
  }
  reviewSource(i: Pick<Invitation, "base" | "project" | "path">) {
    const f = this.projects.revision(i.base, i.project).files[i.path];
    if (!f || f.size > 131072) return "";
    try {
      return this.source(i);
    } catch (error) {
      if (error instanceof TypeError) return "";
      throw error;
    }
  }
  text(i: Invitation) {
    const parts = passages(this.reviewSource(i));
    const counts = new Map<string, number>();
    for (const part of parts)
      counts.set(part.text, (counts.get(part.text) ?? 0) + 1);
    const seen = new Map<string, number>();
    return parts.map(({ id, text }) => {
      const total = counts.get(text)!;
      const index = (seen.get(text) ?? 0) + 1;
      seen.set(text, index);
      return {
        id,
        text,
        ...(total > 1 ? { occurrence: index + " of " + total } : {}),
      };
    });
  }
  async create(
    project: string,
    base: string,
    path: string,
    name: string,
    note: string,
    visual = false,
  ) {
    this.collect();
    requireThat(
      this.store.get("help-enabled") !== false,
      "disabled",
      "Turn on invitations in Settings.",
      403,
    );
    this.limit("create", 10);
    const p = this.projects.project(project),
      epoch = this.epoch();
    requireThat(
      epoch &&
        p.id === project &&
        p.live === base &&
        this.pages(project).includes(path),
      "changed",
      "Choose the current page.",
      409,
    );
    requireThat(
      !this.all().some((i) => i.project === project),
      "busy",
      "Finish or cancel the existing invitation first.",
      409,
    );
    requireThat(
      name.trim() && name.length <= 60 && note.length <= 300,
      "name",
      "Add a short name and a request of up to 300 characters.",
    );
    const token = randomToken();
    const i: Invitation = {
      id: crypto.randomUUID(),
      epoch,
      project,
      base,
      path,
      visual,
      name: name.trim(),
      note: note.trim(),
      url: new URL(
        path.split("/").map(encodeURIComponent).join("/"),
        this.projects.url(p),
      ).href,
      state: "sent",
      expires: this.now() + day,
      secret: await sha256(token),
      edits: [],
    };
    requireThat(
      visual || this.text(i).length,
      "unsupported",
      "This page needs a different kind of edit. Choose a page with plain paragraphs or headings.",
    );
    this.store.put(key(i.id), i);
    this.log(i, "invited", "owner");
    this.store.put("help-enabled", true);
    return { invite: i, token };
  }
  async claim(id: string, secret: string) {
    this.limit("claim", 30);
    const hash = await sha256(secret),
      token = randomToken(),
      session = await sha256(token);
    const i = this.get(id);
    requireThat(
      i.state === "sent" && i.secret === hash,
      "invalid",
      "Ask for a fresh invitation.",
      403,
    );
    delete i.secret;
    const words = [
      "apple",
      "bear",
      "cloud",
      "daisy",
      "fish",
      "goat",
      "house",
      "kite",
      "leaf",
      "moon",
      "ocean",
      "pear",
      "river",
      "star",
      "tree",
      "wave",
    ];
    const [a, b, c, d] = crypto.getRandomValues(new Uint8Array(4));
    i.phrase =
      words[a % 16] +
      " " +
      words[b % 16] +
      " " +
      String(c * 256 + d).padStart(5, "0");
    i.state = "waiting";
    i.expires = this.now() + 900000;
    i.session = session;
    i.csrf = randomToken();
    this.store.put(key(id), i);
    this.log(i, "claimed", id);
    return token;
  }
  allow(id: string, phrase: string) {
    this.limit("allow", 12);
    const i = this.get(id);
    requireThat(
      i.state === "waiting" && phrase === i.phrase,
      "changed",
      "Check the current pairing phrase.",
      409,
    );
    i.state = "allowed";
    this.store.put(key(id), i);
    this.log(i, "confirmed", "owner");
  }
  async session(token: string) {
    const hash = await sha256(token);
    const i = this.all().find((x) => x.session === hash);
    requireThat(
      i,
      "pair",
      "Open this in the browser where you accepted the invitation.",
      403,
    );
    return this.get(i.id);
  }
  async rotate(token: string) {
    const next = randomToken(),
      hash = await sha256(next),
      i = await this.session(token);
    requireThat(i.state === "allowed", "waiting", "Waiting for the owner.");
    i.state = "editing";
    i.session = hash;
    i.csrf = randomToken();
    i.expires = this.now() + 7 * day;
    delete i.phrase;
    this.store.put(key(i.id), i);
    return next;
  }
  editing(id: string) {
    const i = this.get(id);
    requireThat(
      i.state === "editing",
      "closed",
      "This editing session has ended.",
      403,
    );
    return i;
  }
  async propose(id: string, edits: Edit[], expected: string) {
    const i = this.editing(id);
    requireThat(
      (i.digest ?? "") === expected,
      "conflict",
      "A newer suggestion exists. Read it again.",
      409,
    );
    edits = edits.map(({ id, text }) => ({ id, text: text.trim() }));
    const html = replacePassages(this.source(i), edits);
    i.digest = await sha256(
      canonical({ id, base: i.base, path: i.path, html, edits }),
    );
    i.edits = edits;
    requireThat(
      (this.editing(id).digest ?? "") === expected,
      "conflict",
      "Review the latest suggestion.",
      409,
    );
    this.store.put(key(id), i);
    return i;
  }
  submit(id: string, digest: string) {
    const i = this.editing(id);
    requireThat(
      i.digest && i.digest === digest,
      "conflict",
      "Review the latest suggestion.",
      409,
    );
    this.finish(i);
  }
  respond(id: string, answer: string, comment = "", passage = "") {
    const i = this.editing(id);
    requireThat(
      !i.digest && !i.edits.length,
      "conflict",
      "You already have changes. Review those first.",
      409,
    );
    comment = comment.trim();
    if (answer === "looks_good") {
      requireThat(!comment && !passage, "feedback", "Send your note instead.");
      i.feedback = { answer };
    } else {
      requireThat(
        answer === "needs_work" &&
          comment &&
          comment.length <= 1000 &&
          !/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(
            comment,
          ),
        "feedback",
        "Write a short note of up to 1,000 characters.",
      );
      requireThat(
        !passage || this.text(i).some((x) => x.id === passage),
        "passage",
        "Choose text from this page.",
      );
      i.feedback = { answer, comment, ...(passage ? { passage } : {}) };
    }
    this.finish(i);
  }
  // Only the authenticated owner can read a reply. Drafts stay in the paired browser workflow.
  readFeedback(project: string) {
    const i = this.all().find((x) => x.project === project && this.current(x));
    if (!i) return { status: "none" };
    if (i.state !== "review")
      return { status: "waiting", helper: i.name, path: i.path };
    if (!i.feedback)
      return { status: "changes_for_review", helper: i.name, path: i.path };
    const passage =
      i.feedback.answer === "needs_work" ? i.feedback.passage : undefined;
    return {
      status: i.feedback.answer,
      project,
      base_revision: i.base,
      path: i.path,
      url: i.url,
      helper: i.name,
      request: i.note,
      submitted_at: new Date(i.submitted!).toISOString(),
      ...(i.feedback.answer === "needs_work"
        ? { comment: i.feedback.comment }
        : {}),
      ...(passage
        ? { passage: this.text(i).find((x) => x.id === passage) }
        : {}),
    };
  }
  private finish(i: Invitation) {
    i.state = "review";
    i.submitted = this.now();
    delete i.session;
    delete i.csrf;
    this.store.put(key(i.id), i);
    this.store.put("help-revoke:" + i.id, true);
    this.log(i, i.feedback ? "feedback" : "submitted", i.id);
  }
  async publish(id: string, digest: string) {
    const i = this.get(id);
    requireThat(
      i.state === "review" && !i.feedback && i.digest && digest === i.digest,
      "conflict",
      "Review the latest suggestion.",
      409,
    );
    const html = replacePassages(this.source(i), i.edits);
    requireThat(
      (await sha256(
        canonical({ id, base: i.base, path: i.path, html, edits: i.edits }),
      )) === digest,
      "conflict",
      "The suggestion changed.",
      409,
    );
    requireThat(
      !this.projects.active(i.project),
      "busy",
      "Wait until the current change finishes.",
      409,
    );
    const r = await this.projects.stage({
      project: i.project,
      base_revision: i.base,
      files: { [i.path]: html },
    });
    return this.store.transaction(() => {
      const current = this.get(id);
      requireThat(
        current.state === "review" && current.digest === digest,
        "conflict",
        "Review the latest suggestion.",
        409,
      );
      const op = this.projects.publish(r.id, i.base);
      this.close(i, "approved", op.revision);
      return op;
    });
  }
}
