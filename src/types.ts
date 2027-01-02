export const MiB = 1024 * 1024;
export const LIMITS = {
  projects: 20,
  files: 100,
  projectBytes: 25 * MiB,
  fileBytes: 10 * MiB,
  retainedBytes: 250 * MiB,
  snapshots: 20,
  stagingMs: 86400000,
  chunkBytes: 512 * 1024,
  textBytes: 256 * 1024,
};
export class Problem extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function requireThat(
  condition: unknown,
  code: string,
  message: string,
  status = 400,
): asserts condition {
  if (!condition) throw new Problem(code, message, status);
}
export function publicError(error: unknown) {
  return error instanceof Problem
    ? { code: error.code, message: error.message }
    : {
        code: "internal",
        message:
          "The operation could not complete. Retry or inspect its status.",
      };
}
export interface FileEntry {
  hash: string;
  size: number;
  type: string;
}
export interface Settings {
  not_found_handling: "none" | "404-page" | "single-page-application";
  headers?: string;
  redirects?: string;
}
export interface Revision {
  id: string;
  project: string;
  base: string | null;
  files: Record<string, FileEntry>;
  settings: Settings;
  created: number;
  warnings: string[];
  /** Whole-file replacements that may come from an old copy of the website. */
  unread?: string[];
  /** Number of the version that an undo brought back. */
  restored?: number;
  changes?: {
    added: string[];
    modified: string[];
    deleted: string[];
    serving_changed: boolean;
  };
}
export interface Project {
  id: string;
  name: string;
  hostname: string;
  head: string | null;
  live: string | null;
  history: string[];
  /** Versions published so far. Unset until the first publish after 0.1.33. */
  count?: number;
  created: number;
  owned: boolean;
  received?: boolean;
  /** One-shot, project-wide UTC deadline. Absent means keep online. */
  expires_at?: string;
  expiration_retry?: { at: number; operation: string };
  /** Email addresses of the only people who can open it, sorted. Absent means public. */
  readers?: string[];
}
export interface Operation {
  id: string;
  project: string;
  /** Kept for the activity list, since a deleted project has no record. */
  name?: string;
  revision: string;
  base: string | null;
  kind: "publish" | "unpublish" | "republish" | "delete" | "share";
  state: "staged" | "uploading" | "activating" | "published" | "failed";
  attempts: number;
  created: number;
  version?: string;
  deployment?: string;
  error?: { code: string; message: string };
  reachable?: boolean;
  /** What a share operation changes: who can open the website, or only the list of people. */
  audience?: "private" | "public" | "people";
  /** Private website: signed-out visitors must be turned away before this settles. */
  guard?: boolean;
  /** Publisher took the website offline until the sign-in works. */
  paused?: boolean;
}
export interface Patch {
  path: string;
  old_string: string;
  new_string: string;
}
export interface StageInput {
  project?: string;
  candidate?: string;
  name?: string;
  hostname?: string;
  base_revision: string | null;
  files?: Record<string, string>;
  deletes?: string[];
  read_receipts?: string[];
  patches?: Patch[];
  spa?: boolean;
}
export interface Store {
  get<T>(key: string): T | undefined;
  put<T>(key: string, value: T): void;
  delete(key: string): void;
  list<T>(prefix: string): [string, T][];
  transaction<T>(fn: () => T): T;
  chunk(hash: string, index: number): Uint8Array | undefined;
  putChunk(hash: string, index: number, bytes: Uint8Array): void;
  deleteChunks(hash: string): void;
}
export interface Env {
  PUBLISHER: DurableObjectNamespace<import("./publisher").Publisher>;
  OAUTH_KV: KVNamespace;
  PUBLISHER_ORIGIN: string;
  HELPER_AI?: string;
  ACCOUNT_ID: string;
  ACCOUNT_SUBDOMAIN: string;
  INSTALLATION_ID: string;
  ALLOWED_CALLBACKS?: string;
  CHATGPT_CALLBACKS?: string;
  ALLOW_LOOPBACK_CALLBACKS?: string;
  FILE_DOWNLOAD_HOSTS: string;
  RELEASE_VERSION: string;
  CREDENTIAL_KEY: string;
  SETUP_TOKEN_HASH: string;
  SETUP_EXPIRES_AT: string;
  HANDOFF_TOKEN_HASH?: string;
  CF_OAUTH_CLIENT_ID?: string;
  REQUIRED_CF_SCOPES?: string;
  RELEASE_BASE_URL?: string;
  RELEASE_PUBLIC_KEY?: string;
  OAUTH_KV_ID?: string;
  RECOVERY_TOKEN_HASH?: string;
  RECOVERY_EXPIRES_AT?: string;
}
export const encoder = new TextEncoder();
export const decoder = new TextDecoder("utf-8", { fatal: true });
export async function sha256(input: Uint8Array | string): Promise<string> {
  const bytes = typeof input === "string" ? encoder.encode(input) : input;
  return [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", bytes as BufferSource),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
