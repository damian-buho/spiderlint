// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import picomatch from "picomatch";
import { ConfigError } from "../config/index.ts";
import { REGIONS } from "../facts/html.ts";
import type { Facts } from "../facts/types.ts";
import { log } from "../logger.ts";
import { said } from "./message.ts";
import type { Finding, Make } from "./types.ts";

// Internal links carrying `nofollow`, which withholds the site’s own ranking from its pages.
const internalNofollow: Make = (severity) => ({
    meta: {
        id: "links/internal-nofollow/present",
        severity,
        scope: "page",
        facts: ["html.links.internal", "html.links.nofollow"],
        docs: "https://developers.google.com/search/docs/crawling-indexing/qualify-outbound-links",
        title: "Internal links carry rel=nofollow",
        rationale: "nofollow on the site’s own links withholds ranking signals from its pages and hampers crawlers in discovering them. To keep crawlers out of a page, use robots.txt or noindex instead.",
        fix: "Drop rel=nofollow from links to the site’s own pages; keep robots.txt or noindex for pages crawlers should skip.",
    },
    check(page: Facts) {
        if (!page.html) return;
        const internal = new Set(page.html.links.internal);
        const found = page.html.links.nofollow.filter((href) => internal.has(href));
        log.debug({ rule: "links/internal-nofollow/present", url: page.url.href, found: found.length }, "internal nofollow checked");
        return found.length === 0 ? [] : [{ rule: "links/internal-nofollow/present", severity, scope: "page" as const, url: page.url.href, group: page.group, ...said("internal links carry rel=nofollow"), data: { [page.url.href]: { links: found.length } }, locations: found, value: found }];
    },
});

// The `expect` of `links/external-rel/missing`: `[region:]host glob` → the rel tokens a link to a matching host, inside that region when named, carries.
function policyOf(expect: unknown = {}): { region?: string; isMatch: picomatch.Matcher; tokens: string[] }[] {
    const entries = Object.entries(expect as Record<string, unknown>);
    return entries.map(([key, tokens]) => {
        const list = [tokens].flat();
        const [region, glob] = key.includes(":") ? (key.split(":", 2) as [string, string]) : [undefined, key];
        if (region !== undefined && !Object.hasOwn(REGIONS, region)) throw new ConfigError(`rule links/external-rel/missing: expect ${key} names region ${region}, not one of ${Object.keys(REGIONS).join(", ")}`);
        if (glob.length === 0 || list.length === 0 || list.some((token) => typeof token !== "string" || !/^[a-z-]+$/.test(token))) throw new ConfigError(`rule links/external-rel/missing: expect ${key || '""'} must name lower-case rel tokens, found ${JSON.stringify(tokens)}`);
        return { ...(region !== undefined && { region }), isMatch: picomatch(glob, { nocase: true }), tokens: list as string[] };
    });
}

// External links whose host a declared glob matches and that lack a token it requires.
const externalRelation: Make = (severity, expect) => {
    const policy = policyOf(expect);
    return {
        meta: {
            id: "links/external-rel/missing",
            severity,
            scope: "page",
            facts: ["html.links.external", "html.links.rel"],
            docs: "https://developers.google.com/search/docs/crawling-indexing/qualify-outbound-links",
            title: "External links lack the rel tokens the policy requires",
            rationale: "Search engines ask sites to mark paid links sponsored and user content ugc, and a link missing the tokens declared for its host may be read as passing ranking and risk a penalty. Only hosts matching the configured policy are checked.",
            fix: "Add the rel tokens the policy names, as sponsored on paid links and ugc on user content, rather than nofollow on every external link.",
            expect: expect as Record<string, unknown> | undefined,
        },
        check(page: Facts) {
            if (!page.html || policy.length === 0) return;
            const findings: Finding[] = [];
            const links = page.html.links;
            const scopes: [string | undefined, [string, string[]][]][] = [
                [undefined, links.external.map((href) => [href, links.rel?.[href] ?? []])],
                ...new Set(policy.flatMap(({ region }) => (region === undefined ? [] : [region]))).values().map((region): [string, [string, string[]][]] => [region, Object.entries(links.regions?.[region] ?? {})]),
            ];
            for (const [region, hrefs] of scopes) {
                for (const [href, carried] of hrefs) {
                    const missing = [...new Set(policy.filter((entry) => entry.region === region && entry.isMatch(new URL(href).hostname)).flatMap(({ tokens }) => tokens))].filter((token) => !carried.includes(token));
                    if (missing.length === 0) continue;
                    log.debug({ rule: "links/external-rel/missing", url: page.url.href, href, region, carried, missing }, "external link lacks declared rel");
                    findings.push({
                        rule: "links/external-rel/missing",
                        severity,
                        scope: "page",
                        url: page.url.href,
                        group: page.group,
                        ...said("a link lacks the rel tokens declared for its host"),
                        data: { [page.url.href]: { href, missing: missing.join(" "), ...(carried.length > 0 && { carried: carried.join(" ") }), ...(region !== undefined && { region }) } },
                        value: { href, missing, ...(region !== undefined && { region }) },
                    });
                }
            }
            return findings;
        },
    };
};

export const relationRules: Record<string, Make> = {
    "links/internal-nofollow/present": internalNofollow,
    "links/external-rel/missing": externalRelation,
};
