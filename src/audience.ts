import {
  Problem,
  canonical,
  requireThat,
  type Operation,
  type Project,
  type Store,
} from "./types";

// Private websites: Cloudflare Access asks every visitor of one Worker for a code that it
// emails only to the people on the owner's list. Publisher never sees the code or a visitor.

/** Cloudflare's free Zero Trust plan covers this many people per account. */
export const MAX_READERS = 50;

/** Accepts what people paste: lines, commas, or "Robin <robin@example.org>". */
export function readerList(input: string | string[]) {
  const parts = (Array.isArray(input) ? input : [input])
    .flatMap((text) => text.split(/[,;\n\r]+/))
    .flatMap((part) => part.match(/<([^<>]*)>/)?.[1] ?? part.split(/\s+/))
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const readers = [...new Set(parts)].sort();
  const wrong = readers.find(
    (email) =>
      email.length > 254 ||
      !/^[^\s@<>"'()*\\]+@[^\s@<>"'()*\\]+\.[^\s@<>"'()*\\.]{2,}$/.test(email),
  );
  requireThat(
    !wrong,
    "invalid_email",
    `“${wrong?.slice(0, 80)}” is not an email address. Nothing was changed.`,
  );
  requireThat(
    readers.length > 0,
    "no_readers",
    "Add at least one email address. Nothing was changed.",
  );
  requireThat(
    readers.length <= MAX_READERS,
    "too_many_readers",
    `A private website can have up to ${MAX_READERS} people. Nothing was changed.`,
  );
  return readers;
}

/** True while Publisher still has to look at the public address after a change. */
export const checking = (op: Operation) =>
  op.state === "published" &&
  op.reachable === false &&
  // A private website stays on the list until it is confirmed closed or taken offline.
  (!!op.guard || op.attempts < 5);

interface App {
  id: string;
  name?: string;
  destinations?: { type?: string; worker_id?: string }[];
  policies?: {
    decision?: string;
    include?: { email?: { email?: string } }[];
  }[];
}
interface Saved {
  name: string;
  worker: string;
  app?: string;
  /** Sign-in address of the account, e.g. team.cloudflareaccess.com. */
  domain?: string;
  /** Somebody was removed and may still be signed in. */
  revoke?: boolean;
}
type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;

// The people an app lets in, or undefined if it holds any rule Publisher did not write.
function allowed(app: App) {
  const rules = (app.policies ?? []).flatMap((policy) =>
    policy.decision === "allow" ? (policy.include ?? [undefined]) : [undefined],
  );
  const emails = rules.map((rule) =>
    rule && Object.keys(rule).length === 1
      ? rule.email?.email?.toLowerCase()
      : undefined,
  );
  return emails.every((email) => email !== undefined)
    ? (emails as string[]).sort()
    : undefined;
}
const missing = (error: unknown) =>
  error instanceof Problem && error.code === "cloudflare_not_found";

