import { helpEndpoint } from "./help-ai";
import { provider } from "./oauth";
import { Problem, publicError, type Env } from "./types";
import { faviconIco, iconPng } from "./owner-assets";
export { Publisher } from "./publisher";
const bytes = (base64: string) =>
  Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
// Public on purpose: AI clients and directories fetch the server's icon without signing in.
const icons: Record<string, { type: string; body: Uint8Array<ArrayBuffer> }> = {
  "/favicon.ico": { type: "image/x-icon", body: bytes(faviconIco) },
  "/icon.png": { type: "image/png", body: bytes(iconPng) },
};
// Meta Muse's connector review checks control of the submitted endpoint by fetching
// /.well-known/muse-challenge/<token>. Only tokens Muse issued to Jumper MCP are answered;
// echoing any token would let anyone verify these Publishers as theirs.
const museChallenges = new Set([
  "c50b5b01c2f26cfbe18e998276c771ebdd4c967089f06cf06a54c7de4e5a79ec",
  "d75c7dd2a3a91d26ee565ae614888f29f93f79b1360a07175816e56a9066270f",
]);
const museToken = (path: string) => {
  const token = path.match(
    /^\/\.well-known\/muse-challenge\/([0-9a-f]{64})$/,
  )?.[1];
  return token && museChallenges.has(token) ? token : undefined;
};
export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    try {
      const url = new URL(request.url);
      if (url.origin !== env.PUBLISHER_ORIGIN)
        return new Response("Unexpected host", { status: 400 });
      const icon = Object.hasOwn(icons, url.pathname) && icons[url.pathname];
      if (icon && (request.method === "GET" || request.method === "HEAD"))
        return new Response(request.method === "HEAD" ? null : icon.body, {
          headers: {
            "Content-Type": icon.type,
            "Content-Length": String(icon.body.byteLength),
            "Cache-Control": "public, max-age=86400",
            "X-Content-Type-Options": "nosniff",
          },
        });
      const token = museToken(url.pathname);
      if (token && (request.method === "GET" || request.method === "HEAD"))
        return new Response(
          request.method === "HEAD" ? null : "muse-challenge=" + token,
          {
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          },
        );
      const origin = request.headers.get("origin");
      // /mcp authenticates with bearer tokens only, never cookies, so a foreign Origin can't ride
      // on the owner's session there. Some hosted clients send one from their servers (Muse).
      if (
        origin &&
        origin !== env.PUBLISHER_ORIGIN &&
        url.pathname !== "/mcp" &&
        url.pathname !== "/help/mcp"
      )
        return new Response("Unexpected origin", { status: 403 });
      if (
        [
          "/help/mcp",
          "/.well-known/oauth-protected-resource/help/mcp",
          "/.well-known/oauth-authorization-server/help",
          "/help/oauth/token",
          "/help/oauth/register",
        ].includes(url.pathname)
      )
        return await helpEndpoint(request, env, ctx);
      return await provider(env).fetch(request, env, ctx);
    } catch (error) {
      return Response.json(publicError(error), {
        status: error instanceof Problem ? error.status : 500,
        headers: { "Cache-Control": "no-store" },
      });
    }
  },
} satisfies ExportedHandler<Env>;
