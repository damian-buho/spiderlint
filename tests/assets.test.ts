// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Facts, ResourceFacts } from "../src/facts/types.ts";
import { assetsRules } from "../src/rules/assets.ts";
import { compileRulesets, resolveRuleset } from "../src/rules/rulesets.ts";
import type { Make, PageRule } from "../src/rules/types.ts";

const NBSP = "\u{00A0}";

// One of the asset rules at `settings`, the code’s defaults when unset.
function ruleOf(id: string, settings?: { speed?: number; budget?: number }): PageRule {
    const make = assetsRules[id] as Make;
    return make("warning", settings) as PageRule;
}

// The settings a tier preset gives both asset rules.
function tierSettings(name: string): unknown {
    return resolveRuleset(`spiderlint:${name}`, {})["assets/style-weight/large"]?.expect;
}

// A resource of `kind` that transferred `bytes`.
function resource(url: string, kind: "script" | "style", bytes: number): ResourceFacts {
    return { url, kind, origin: "same", http: { status: 200, headers: {}, "content-type": kind === "script" ? "text/javascript" : "text/css", size: { body: bytes }, timing: {} } };
}

// A 2xx HTML page loading `resources`.
function page(resources: ResourceFacts[]): Facts {
    return {
        url: { href: "https://site.test/", origin: "https://site.test", protocol: "https:", host: "site.test", pathname: "/", search: "" },
        group: "default",
        crawl: { depth: 0, "discovered-via": "seed", referrers: [] },
        http: { status: 200, redirects: [], headers: {}, timing: {}, cookies: [], size: { body: 900, decoded: 900 }, "content-type": "text/html" },
        resources,
    };
}

describe("asset weight limits", () => {
    it("flags a script above the limit and passes one exactly at it", () => {
        const script = ruleOf("assets/script-weight/large", { speed: 8000, budget: 1000 });
        const atLimit = page([resource("https://site.test/a.js", "script", 1000)]);
        assert.equal(script.check(atLimit), undefined);
        const over = page([resource("https://site.test/a.js", "script", 1001)]);
        const [finding] = script.check(over) ?? [];
        assert.equal(finding?.rule, "assets/script-weight/large");
        assert.deepEqual(finding?.locations, [`https://site.test/a.js 1${NBSP}kB (limit 1${NBSP}kB)`]);
        assert.deepEqual(finding?.data, { "https://site.test/": { size: { fact: "http.size.body", value: 1001 }, limit: { fact: "http.size.body", value: 1000 } } });
    });

    it("gives one finding per page listing every heavy file, heaviest first", () => {
        const script = ruleOf("assets/script-weight/large", { speed: 8000, budget: 1000 });
        const findings = script.check(page([resource("https://site.test/a.js", "script", 1200), resource("https://site.test/b.js", "script", 4000), resource("https://site.test/c.css", "style", 9000)])) ?? [];
        assert.equal(findings.length, 1);
        assert.deepEqual(findings[0]?.locations, [`https://site.test/b.js 4${NBSP}kB (limit 1${NBSP}kB)`, `https://site.test/a.js 1.2${NBSP}kB (limit 1${NBSP}kB)`]);
        assert.deepEqual(findings[0]?.data, { "https://site.test/": { size: { fact: "http.size.body", value: 4000 }, limit: { fact: "http.size.body", value: 1000 } } });
    });

    it("counts a file once however many times the page loads it", () => {
        const findings = ruleOf("assets/script-weight/large", { speed: 8000, budget: 1000 }).check(page([resource("https://site.test/a.js", "script", 2000), resource("https://site.test/a.js", "script", 2000)])) ?? [];
        assert.equal(findings[0]?.locations?.length, 1);
    });

    it("judges style sheets by their own limit", () => {
        const style = ruleOf("assets/style-weight/large", { speed: 4000, budget: 1000 });
        const atLimit = page([resource("https://site.test/a.css", "style", 500)]);
        assert.equal(style.check(atLimit), undefined);
        const over = page([resource("https://site.test/a.css", "style", 501)]);
        const [finding] = style.check(over) ?? [];
        assert.equal(finding?.rule, "assets/style-weight/large");
        assert.deepEqual(finding?.locations, [`https://site.test/a.css 501${NBSP}byte (limit 500${NBSP}byte)`]);
    });

    it("keeps 1 MB of CSS within a broadband budget and over a 3G one", () => {
        const megabyte = page([resource("https://site.test/big.css", "style", 1_000_000)]);
        assert.equal(ruleOf("assets/style-weight/large", { speed: 1_000_000_000 }).check(megabyte), undefined);
        assert.equal(ruleOf("assets/style-weight/large", { speed: 700_000 }).check(megabyte)?.length, 1);
    });

    it("derives each tier’s limit from its speed and the 500 ms budget", () => {
        assert.deepEqual(tierSettings("assets"), { budget: 500 });
        assert.deepEqual(tierSettings("assets-2g"), { budget: 500, speed: 250_000 });
        assert.deepEqual(tierSettings("assets-3g"), { budget: 500, speed: 700_000 });
        assert.deepEqual(tierSettings("assets-4g"), { budget: 500, speed: 1_600_000 });
        assert.deepEqual(tierSettings("assets-5g"), { budget: 500, speed: 100_000_000 });
        assert.deepEqual(tierSettings("assets-broadband"), { budget: 500, speed: 1_000_000_000 });
    });

    it("lets an owner override the budget of a tier ruleset", () => {
        const mine = { mine: { extends: ["spiderlint:assets-3g"], rules: { "assets/style-weight/large": { expect: { budget: 250 } } } } };
        assert.deepEqual(resolveRuleset("mine", mine)["assets/style-weight/large"]?.expect, { budget: 250, speed: 700_000 });
        const [finding] = ruleOf("assets/style-weight/large", { speed: 700_000, budget: 250 }).check(page([resource("https://site.test/a.css", "style", 21_876)])) ?? [];
        assert.equal(finding?.data?.["https://site.test/"]?.limit && (finding.data["https://site.test/"]?.limit as { value: number }).value, 21_875);
    });

    it("falls back to slow 4G and 500 ms when no preset sets them", () => {
        const script = ruleOf("assets/script-weight/large");
        const atLimit = page([resource("https://site.test/a.js", "script", 100_000)]);
        const over = page([resource("https://site.test/a.js", "script", 100_001)]);
        assert.equal(script.check(atLimit), undefined);
        assert.equal(script.check(over)?.length, 1);
    });

    it("stops finding when its rule is turned off", () => {
        const ids = compileRulesets(["assets-3g"], {}, { excludeRules: new Set(["assets/script-weight/large"]) }).map((rule) => rule.meta.id);
        assert.deepEqual(ids, ["assets/style-weight/large"]);
    });
});