export class Access {
  constructor(
    private api: Api,
    private store: Store,
  ) {}
  /** Fails with access_permission or access_disabled when the owner has to set something up. */
  async domain() {
    const disabled = () =>
      new Problem(
        "access_disabled",
        "Cloudflare’s sign-in (Zero Trust) is not turned on in this account yet.",
        409,
      );
    let organization: { auth_domain?: string } | null;
    try {
      organization = await this.api<{ auth_domain?: string } | null>(
        "/access/organizations",
      );
    } catch (error) {
      throw missing(error) ? disabled() : error;
    }
    if (!organization?.auth_domain) throw disabled();
    return organization.auth_domain.toLowerCase();
  }
  /** Checks before anything changes that the key and the account can do this. */
  async ready() {
    await this.domain();
    await this.api("/access/apps?page=1&per_page=1");
  }
  // New accounts only offer a Cloudflare login, which a website's visitors rarely have.
  private async emailCode() {
    const providers = await this.api<{ id: string; type: string }[]>(
      "/access/identity_providers?per_page=100",
    );
    const found =
      providers.find((p) => p.type === "onetimepin") ??
      (await this.api<{ id: string }>("/access/identity_providers", "POST", {
        name: "Code by email",
        type: "onetimepin",
        config: {},
      }));
    return found.id;
  }
  private async find(worker: string, saved: Saved | undefined) {
    if (saved?.app) {
      try {
        return await this.api<App>("/access/apps/" + saved.app);
      } catch (error) {
        if (!missing(error)) throw error;
      }
    }
    for (let page = 1; page <= 100; page++) {
      const apps = await this.api<App[]>(
        `/access/apps?page=${page}&per_page=100`,
      );
      const match = apps.find((app) =>
        app.destinations?.some(
          (d) => d.type === "worker" && d.worker_id === worker,
        ),
      );
      if (match) {
        // Only an app Publisher tried to create itself may be taken over after a lost reply.
        requireThat(
          saved && match.name === saved.name,
          "access_conflict",
          "This website already has a sign-in that was set up in Cloudflare. Remove it there first. Publisher did not touch it.",
          409,
        );
        return this.api<App>("/access/apps/" + match.id);
      }
      if (apps.length < 100) break;
    }
    return undefined;
  }
  async protect(project: Project, readers: string[], worker: string) {
    const key = "access:" + project.id;
    const domain = await this.domain();
    let saved = this.store.get<Saved>(key);
    let app = await this.find(worker, saved);
    const before = app && allowed(app);
    const covers = app?.destinations?.some(
      (d) => d.type === "worker" && d.worker_id === worker,
    );
    if (!app || !covers || canonical(before) !== canonical(readers)) {
      const body = {
        type: "self_hosted",
        // Visitors see this name on the sign-in page.
        name: project.name,
        destinations: [{ type: "worker", worker_id: worker }],
        session_duration: "24h",
        app_launcher_visible: false,
        allowed_idps: [await this.emailCode()],
        policies: [
          {
            name: "People on the list in Publisher",
            decision: "allow",
            include: readers.map((email) => ({ email: { email } })),
          },
        ],
      };
      saved = {
        name: project.name,
        worker,
        app: app?.id,
        domain,
        // Remembered before the change, so an interruption cannot skip the sign-out.
        revoke:
          saved?.revoke ||
          (!!app && !before?.every((email) => readers.includes(email))),
      };
      this.store.put(key, saved);
      let written: App;
      try {
        written = await this.api<App>(
          app ? "/access/apps/" + app.id : "/access/apps",
          app ? "PUT" : "POST",
          body,
        );
      } catch (error) {
        // A clear refusal created nothing. Any other failure may have, so the note stays.
        if (!app && error instanceof Problem && error.status < 500)
          this.store.delete(key);
        throw error;
      }
      saved.app = written.id;
      this.store.put(key, saved);
      // Read it back: only what Cloudflare stored protects the website.
      app = await this.api<App>("/access/apps/" + written.id);
      requireThat(
        canonical(allowed(app)) === canonical(readers) &&
          app.destinations?.some(
            (d) => d.type === "worker" && d.worker_id === worker,
          ),
        "access_pending",
        "Cloudflare has not confirmed the list of people yet.",
        503,
      );
    }
    if (saved?.revoke)
      await this.api(`/access/apps/${app.id}/revoke_tokens`, "POST");
    this.store.put(key, {
      name: saved?.name ?? project.name,
      worker,
      app: app.id,
      domain,
    });
  }
  async open(project: string) {
    const key = "access:" + project,
      saved = this.store.get<Saved>(key);
    if (!saved) return;
    const app = saved.app ?? (await this.find(saved.worker, saved))?.id;
    if (app)
      try {
        await this.api("/access/apps/" + app, "DELETE");
      } catch (error) {
        if (!missing(error)) throw error;
      }
    this.store.delete(key);
  }
  /** What a visitor without a sign-in gets, for every given address. */
  async look(
    project: string,
    urls: string[],
    fetcher: typeof fetch,
  ): Promise<"closed" | "open" | "unknown"> {
    const domain = this.store.get<Saved>("access:" + project)?.domain;
    let result: "closed" | "unknown" = domain ? "closed" : "unknown";
    for (const url of urls) {
      let response: Response;
      try {
        response = await fetcher(url, {
          redirect: "manual",
          headers: { Accept: "text/html" },
          signal: AbortSignal.timeout(8000),
        });
        await response.body?.cancel();
      } catch {
        result = "unknown";
        continue;
      }
      const to = response.headers.get("location");
      const signIn =
        (!!to &&
          !!domain &&
          URL.canParse(to, url) &&
          new URL(to, url).hostname === domain) ||
        ([401, 403].includes(response.status) &&
          /^Cloudflare-Access/i.test(
            response.headers.get("www-authenticate") ?? "",
          ));
      if (signIn) continue;
      if (response.status < 400) return "open";
      result = "unknown";
    }
    return result;
  }
}
