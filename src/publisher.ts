import { dashboard } from "./dashboard";
import { AuthorizationError } from "@cloudflare/workers-oauth-provider";
import {
  consentHelp,
  consentPage,
  ownerLogin,
  ownerSetup,
  setupHelp,
} from "./owner-ui";
import { Updates } from "./updates";
import { refreshCloudflare } from "./cloudflare-oauth";
import { DurableObject } from "cloudflare:workers";
import { exportStream } from "./export";
import { SqlStore } from "./store";
import { Projects } from "./projects";
import { Cloudflare, Publications } from "./cloudflare";
import {
  Credentials,
  OwnerAuth,
  exactOrigin,
  randomToken,
  sessionCookie,
} from "./security";
import {
  LIMITS,
  Problem,
  decoder,
  publicError,
  requireThat,
  sha256,
  type Env,
  type Operation,
  type Revision,
} from "./types";
import { readBounded } from "./files";
import { handleMcp } from "./mcp";
import { Uploads } from "./uploads";
import { SCOPES, callbacks, loopbackForced, oauthHelpers } from "./oauth";
import { callbackAllowed } from "./oauth-policy";
import { escapeHtml as e, form, hidden, page } from "./ui";

export class Publisher extends DurableObject<Env> {
  private store: SqlStore;
  private projects: Projects;
  private auth: OwnerAuth;
  private credentials: Credentials;
  private cloudflare: Cloudflare;
  private publications: Publications;
  private updates: Updates;
  private uploads: Uploads;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new SqlStore(ctx.storage);
    this.projects = new Projects(this.store, env.ACCOUNT_SUBDOMAIN);
    this.auth = new OwnerAuth(this.store, env);
    // No background refresh: renew only when a deployment needs a credential.
    this.credentials = new Credentials(
      this.store,
      env.CREDENTIAL_KEY,
      (credential) =>
        refreshCloudflare(
          credential,
          JSON.parse(env.REQUIRED_CF_SCOPES ?? "[]"),
        ),
    );
    this.cloudflare = new Cloudflare(
      env.ACCOUNT_ID,
      env.INSTALLATION_ID,
      this.credentials,
      this.projects,
    );
    this.publications = new Publications(this.projects, this.cloudflare);
    this.updates = new Updates(this.store, env, this.cloudflare);
    this.uploads = new Uploads(this.store, env.PUBLISHER_ORIGIN);
  }
  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.queue.then(fn);
    this.queue = result.catch(() => {});
    return result;
  }
  // RPC for the edge OAuth provider's registration check; not reachable over HTTP.
  localSignInAllowed() {
    return (
      loopbackForced(this.env) ||
      this.store.get<boolean>("local-sign-in") === true
    );
  }
  // RPC: keeps the last refused client registration so the owner can see why an app failed to connect.
  noteRefusedRegistration(metadata: Record<string, unknown>) {
    const text = (value: unknown) => String(value ?? "").slice(0, 200);
    const uris = metadata.redirect_uris;
    this.store.put("refused-registration", {
      at: Date.now(),
      name: text(metadata.client_name),
      callbacks: Array.isArray(uris) ? uris.slice(0, 6).map(text) : [],
      method: text(metadata.token_endpoint_auth_method ?? "(not sent)"),
    });
  }
  private async clients() {
    const oauth = oauthHelpers(this.env),
      { items } = await oauth.listUserGrants("owner", { limit: 100 });
    return Promise.all(
      items.map(async (grant) => {
        const client = await oauth.lookupClient(grant.clientId);
        return {
          grant: grant.id,
          name: client?.clientName || "Unnamed client",
          callback: grant.redirectUri ?? client?.redirectUris[0] ?? "",
          approved: grant.createdAt * 1000,
          lastUsed: this.store.get<number>("client-used:" + grant.clientId),
        };
      }),
    );
  }
  // Signs out every AI app; used when the owner password changes or is recovered.
  private async revokeAllClients() {
    const oauth = oauthHelpers(this.env);
    let cursor: string | undefined;
    do {
      const page = await oauth.listUserGrants("owner", { limit: 100, cursor });
      for (const grant of page.items)
        await oauth.revokeGrant(grant.id, "owner");
      cursor = page.cursor;
    } while (cursor);
    for (const [key] of this.store.list("client-used:")) this.store.delete(key);
  }
  async fetch(request: Request) {
    return this.exclusive(async () => {
      try {
        return await this.route(request);
      } catch (error) {
        const status =
          error instanceof Problem
            ? error.status
            : error instanceof AuthorizationError
              ? 400
              : 500;
        const safe =
          error instanceof AuthorizationError
            ? { code: error.code, message: error.description }
            : publicError(error);
        const url = new URL(request.url);
        const consentRetry =
          url.pathname === "/authorize" && request.method === "GET"
            ? `<p><a href="${e(url.pathname + url.search)}">Retry connecting your AI app</a></p><p>If this continues, go back to your AI app and start connecting again. Your Publisher password is fine.</p>`
            : "";
        return request.headers.get("accept")?.includes("text/html")
          ? page(
              "That did not work.",
              `<p class="lead" role="alert">${e(safe.message)}</p>${consentRetry}<p><a class="button" href="/">Back to my Publisher</a></p><p class="small muted">If you ask for help, mention this code: <code>${e(safe.code)}</code></p>`,
              { status },
            )
          : Response.json(safe, {
              status,
              headers: { "Cache-Control": "no-store" },
            });
      }
    });
  }
  async alarm() {
    return this.exclusive(async () => {
      this.projects.nextExpiration(true);
      if (this.updates.pending()) {
        await this.ctx.storage.setAlarm(Date.now() + 30000);
        await this.updates.step();
      } else
        for (const op of this.publications.pending())
          await this.publications.step(op.id);
      this.projects.collect();
      this.uploads.collect();
      for (const [key, record] of this.store.list<{ expires: number }>(
        "download:",
      ))
        if (record.expires <= Date.now()) this.store.delete(key);
      await this.schedule();
    });
  }
  private async schedule() {
    const next = Math.min(
      this.projects.nextExpiration(),
      Date.now() +
        (this.updates.pending()
          ? 30000
          : this.publications.pending().length
            ? this.publications.nextDelay()
            : 3600000),
    );
    // Tool calls (including status polls) must not postpone work already due.
    const existing = await this.ctx.storage.getAlarm();
    if (existing === null || next < existing)
      await this.ctx.storage.setAlarm(next);
  }
  private async formData(request: Request) {
    const bytes = await readBounded(request.body, 16384);
    return new URLSearchParams(decoder.decode(bytes));
  }
  // Checks a publishing key against this installation's account, read-only, before storing it.
  private async saveKey(token: string) {
    requireThat(
      token.length >= 20 && token.length <= 2048,
      "invalid_token",
      "This does not look like a Cloudflare key. Copy the long code Cloudflare shows after Create Token.",
    );
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.env.ACCOUNT_ID)}/workers/subdomain`,
      {
        headers: { Authorization: "Bearer " + token },
        signal: AbortSignal.timeout(15000),
      },
    );
    requireThat(
      response.ok,
      "invalid_token",
      "Cloudflare did not accept this key. Check that it was copied completely, belongs to the right account and has the Workers Scripts: Edit permission.",
      403,
    );
    const data = (await response.json()) as {
      success: boolean;
      result: { subdomain: string };
    };
    requireThat(
      data.success && data.result.subdomain === this.env.ACCOUNT_SUBDOMAIN,
      "account_mismatch",
      "This key belongs to a different Cloudflare account. Create it in the account your Publisher runs in.",
    );
    await this.credentials.save({ access_token: token, scopes: [] });
  }
  private async exportLink(id: string, revisionId?: string) {
    const p = this.projects.project(id),
      revision = this.projects.revision(revisionId ?? p.head ?? "", p.id),
      token = randomToken();
    this.store.put("download:" + (await sha256(token)), {
      project: p.id,
      revision: revision.id,
      expires: Date.now() + 300000,
    });
    return {
      download_url: this.env.PUBLISHER_ORIGIN + "/download/" + token,
      expires_in_seconds: 300,
      revision: revision.id,
    };
  }
  private async route(request: Request): Promise<Response> {
    const url = new URL(request.url),
      path = url.pathname;
    if (path === "/handoff" && request.method === "POST") {
      const token =
        request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
      requireThat(
        this.env.HANDOFF_TOKEN_HASH &&
          (await sha256(token)) === this.env.HANDOFF_TOKEN_HASH &&
          Date.now() < Number(this.env.SETUP_EXPIRES_AT),
        "invalid_handoff",
        "The installation handoff expired or is invalid.",
        403,
      );
      if (!this.store.get("handoff-complete")) {
        const body = await this.formData(request);
        await this.saveKey(body.get("token") ?? "");
        this.store.put("handoff-complete", true);
      }
      return Response.json({ complete: true });
    }
    if (path === "/mcp") {
      requireThat(
        request.headers.get("X-Publisher-Owner-Epoch") === this.auth.epoch() &&
          this.auth.epoch(),
        "unauthorized",
        "Reconnect to your Publisher.",
        401,
      );
      const client = request.headers.get("X-Publisher-Client");
      if (client) {
        // Coarse last-use time for the AI connections list; avoids a write per tool call.
        const key = "client-used:" + client,
          last = this.store.get<number>(key) ?? 0;
        if (Date.now() - last > 600000) this.store.put(key, Date.now());
      }
      // Read and parse the bounded MCP body in the Durable Object, never at the edge.
      if (request.method === "POST") {
        const bytes = await readBounded(request.body, 1024 * 1024);
        request = new Request(request.url, {
          method: "POST",
          headers: request.headers,
          body: bytes.buffer as ArrayBuffer,
        });
      }
      return handleMcp(request, {
        projects: this.projects,
        env: this.env,
        schedule: () => this.schedule(),
        exportLink: (id, r) => this.exportLink(id, r),
        uploads: this.uploads,
      });
    }
    if (path.startsWith("/upload/") && request.method === "PUT")
      return Response.json(
        await this.uploads.receive(path.slice(8), request.body),
        { headers: { "Cache-Control": "no-store" } },
      );
    if (path.startsWith("/download/") && request.method === "GET") {
      const grant = this.store.get<{
        project: string;
        revision: string;
        expires: number;
      }>("download:" + (await sha256(path.slice(10))));
      requireThat(
        grant && grant.expires > Date.now(),
        "unauthorized",
        "The export link is invalid or expired.",
        401,
      );
      const revision = this.projects.revision(grant.revision, grant.project);
      const stream = exportStream(revision, this.store);
      return new Response(stream, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": 'attachment; filename="project.zip"',
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }
    if ((path === "/setup" || path === "/recover") && request.method === "GET")
      return page(
        path === "/setup" ? "Choose your password." : "Choose a new password.",
        ownerSetup(
          this.env.PUBLISHER_ORIGIN,
          url.searchParams.get("token") ?? "",
          path === "/recover",
        ),
        { aside: setupHelp },
      );
    if (
      (path === "/setup" || path === "/recover") &&
      request.method === "POST"
    ) {
      exactOrigin(request, this.env.PUBLISHER_ORIGIN);
      const body = await this.formData(request);
      const session = await this.auth.setup(
        body.get("token") ?? "",
        body.get("password") ?? "",
        path === "/recover",
      );
      if (path === "/recover") await this.revokeAllClients();
      return this.redirect("/", sessionCookie(session.token));
    }
    if (path === "/login" && request.method === "GET")
      return page("Welcome back.", ownerLogin());
    if (path === "/login" && request.method === "POST") {
      exactOrigin(request, this.env.PUBLISHER_ORIGIN);
      const body = await this.formData(request);
      const returnTo = body.get("return_to") ?? "/";
      let session;
      try {
        session = await this.auth.login(body.get("password") ?? "");
      } catch (error) {
        if (
          error instanceof Problem &&
          ["invalid_login", "throttled"].includes(error.code)
        )
          return page("Welcome back.", ownerLogin(returnTo, error.message), {
            status: error.status,
          });
        throw error;
      }
      return this.redirect(
        returnTo.startsWith("/authorize?") ? returnTo : "/",
        sessionCookie(session.token),
      );
    }
    let session;
    try {
      session = await this.auth.session(request);
    } catch (error) {
      if (request.method === "GET" && path === "/authorize")
        return page(
          "Sign in to connect your AI app.",
          ownerLogin(url.pathname + url.search),
        );
      if (request.method === "GET" && path === "/")
        return this.redirect("/login");
      throw error;
    }
    if (path === "/authorize") {
      const oauth = oauthHelpers(this.env);
      if (request.method === "GET") {
        const auth = await oauth.parseAuthRequest(request);
        requireThat(
          callbackAllowed(
            auth.redirectUri,
            callbacks(this.env),
            this.localSignInAllowed(),
          ) &&
            auth.codeChallengeMethod === "S256" &&
            auth.codeChallenge &&
            auth.state &&
            auth.scope.every((s) => SCOPES.includes(s)),
          "invalid_authorization",
          "The client callback, PKCE, state or requested scope is not approved.",
          403,
        );
        const details = await oauth.describeConsent(auth),
          consent = await oauth.beginConsent(auth);
        return page(
          `Let ${details.clientName} in?`,
          consentPage(
            details.clientName,
            auth.redirectUri,
            consent.handle,
            session.csrf,
          ),
          { headers: consent.headers, aside: consentHelp },
        );
      }
      requireThat(
        request.method === "POST",
        "method_not_allowed",
        "Use POST.",
        405,
      );
      const body = await this.formData(request);
      await this.auth.mutate(
        request,
        this.env.PUBLISHER_ORIGIN,
        body.get("csrf") ?? "",
      );
      if (body.get("decision") !== "approve") {
        const denied = await oauth.denyConsent(
          request,
          body.get("handle") ?? "",
        );
        return returnToClient(denied.headers);
      }
      const approved = await oauth.approveConsent(
        request,
        body.get("handle") ?? "",
        { scope: SCOPES },
      );
      requireThat(
        callbackAllowed(
          approved.request.redirectUri,
          callbacks(this.env),
          this.localSignInAllowed(),
        ),
        "invalid_authorization",
        "Callback no longer allowed.",
        403,
      );
      const result = await oauth.completeAuthorization({
        request: approved.request,
        userId: "owner",
        metadata: {},
        scope: SCOPES,
        props: { ownerEpoch: this.auth.epoch() },
      });
      approved.headers.set("Location", result.redirectTo);
      return returnToClient(approved.headers);
    }
    if (request.method === "POST") {
      const body = await this.formData(request);
      await this.auth.mutate(
        request,
        this.env.PUBLISHER_ORIGIN,
        body.get("csrf") ?? "",
      );
      if (path === "/updates/check") {
        await this.updates.check();
        return this.redirect("/");
      }
      if (path === "/updates/apply") {
        // Fetch and alarms are serialized. The alarm prioritizes updates, then
        // resumes durable publication operations after the update settles.
        this.updates.request(body.get("update") ?? "");
        await this.schedule();
        return this.redirect("/");
      }
      if (path === "/connections/local") {
        this.store.put("local-sign-in", body.get("enabled") === "true");
        return this.redirect("/#connections");
      }
      if (path === "/connections/revoke") {
        const grant = body.get("grant") ?? "";
        const oauth = oauthHelpers(this.env),
          { items } = await oauth.listUserGrants("owner", { limit: 100 });
        const match = items.find((g) => g.id === grant);
        requireThat(
          match,
          "not_found",
          "That connection no longer exists.",
          404,
        );
        await oauth.revokeGrant(match.id, "owner");
        this.store.delete("client-used:" + match.clientId);
        return this.redirect("/#connections");
      }
      if (path === "/password") {
        const session = await this.auth.changePassword(
          body.get("current") ?? "",
          body.get("password") ?? "",
        );
        await this.revokeAllClients();
        return this.redirect("/", sessionCookie(session.token));
      }
      if (path === "/logout") {
        await this.auth.logout(request);
        return this.redirect("/login", sessionCookie("", 0));
      }
      if (path === "/credentials") {
        await this.saveKey(body.get("token") ?? "");
        return this.redirect("/");
      }
      if (path === "/expiration") {
        const local = body.get("local");
        const at = local ? local + "Z" : body.get("at");
        requireThat(at !== null, "invalid_deadline", "Choose an end time.");
        this.projects.setExpiration(
          body.get("project") ?? "",
          body.get("base") ?? "",
          body.get("expected") || null,
          at === "cancel" ? null : at,
        );
        await this.schedule();
        return this.redirect("/");
      }
      if (path === "/undo") {
        const p = this.projects.project(body.get("project") ?? "");
        requireThat(
          p.live,
          "offline",
          "Put the website back online before you undo a change.",
          409,
        );
        await this.projects.restore(p.id, body.get("base") || null);
        await this.schedule();
        return this.redirect("/");
      }
      if (["/unpublish", "/republish", "/delete"].includes(path)) {
        const id = body.get("project") ?? "";
        const confirmed =
          body.get("confirmation")?.trim().toLowerCase() === "delete";
        requireThat(
          path !== "/delete" || confirmed,
          "confirmation_required",
          "Type the word delete to confirm. Nothing was deleted.",
        );
        this.projects.request(
          id,
          body.get("base") || null,
          path.slice(1) as "unpublish" | "republish" | "delete",
          confirmed ? id : "",
        );
        await this.schedule();
        return this.redirect("/");
      }
      if (path === "/export") {
        const result = await this.exportLink(body.get("project") ?? "");
        return page(
          "Your files are ready.",
          `<p class="lead">You get one ZIP file with everything that belongs to this website.</p><p><a class="button" href="${e(result.download_url)}">Download the files</a></p><p class="small muted">The link works for five minutes. <a href="/">Back to my Publisher</a></p>`,
        );
      }
      throw new Problem("not_found", "Page not found.", 404);
    }
    if (path === "/" && request.method === "GET") {
      const update = this.updates.current();
      const projects = this.projects.list("", 50),
        health = this.store.get<{ state: string }>("credential-health") ?? {
          state: "not_connected",
        },
        operations = this.store
          .list<Operation>("operation:")
          .map(([, op]) => op)
          .sort((a, b) => b.created - a.created)
          .slice(0, 10);
      return page(
        "",
        dashboard({
          origin: this.env.PUBLISHER_ORIGIN,
          account: this.env.ACCOUNT_ID,
          version: this.env.RELEASE_VERSION,
          csrf: session.csrf,
          projects,
          operations,
          connected: health.state === "connected",
          update,
          clients: await this.clients(),
          refused: this.store.get("refused-registration"),
          localSignIn: this.localSignInAllowed(),
          localSignInForced: loopbackForced(this.env),
          receipt: {
            installation: this.env.INSTALLATION_ID,
            account: this.env.ACCOUNT_ID,
            publisher: this.env.PUBLISHER_ORIGIN,
            mcp: this.env.PUBLISHER_ORIGIN + "/mcp",
            version: this.env.RELEASE_VERSION,
            durable_object: this.ctx.id.toString(),
            oauth_kv: this.env.OAUTH_KV_ID ?? "See Cloudflare bindings",
            sites: this.store.list("remote:").map(([, v]) => v),
          },
        }),
        {
          cockpit: true,
          signOut: `<div class="signout">${form("/logout", session.csrf, "<button>Sign out</button>")}</div>`,
        },
      );
    }
    throw new Problem("not_found", "Page not found.", 404);
  }
  private redirect(location: string, cookie?: string) {
    const headers = new Headers({
      Location: location,
      "Cache-Control": "no-store",
    });
    if (cookie) headers.set("Set-Cookie", cookie);
    return new Response(null, { status: 303, headers });
  }
}

// Hands the browser back to the AI client with a page instead of a 302. CSP form-action also
// applies to redirects after a form post, and some callbacks redirect again to another origin
// (Muse: agent.meta.ai → muse.ai), which the browser would block.
function returnToClient(headers: Headers) {
  const url = headers.get("Location")!;
  headers.delete("Location");
  headers.set("Refresh", `0; url=${url}`);
  return page(
    "Taking you back.",
    `<p class="lead">Your AI app opens again in a moment.</p><p><a class="button" href="${e(url)}">Continue to your AI app</a></p>`,
    { headers },
  );
}
