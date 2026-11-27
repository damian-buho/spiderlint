// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import assert from "node:assert/strict";
import { chmodSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { serveFixture, type Fixture } from "./fixtures/server.ts";
import { spiderlint, spiderlintWith } from "./fixtures/cli.ts";

describe("cli-output", () => {
    let site: Fixture;
    let directory: string;

    before(async () => {
        site = await serveFixture();
        directory = await mkdtemp(path.join(tmpdir(), "spiderlint-output-"));
    });

    after(async () => {
        await site.close();
        await rm(directory, { recursive: true, force: true });
    });

    it("writes a new private file and keeps stdout empty", async () => {
        const file = path.join(directory, "presets.json");
        const run = await spiderlint(directory, "list-presets", "--format", "json", "--output", file);
        assert.equal(run.code, 0, run.stderr);
        assert.equal(run.stdout, "");
        const written: unknown = JSON.parse(readFileSync(file, "utf8"));
        assert.ok(Array.isArray(written));
        assert.equal(statSync(file).mode & 0o077, 0);
    });

    it("prints to stdout for -", async () => {
        const run = await spiderlint(directory, "list-presets", "--format", "json", "--output", "-");
        assert.equal(run.code, 0, run.stderr);
        assert.ok(Array.isArray(JSON.parse(run.stdout)));
        assert.ok(!existsSync(path.join(directory, "-")));
    });

    it("replaces an existing file, keeping its mode", async () => {
        const file = path.join(directory, "replaced.json");
        writeFileSync(file, "stale");
        chmodSync(file, 0o644);
        const run = await spiderlint(directory, "list-presets", "--format", "json", "--output", file);
        assert.equal(run.code, 0, run.stderr);
        assert.ok(readFileSync(file, "utf8").startsWith("["));
        assert.equal(statSync(file).mode & 0o777, 0o644);
    });

    it("exits 7 naming mkdir when the directory is missing", async () => {
        const missing = path.join(directory, "absent");
        const run = await spiderlint(directory, "list-presets", "--output", path.join(missing, "presets.txt"));
        assert.equal(run.code, 7, run.stderr);
        assert.equal(run.stderr, `spiderlint: Can’t write presets.txt into ${missing}: it does not exist. Run mkdir -p ${missing}, or pick another path.\n`);
    });

    it("exits 7 naming the kernel file system", async () => {
        const run = await spiderlint(directory, "list-presets", "--output", "/proc/presets.txt");
        assert.equal(run.code, 7, run.stderr);
        assert.match(run.stderr, /it is on proc, a kernel file system that holds no ordinary files/);
    });

    it("writes the report SPIDERLINT_OUTPUT names, the flag beating it, and findings still decide the exit code", async () => {
        const [byEnvironment, byFlag] = [path.join(directory, "environment.json"), path.join(directory, "flag.json")];
        const audit = (...flags: string[]) => spiderlintWith({ SPIDERLINT_OUTPUT: byEnvironment }, directory, "audit", `${site.origin}/`, "--format", "json", "--rules", "security-headers", "--max-pages", "1", "--no-cache", "--fail-on", "warning", ...flags);
        const run = await audit();
        assert.equal(run.code, 1, run.stderr);
        assert.equal(run.stdout, "");
        assert.ok((JSON.parse(readFileSync(byEnvironment, "utf8")) as { findings: unknown[] }).findings.length > 0);
        const flagged = await audit("--output", byFlag);
        assert.equal(flagged.code, 1, flagged.stderr);
        assert.ok(existsSync(byFlag));
    });

    it("writes the rule catalog to a file, and markdown pages into a directory", async () => {
        const catalog = path.join(directory, "rules.yaml");
        const run = await spiderlint(directory, "rules", "--output", catalog);
        assert.equal(run.code, 0, run.stderr);
        assert.ok(readFileSync(catalog, "utf8").startsWith("org:\n"));
        const pages = path.join(directory, "pages");
        const markdown = await spiderlint(directory, "rules", "--format", "markdown", "--output", pages);
        assert.equal(markdown.code, 0, markdown.stderr);
        assert.ok(existsSync(path.join(pages, "index.md")));
        const refused = await spiderlint(directory, "rulesets", "--format", "markdown");
        assert.equal(refused.code, 2);
        assert.match(refused.stderr, /rulesets --format markdown writes one page per entry into a directory: name it with --output <dir>/);
    });
});
