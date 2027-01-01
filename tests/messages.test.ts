// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { translator } from "../src/i18n.ts";
import { audit, type Report } from "../src/index.ts";
import { isBrowserFact } from "../src/plugins/index.ts";
import { compileRulesets, resolveRuleset } from "../src/rules/rulesets.ts";
import { serveFixture, type Fixture } from "./fixtures/server.ts";

// The keys of a language’s i18next catalog.
function catalog(lang: string): Record<string, string> {
    return JSON.parse(readFileSync(new URL(`../locales/${lang}/translation.json`, import.meta.url), "utf8")) as Record<string, string>;
}

const byName = (a: string, b: string) => a.localeCompare(b);

// Rules that read a rendered page, which needs a Chromium the npm-test container does not launch.
const browserRules = compileRulesets(["all"], {})
    .filter((rule) => rule.meta.facts.some((fact) => isBrowserFact(fact)))
    .map((rule) => rule.meta.id);

// Every finding of a report carries a template with a key in every catalog.
function templates(report: Report): void {
    const plain = report.findings.filter((finding) => finding.text === undefined).map((finding) => `${finding.rule}: ${finding.message}`);
    assert.deepEqual([...new Set(plain)].toSorted(byName), [], "findings still written as plain messages");
    const texts = new Set(report.findings.flatMap((finding) => (finding.text === undefined ? [] : [finding.text])));
    const keys = new Set(report.findings.flatMap((finding) => Object.values(finding.data ?? {}).flatMap((values) => Object.keys(values))));
    for (const lang of ["es", "uk"]) {
        const known = new Set(Object.keys(catalog(lang)));
        assert.deepEqual([...texts.difference(known)].toSorted(byName), [], `${lang} catalog lacks these texts`);
        assert.deepEqual([...keys.difference(known)].toSorted(byName), [], `${lang} catalog lacks these value names`);
    }
}

describe("rule sentences", () => {
    it("has a key in every catalog for each rule’s message", () => {
        const messages = new Set(Object.values(resolveRuleset("all", {})).flatMap((spec) => (spec.message === undefined ? [] : [spec.message])));
        for (const lang of ["es", "uk"]) {
            const known = new Set(Object.keys(catalog(lang)));
            assert.deepEqual([...messages.difference(known)].toSorted(byName), [], `${lang} catalog lacks these messages`);
        }
    });

    it("interpolates i18next keys and falls back to English", () => {
        assert.equal(translator("es")._("Pages: {count}", { count: 3 }), "Páginas: 3");
        assert.equal(translator("es")._("A new scan of this site can start {when}.", { when: "ahora" }), "Se puede iniciar un nuevo análisis de este sitio ahora.");
        assert.equal(translator("es")._("Missing {name}", { name: "Ada" }), "Missing Ada");
        assert.equal(translator("en")._("Pages: {count}", { count: 3 }), "Pages: 3");
    });

    it("has no empty translations", () => {
        for (const lang of ["es", "uk"]) {
            const empty = Object.entries(catalog(lang))
                .filter(([, value]) => value === "")
                .map(([key]) => key);
            assert.deepEqual(empty, [], `${lang} catalog has empty translations`);
        }
    });

    it("uses the same keys in every catalog", () => {
        const spanish = Object.keys(catalog("es")).toSorted(byName);
        const ukrainian = Object.keys(catalog("uk")).toSorted(byName);
        assert.deepEqual(ukrainian, spanish);
    });
});

describe("finding templates", () => {
    let site: Fixture;
    let report: Report;

    before(async () => {
        site = await serveFixture();
        report = await audit({ seeds: [`${site.origin}/`], groups: { default: { rules: ["all"] } }, excludeRules: browserRules });
    });

    after(() => site.close());

    it("gives every finding a template with a key in every catalog", () => {
        templates(report);
    });
});

// The node tool image carries no Chromium libraries; like tests/browser.test.ts, this runs where a browser launches.
async function launchFailure(): Promise<string | false> {
    try {
        const browser = await chromium.launch();
        await browser.close();
        return false;
    } catch (error) {
        return `chromium does not launch: ${String(error).split("\n", 1)[0]}`;
    }
}

describe("finding templates in a browser", { skip: await launchFailure() }, () => {
    let site: Fixture;
    let report: Report;

    before(async () => {
        site = await serveFixture();
        report = await audit({ seeds: [`${site.origin}/`], groups: { default: { rules: ["all"] } }, excludeRules: ["lighthouse/*"] });
    });

    after(() => site.close());

    it("gives every browser finding a template with a key in every catalog", () => {
        templates(report);
    });
});
