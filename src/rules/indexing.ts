// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import type { Facts } from "../facts/types.ts";
import { log } from "../logger.ts";
import { resolve } from "./builtin.ts";
import { said } from "./message.ts";
import type { Make } from "./types.ts";

// One robots directive and the declaration it came from.
interface Directive {
    name: string;
    value?: string;
    source: string;
}

// Directive names that take a value, so a `name: value` entry is not read as a bot scope.
const VALUED = new Set(["max-snippet", "max-image-preview", "max-video-preview", "unavailable-after"]);

// The directives of one declaration that apply to Googlebot: a scope naming another bot drops its entries.
function directives(value: string | string[] | undefined, source: string, scope?: string): Directive[] {
    if (scope !== undefined && scope !== "googlebot") return [];
    const texts: string[] = typeof value === "string" ? [value] : (value ?? []);
    return texts
        .flatMap((text) => text.split(","))
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry.length > 0)
        .flatMap((entry) => one(entry, source));
}

// The directives one entry carries: a plain name, a valued name, or a bot scope over its rest.
function one(entry: string, source: string): Directive[] {
    const colon = entry.indexOf(":");
    return colon === -1 ? [{ name: entry, source }] : scoped(entry.slice(0, colon).trim(), entry.slice(colon + 1).trim(), source);
}

// The directives of a `head: rest` entry, a valued directive or a bot scope.
function scoped(head: string, rest: string, source: string): Directive[] {
    return VALUED.has(head) ? [{ name: head, value: rest, source }] : directives(rest, source, head);
}

// How large a max-image-preview value lets a preview be.
const PREVIEW: Record<string, number> = { none: 0, standard: 1, large: 2 };

// A snippet or video limit, where -1 is no limit and a smaller number is stricter; undefined when it is no integer.
function limit(value: string): number | undefined {
    if (!/^-?\d+$/.test(value)) return undefined;
    const number = Number(value);
    return number === -1 ? Infinity : Math.max(number, 0);
}

// The strictest value of `name` among `entries`, with the declaration that set it.
function strictest(entries: Directive[], name: string, rank: (value: string) => number | undefined): { value: string; source: string } | undefined {
    const ranked = entries
        .filter((entry) => entry.name === name && entry.value !== undefined)
        .map((entry) => ({ value: entry.value as string, source: entry.source, order: rank(entry.value as string) }))
        .filter((entry): entry is { value: string; source: string; order: number } => entry.order !== undefined)
        .toSorted((a, b) => a.order - b.order);
    const [worst] = ranked;
    return worst && { value: worst.value, source: worst.source };
}

// What Googlebot may show of a page, from every robots declaration on it.
const robotsPreview: Make = (severity) => ({
    meta: {
        id: "html/robots-preview",
        severity,
        scope: "page",
        facts: ["html.meta.robots", "html.meta.googlebot", "http.headers.x-robots-tag"],
        docs: "https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag",
        title: "The robots policy keeps search previews small",
        rationale:
            "A page without max-image-preview:large gets only a small thumbnail in Discover and image results, and a max-snippet or max-video-preview limit cuts what searchers see. The policy is <meta name=robots>, <meta name=googlebot> and X-Robots-Tag merged, the strictest value winning, and a page marked noindex, none or nosnippet is skipped.",
        fix: "Add max-image-preview:large, and set max-snippet and max-video-preview to -1, in <meta name=robots> or X-Robots-Tag.",
    },
    check(page: Facts) {
        const entries = [...directives(page.html?.meta.robots, "<meta name=robots>"), ...directives(page.html?.meta.googlebot, "<meta name=googlebot>", "googlebot"), ...directives(page.http.headers["x-robots-tag"], "X-Robots-Tag")];
        const names = new Set(entries.map((entry) => entry.name));
        const isHidden = names.has("noindex") || names.has("none") || names.has("nosnippet");
        log.debug({ rule: "html/robots-preview", url: page.url.href, directives: entries.length, isHidden }, "robots preview judged");
        if (isHidden) return;
        const findings = [];
        const image = strictest(entries, "max-image-preview", (value) => PREVIEW[value]);
        if (image?.value !== "large") {
            const got = image ? `${image.value} (${image.source})` : "unset";
            findings.push({ ...said("max-image-preview is {value}, so search previews stay small", { value: got }), data: { [page.url.href]: { got } }, value: image?.value });
        }
        const snippet = strictest(entries, "max-snippet", limit);
        if (snippet && Number.isFinite(limit(snippet.value) ?? Infinity)) {
            findings.push({ ...said("max-snippet is limited to {value} characters, from {source}", { value: snippet.value, source: snippet.source }), data: { [page.url.href]: { got: snippet.value } }, value: Number(snippet.value) });
        }
        const video = strictest(entries, "max-video-preview", limit);
        if (video && Number.isFinite(limit(video.value) ?? Infinity)) {
            findings.push({ ...said("max-video-preview is limited to {value} seconds, from {source}", { value: video.value, source: video.source }), data: { [page.url.href]: { got: video.value } }, value: Number(video.value) });
        }
        return findings.map((finding) => ({ rule: "html/robots-preview", severity, scope: "page" as const, url: page.url.href, group: page.group, ...finding }));
    },
});

// A noindex page whose canonical names another URL, sending search engines two contradicting signals.
const noindexCanonical: Make = (severity) => ({
    meta: {
        id: "html/noindex-canonical",
        severity,
        scope: "page",
        facts: ["robots.noindex", "html.canonical"],
        docs: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
        title: "A noindex page points its canonical at another URL",
        rationale: "noindex asks search engines to drop this page, while a canonical to another URL asks them to index that one in its place. On the same page the two conflict, and a page meant to disappear keeps passing its signals elsewhere. The page’s twin on the canonical origin counts as itself.",
        fix: "Drop noindex from a page you want indexed, or point the canonical at this page’s own URL.",
    },
    check(page: Facts) {
        if (!page.robots?.noindex || page.html?.canonical === undefined) return;
        const target = resolve(page.html.canonical, page.url.href);
        const here = [page.url.href, page.url.twin].flatMap((href) => (href ? [resolve(href, href)] : []));
        log.debug({ rule: "html/noindex-canonical", url: page.url.href, target, here }, "noindex canonical compared");
        return here.includes(target) ? [] : [{ rule: "html/noindex-canonical", severity, scope: "page" as const, url: page.url.href, group: page.group, ...said("a noindex page names {target} as canonical", { target }), data: { [page.url.href]: { got: target } }, value: page.html.canonical }];
    },
});

export const indexingRules: Record<string, Make> = {
    "html/robots-preview": robotsPreview,
    "html/noindex-canonical": noindexCanonical,
};
