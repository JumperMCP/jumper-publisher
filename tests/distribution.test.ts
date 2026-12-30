import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import {
  compareVersions,
  verifyRelease,
  type SignedRelease,
} from "../src/releases";

test("archived public releases retain valid signatures and matching checksums", async () => {
  const config = JSON.parse(await readFile("wrangler.installer.jsonc", "utf8"));
  const versions = (await readdir("public/releases")).filter((name) =>
    /^\d+\.\d+\.\d+$/.test(name),
  );
  assert.ok(versions.includes("0.1.0"));
  for (const version of versions) {
    const directory = `public/releases/${version}`;
    const signed: SignedRelease = JSON.parse(
      await readFile(`${directory}/release.json`, "utf8"),
    );
    const bytes = new Uint8Array(await readFile(`${directory}/worker.js`));
    const manifest = await verifyRelease(
      signed,
      new Map([["worker.js", bytes]]),
      config.vars.RELEASE_PUBLIC_KEY,
    );
    assert.equal(manifest.version, version);
    assert.equal(
      await readFile(`${directory}/SHA256SUMS`, "utf8"),
      `${manifest.modules[0].sha256}  worker.js\n`,
    );
  }
});
test("the release channel serves the newest archived release and the installer follows it", async () => {
  const config = JSON.parse(await readFile("wrangler.installer.jsonc", "utf8"));
  assert.equal(
    config.vars.RELEASE_BASE_URL,
    config.vars.INSTALLER_ORIGIN + "/releases/",
  );
  const newest = (await readdir("public/releases"))
    .filter((name) => /^\d+\.\d+\.\d+$/.test(name))
    .sort(compareVersions)
    .at(-1)!;
  for (const file of ["release.json", "worker.js", "SHA256SUMS"])
    assert.deepEqual(
      await readFile(`public/releases/${file}`),
      await readFile(`public/releases/${newest}/${file}`),
      file,
    );
});
test("the Claude, Claude Directory, Antigravity and Cursor plugins share one skill, apart from client notes", async () => {
  // Allowed to differ: each client's note on where curl runs, and the directory copy's setup note
  // (plugin/ ships without an MCP server, because the directory needs a fixed URL; claude-code/ has it).
  const skill = async (dir: string) =>
    (await readFile(`${dir}/skills/publish-website/SKILL.md`, "utf8"))
      .split("\n\n")
      .filter(
        (p) => !/^(On claude\.ai|Run `curl`|If none of these tools)/.test(p),
      );
  for (const dir of ["antigravity", "cursor", "plugin"])
    assert.deepEqual(await skill(dir), await skill("claude-code"), dir);
});

test("the MCP Registry and Gemini entries describe the current release and per-user URLs", async () => {
  const pkg = JSON.parse(await readFile("package.json", "utf8"));
  const registry = JSON.parse(await readFile("server.json", "utf8"));
  assert.equal(registry.version, pkg.version);
  const [remote] = registry.remotes;
  // Filling the template must give the address the installer creates for every Publisher.
  const url = remote.url.replace(/\{(\w+)\}/g, (_: string, name: string) => {
    assert.ok(remote.variables[name]?.isRequired, name);
    return remote.variables[name].placeholder;
  });
  assert.match(
    url,
    /^https:\/\/publisher-[0-9a-f]{8}\.[a-z0-9-]+\.workers\.dev\/mcp$/,
  );
  const gemini = JSON.parse(await readFile("gemini-extension.json", "utf8"));
  assert.equal(gemini.mcpServers.publisher.httpUrl, "${PUBLISHER_URL}");
  assert.ok(gemini.settings.some((s: any) => s.envVar === "PUBLISHER_URL"));
});

test("the Claude Directory plugin (plugin/) brings no MCP server, so every address in it is fixed", async () => {
  const dir = "plugin";
  const manifest = JSON.parse(
    await readFile(`${dir}/.claude-plugin/plugin.json`, "utf8"),
  );
  assert.equal(manifest.mcpServers, undefined);
  assert.equal(manifest.userConfig, undefined);
  await assert.rejects(readFile(`${dir}/.mcp.json`));
  // The directory refuses text that tells users to add an undeclared server (no commands, installer or example MCP URLs),
  // holds a plugin whose text names an image file (the icon included), and refuses advice to widen
  // the sandbox, such as a wildcard host.
  for (const file of ["README.md", "skills/publish-website/SKILL.md"])
    assert.doesNotMatch(
      await readFile(`${dir}/${file}`, "utf8"),
      /mcp add|\/plugin install|publisher\.jumpermcp\.dev|publisher-[0-9a-f]|\.(png|jpe?g|svg|gif|webp)\b|\*\.[a-z0-9-]+\.[a-z]/i,
      file,
    );
  const full = JSON.parse(
    await readFile("claude-code/.claude-plugin/plugin.json", "utf8"),
  );
  assert.equal(manifest.name, full.name);
});
