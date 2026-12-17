// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { randomUUID } from "node:crypto";
import { load } from "cheerio";
import { getDomain } from "tldts";
import { reason } from "../crawl/fetch.ts";
import { edgeName, servedBy } from "../crawl/edges.ts";
import { RobotsDisallowed, type Probe } from "../crawl/probe.ts";
import type { Facts } from "../facts/types.ts";
import { log } from "../logger.ts";
import { said } from "../rules/message.ts";
import type { Finding, Make } from "../rules/types.ts";
import { FILE } from "../rules/url.ts";
import { OfflineMiss } from "../cache/index.ts";
import { evidence } from "../facts/read-note.ts";
import { judged } from "./profile-links.ts";
import { type SiteContext, type SiteExtractor, type Plugin } from "./types.ts";

// Stack trace shapes of the common server runtimes.
const TRACE = /Traceback \(most recent call last\)|^\s+at \S.*:\d+:\d+\)?$|Stack trace:|Exception in thread|Fatal error: .* on line \d+/m;

// Languages `/` is fetched in; spread across scripts and directions so one special-cased locale shows.
const LANGUAGES = ["en", "uk", "ja", "ar"];

// Codings `/` should be offered in, each asked for alone.
const CODINGS = ["br", "zstd", "gzip"];

// A response’s media type without parameters.
export function mediaType(answer: Probe): string {
    return (
        String(answer.headers["content-type"] ?? "")
            .split(";", 1)[0]
            ?.trim()
            .toLowerCase() ?? ""
    );
}

// The answer to a random path, logged so an owner can find it in their access log.
const notFound: SiteExtractor = {
    id: "not-found",
    per: "origin",
    async extract(origin, context) {
        const url = `${origin}/spiderlint-${randomUUID()}`;
        log.info({ url }, "missing page probed");
        const answer = await context.fetch(url, { redirect: "manual" });
        const server = answer.headers.server;
        const location = answer.headers.location;
        return { url, status: answer.status, "content-type": mediaType(answer), bytes: Buffer.byteLength(answer.body), trace: TRACE.test(answer.body), ...(typeof server === "string" && { server }), ...(typeof location === "string" && { location }) };
    },
};

// The first answer of plain http on the origin’s host, and whether it redirects to `https://<host>/`; an onion or I2P service is skipped.
const entry: SiteExtractor = {
    id: "entry",
    per: "origin",
    async extract(origin, context) {
        const { protocol, hostname, host } = new URL(origin);
        if (hostname.endsWith(".onion") || hostname.endsWith(".i2p")) return;
        const url = `http://${protocol === "http:" ? host : hostname}/`;
        try {
            const answer = await context.fetch(url, { redirect: "manual" });
            const location = answer.headers.location;
            const target = typeof location === "string" && URL.canParse(location, url) ? new URL(location, url).href : undefined;
            log.debug({ url, status: answer.status, target }, "plain http entry probed");
            return { url, status: answer.status, https: target === `https://${hostname}/`, ...(target && { location: target }) };
        } catch (error) {
            if (error instanceof RobotsDisallowed) throw error;
            log.debug({ url, error: reason(error) }, "plain http entry unreachable");
            return { url, error: reason(error) };
        }
    },
};

// Hops an entry variant is followed through by hand.
const MAX_ENTRY_HOPS = 5;

// Statuses a moved entry may answer with.
const PERMANENT = new Set([301, 308]);

// One entry variant: the `[status, location]` hops, the URL it ends on, whether its name resolves at all, and the 5xx that stopped it.
export interface Variant {
    url: string;
    chain: [number, string][];
    final: string;
    resolves: boolean;
    error?: string;
    status?: number;
    edge?: string;
}

// The error of a variant that kept redirecting, which says nothing about whether its host answers.
const LOOPED = `more than ${MAX_ENTRY_HOPS} hops`;

// Cloudflare’s own 5xx statuses, each by what failed between the edge and the origin.
export const EDGE_STATUS: Record<number, string> = {
    520: "the origin sent an empty or unexpected response",
    521: "the origin refused the connection",
    522: "the connection to the origin timed out",
    523: "the origin is unreachable",
    524: "the origin took too long to answer",
    525: "the TLS handshake with the origin failed",
    526: "the origin’s certificate is not valid",
};

// `hostname` with its `www.` label added to an apex or stripped from `www.<apex>`; any other name has none.
export function swapped(hostname: string): string | undefined {
    const domain = getDomain(hostname, { allowPrivateDomains: true });
    if (!domain) return undefined;
    if (hostname === domain) return `www.${domain}`;
    return hostname === `www.${domain}` ? domain : undefined;
}

// Where an answer sends its reader: a 3xx `Location`, or a 2xx HTML meta refresh.
function sentTo(answer: Probe, url: string): string | undefined {
    const location = answer.headers.location;
    const isMoved = answer.status >= 300 && answer.status < 400 && typeof location === "string";
    const refresh = !isMoved && answer.status >= 200 && answer.status < 300 && mediaType(answer) === "text/html" ? load(answer.body)('meta[http-equiv="refresh" i]').attr("content") : undefined;
    const href = isMoved ? location : /url\s*=\s*['"]?([^'"\s]+)/i.exec(refresh ?? "")?.[1];
    return href && URL.canParse(href, url) ? new URL(href, url).href : undefined;
}

// `href` followed hop by hop; a name with no DNS answer does not resolve, and any other failure, TLS included, is its error.
async function walk(href: string, context: SiteContext): Promise<Variant> {
    const chain: Variant["chain"] = [];
    let url = href;
    try {
        for (let hop = 0; hop <= MAX_ENTRY_HOPS; hop += 1) {
            const answer = await context.delegated(url, { redirect: "manual" });
            const next = sentTo(answer, url);
            const edge = answer.status >= 500 ? servedBy(answer.headers) : undefined;
            log.debug({ href, url, status: answer.status, next, hop, edge }, "entry variant hop");
            if (!next && answer.status >= 500) return { url: href, chain, final: url, resolves: true, error: `answers ${answer.status}`, status: answer.status, ...(edge && { edge }) };
            if (!next) return { url: href, chain, final: url, resolves: true };
            chain.push([answer.status, next]);
            url = next;
        }
        return { url: href, chain, final: url, resolves: true, error: LOOPED };
    } catch (error) {
        if (error instanceof RobotsDisallowed && !error.unreachable) throw error;
        const why = error instanceof RobotsDisallowed ? (error.unreachable as string) : reason(error);
        const isUnresolved = chain.length === 0 && /\bENOTFOUND\b/.test(why);
        log.debug({ href, url, hops: chain.length, isUnresolved, error: why }, "entry variant stopped");
        const status = error instanceof RobotsDisallowed ? error.status : undefined;
        const edge = error instanceof RobotsDisallowed ? error.edge : undefined;
        return { url: href, chain, final: url, resolves: !isUnresolved, ...(!isUnresolved && { error: why }), ...(status !== undefined && { status }), ...(edge && { edge }) };
    }
}

// A URL’s path and query.
function pathOf(href: string): string {
    const { pathname, search } = new URL(href);
    return pathname + search;
}

// Whether a variant takes one hop, or the two HSTS preload asks for: http to https on its own host first.
function isShort(variant: Variant): boolean {
    const [first] = variant.chain;
    return variant.chain.length <= 1 || (variant.chain.length === 2 && variant.url.startsWith("http:") && first?.[1] === variant.url.replace(/^http:/, "https:"));
}

// Whether a variant is sent from https to plain http anywhere on its way.
function isDowngraded(variant: Variant): boolean {
    const steps = [variant.url, ...variant.chain.map(([, location]) => location)];
    return steps.some((step, index) => step.startsWith("https:") && steps[index + 1]?.startsWith("http:"));
}

// Every entry variant of the origin: http and https, on its host and its `www.` twin, at `/` and at the seed path with a marked query.
const variants: SiteExtractor = {
    id: "variants",
    per: "origin",
    async extract(origin, context) {
        const { protocol, hostname, port } = new URL(origin);
        if (hostname.endsWith(".onion") || hostname.endsWith(".i2p")) return;
        const hosts = [hostname, swapped(hostname) ?? []].flat();
        const schemes = port ? [protocol] : ["http:", "https:"];
        const seed = context.pages.find((page) => page.crawl["discovered-via"] === "seed") ?? context.pages[0];
        const deep = `${seed?.url.pathname ?? "/"}?spiderlint=${randomUUID()}`;
        const urls = [...new Set(["/", deep].flatMap((path) => hosts.flatMap((host) => schemes.map((scheme) => `${scheme}//${host}${port ? `:${port}` : ""}${path}`))))];
        log.info({ origin, urls }, `${urls.length} entry variants of ${origin} probed`);
        const settled = await Promise.all(
            urls.map(async (url) => {
                try {
                    return await walk(url, context);
                } catch (error) {
                    if (!(error instanceof RobotsDisallowed)) throw error;
                    log.info({ url, error: reason(error) }, "robots.txt withholds the entry variant");
                    return;
                }
            }),
        );
        const probes = settled.filter((variant) => variant !== undefined);
        const landed = probes.filter((variant) => variant.resolves && !variant.error);
        return {
            probes,
            unresolved: [...new Set(probes.filter((variant) => !variant.resolves).map((variant) => new URL(variant.url).hostname))],
            long: landed.filter((variant) => !isShort(variant)).map((variant) => variant.url),
            temporary: probes.filter((variant) => variant.chain.some(([status]) => !PERMANENT.has(status))).map((variant) => variant.url),
            dropped: landed.filter((variant) => pathOf(variant.final) !== pathOf(variant.url)).map((variant) => variant.url),
            downgraded: probes.filter((variant) => isDowngraded(variant)).map((variant) => variant.url),
        };
    },
};

// The origin `subject`’s variants must land on: the configured canonical origin its pages twin to when that is on its host or `www.` twin, else itself.
export function canonicalOf(subject: string, pages: readonly Facts[]): { origin: string; isConfigured: boolean } {
    const twin = pages.find((page) => page.url.origin === subject && page.url.twin)?.url.twin;
    const { hostname } = new URL(subject);
    const candidate = twin ? new URL(twin).origin : subject;
    const isConfigured = [hostname, swapped(hostname)].includes(new URL(candidate).hostname) && twin !== undefined;
    return { origin: isConfigured ? candidate : subject, isConfigured };
}

// Variant hosts whose every variant resolves yet fails, each with its variants; a host that answers once is not one.
export function brokenHosts(probes: readonly Variant[]): Map<string, Variant[]> {
    const byHost = Map.groupBy(probes, (variant) => new URL(variant.url).hostname);
    const broken = new Map(byHost.entries().filter(([, variants]) => variants.every((variant) => variant.resolves && variant.error !== undefined && variant.error !== LOOPED)));
    log.debug({ hosts: byHost.keys().toArray(), broken: broken.keys().toArray() }, "entry hosts judged for answering");
    return broken;
}

// The sentence of a host that does not answer: a Cloudflare status by its meaning, another status by the edge that sent it, or the network error.
function brokenSaid(host: string, variant: Variant): Pick<Finding, "message" | "text" | "variables"> {
    const meaning = variant.status === undefined ? undefined : EDGE_STATUS[variant.status];
    if (meaning) return said("{host} does not answer: Cloudflare answers {status}, {meaning}", { host, status: String(variant.status), meaning: { name: meaning } });
    if (variant.status !== undefined && variant.edge) return said("{host} does not answer: {edge} answers {status}", { host, edge: edgeName(variant.edge), status: String(variant.status) });
    if (variant.status !== undefined) return said("{host} does not answer: it answers {status}", { host, status: String(variant.status) });
    return said("{host} does not answer: {error}", { host, error: variant.error ?? "" });
}

// One finding per variant host that resolves yet never answers, so redirect advice is not given for a host that is down.
const wwwBroken: Make = (severity) => ({
    meta: {
        id: "origin/www/broken",
        severity,
        scope: "site",
        facts: ["site.origins.*.variants.probes"],
        docs: "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/",
        title: "A host that resolves in DNS does not answer",
        rationale: "Visitors and search engines who reach the www or apex host get an error or a timeout, and redirect advice is pointless until the server answers. Judged once per origin.",
        fix: "Repair the server behind the host so it answers and redirects to the canonical origin, or remove the host’s DNS records.",
    },
    check(_pages, _group, site) {
        return Object.entries(site?.origins ?? {}).flatMap(([subject, facts]): Finding[] =>
            [...brokenHosts((facts.variants as { probes: Variant[] } | undefined)?.probes ?? [])].map(([host, variants]) => {
                const [first] = variants as [Variant, ...Variant[]];
                log.info({ rule: "origin/www/broken", subject, host, status: first.status, error: first.error }, "entry host does not answer");
                return { rule: "origin/www/broken", severity, scope: "site", url: new URL(first.url).origin, ...brokenSaid(host, first), data: { [subject]: { host } }, locations: variants.map((variant) => `${variant.url} → ${variant.error}`), value: variants };
            }),
        );
    },
});

// One finding per origin naming each resolving variant on an answering host that fails or ends off the canonical origin.
const hostCanonical: Make = (severity) => ({
    meta: {
        id: "origin/canonical-host/mismatch",
        severity,
        scope: "site",
        facts: ["site.origins.*.variants.probes"],
        docs: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
        title: "Entry variants do not all lead to one canonical origin",
        rationale: "When http, https, www and the bare domain each serve the site, search engines split ranking across copies and visitors land on inconsistent addresses. Judged once per origin.",
        fix: "Redirect every http, https, www and apex variant to the one canonical origin with a 301 or 308.",
    },
    check(pages, _group, site) {
        const origins = Object.entries(site?.origins ?? {}).filter(([, facts]) => facts.variants !== undefined);
        if (origins.length === 0) return;
        return origins.flatMap(([subject, facts]): Finding[] => {
            const { origin: canonical, isConfigured } = canonicalOf(subject, pages);
            const { probes } = facts.variants as { probes: Variant[] };
            const broken = brokenHosts(probes);
            const astray = probes.filter((variant) => variant.resolves && !broken.has(new URL(variant.url).hostname) && (variant.error !== undefined || new URL(variant.final).origin !== canonical));
            log.debug({ rule: "origin/canonical-host/mismatch", subject, canonical, isConfigured, astray: astray.length, broken: broken.keys().toArray() }, "entry variants judged");
            return astray.length === 0
                ? []
                : [
                      {
                          rule: "origin/canonical-host/mismatch",
                          severity,
                          scope: "site",
                          url: subject,
                          ...said(isConfigured ? "entry variants do not land on {canonical}, the canonical origin you configured" : "entry variants do not land on {canonical}, the audited origin, since no canonical origin is configured", { canonical }),
                          data: { [subject]: { canonical } },
                          locations: astray.map((variant) => `${variant.url} → ${variant.error ?? variant.final}`),
                          value: astray,
                      },
                  ];
        });
    },
});

// Where `/` lands in each probed language, and how many distinct URLs that makes.
const locale: SiteExtractor = {
    id: "locale",
    per: "origin",
    async extract(origin, context) {
        const languages: Record<string, string> = {};
        for (const language of LANGUAGES) {
            const answer = await context.fetch(`${origin}/`, { headers: { "accept-language": language }, redirect: "follow" });
            languages[language] = answer.url;
        }
        const distinct = new Set(Object.values(languages)).size;
        log.debug({ origin, distinct }, "locale redirects probed");
        return { languages, distinct };
    },
};

// The size of `/` uncompressed, and which of the codings it is served in when a request accepts only that one.
const encodings: SiteExtractor = {
    id: "encodings",
    per: "origin",
    async extract(origin, context) {
        const url = `${origin}/`;
        const plain = await context.fetch(url, { headers: { "accept-encoding": "identity" }, redirect: "manual" });
        if (plain.status < 200 || plain.status > 299) return { url, status: plain.status };
        const served: string[] = [];
        for (const coding of CODINGS) {
            const answer = await context.fetch(url, { headers: { "accept-encoding": coding }, redirect: "manual" });
            const isServed =
                String(answer.headers["content-encoding"] ?? "")
                    .trim()
                    .toLowerCase() === coding;
            log.debug({ url, coding, status: answer.status, isServed }, "encoding probed");
            if (isServed) served.push(coding);
        }
        return { url, status: plain.status, "content-type": mediaType(plain), bytes: Buffer.byteLength(plain.body), served };
    },
};

// A header’s first value, if any.
function first(value: string | string[] = []): string | undefined {
    return [value].flat()[0];
}

// The conditional request a response’s validator allows, if it carries one.
function conditionOf(headers: Record<string, string | string[]>): { headers: Record<string, string>; validator: "etag" | "last-modified" } | undefined {
    const etag = first(headers.etag);
    if (etag) return { headers: { "if-none-match": etag }, validator: "etag" };
    const modified = first(headers["last-modified"]);
    return modified ? { headers: { "if-modified-since": modified }, validator: "last-modified" } : undefined;
}

// The crawled seed page, else `/` fetched once, asked again with the validator it answered with, and once more with fresh validators when it changed meanwhile.
const revalidation: SiteExtractor = {
    id: "revalidation",
    per: "origin",
    async extract(origin, context) {
        const seed = context.pages.find((page) => page.crawl["discovered-via"] === "seed");
        const url = seed?.url.href ?? `${origin}/`;
        const answer = seed ? { status: seed.http.status, headers: seed.http.headers } : await context.fetch(url, { redirect: "manual" });
        const asked = conditionOf(answer.headers);
        log.debug({ url, status: answer.status, condition: asked?.headers }, "validator read");
        if (!asked || answer.status < 200 || answer.status > 299) return { url, status: answer.status };
        const repeat = await context.fetch(url, { headers: asked.headers, redirect: "manual" });
        log.debug({ url, condition: asked.headers, status: repeat.status }, "conditional request probed");
        if (repeat.status === 304) return { url, status: answer.status, validator: asked.validator, repeat: repeat.status };
        const fresh = await context.fetch(url, { redirect: "manual" });
        const retried = fresh.status >= 200 && fresh.status <= 299 ? conditionOf(fresh.headers) : undefined;
        log.debug({ url, status: fresh.status, condition: retried?.headers }, "fresh validator read");
        if (!retried) return { url, status: answer.status, validator: asked.validator, repeat: repeat.status };
        const retry = await context.fetch(url, { headers: retried.headers, redirect: "manual" });
        log.debug({ url, condition: retried.headers, status: retry.status }, "conditional request retried");
        return { url, status: answer.status, validator: retried.validator, repeat: retry.status, retried: true };
    },
};

// The answer to `/favicon.ico`.
const favicon: SiteExtractor = {
    id: "favicon",
    per: "origin",
    async extract(origin, context) {
        const answer = await context.fetch(`${origin}/favicon.ico`, { redirect: "follow" });
        return { url: answer.url, status: answer.status, "content-type": mediaType(answer) };
    },
};

// Policy files granting cross-origin reads to Flash and Acrobat, and the pattern of a grant to any origin.
const POLICIES: Record<string, RegExp> = {
    "/crossdomain.xml": /<allow-(?:access|http-request-headers)-from\s[^>]*\bdomain\s*=\s*["']\*["']/i,
    "/clientaccesspolicy.xml": /<domain\s[^>]*\buri\s*=\s*["'](?:https?:\/\/)?\*["']/i,
};

// The policy files that answer 2xx and grant every origin.
const crossDomain: SiteExtractor = {
    id: "cross-domain",
    per: "origin",
    async extract(origin, context) {
        const open: string[] = [];
        for (const [path, grant] of Object.entries(POLICIES)) {
            const answer = await context.fetch(`${origin}${path}`, { redirect: "manual" });
            const isOpen = answer.status >= 200 && answer.status <= 299 && grant.test(answer.body);
            log.debug({ origin, path, status: answer.status, isOpen }, "cross-domain policy probed");
            if (isOpen) open.push(path);
        }
        return { open };
    },
};

// Most crawled pages whose other trailing-slash form is asked for, and most per group.
const TWINS_MAX = 20;
const TWINS_PER_GROUP = 2;

// `pathname` with its trailing slash added or removed.
function toggled(pathname: string): string {
    return pathname.endsWith("/") ? pathname.slice(0, -1) : `${pathname}/`;
}

// A document title, whitespace collapsed.
function titleOf(body: string): string {
    return load(body)("title").first().text().replaceAll(/\s+/g, " ").trim();
}

// Whether a crawled page is a directory-like 2xx HTML page whose slash form can be swapped.
function isSwappable(page: Facts): boolean {
    const { pathname, search } = page.url;
    return page.http.status >= 200 && page.http.status <= 299 && page.html !== undefined && pathname !== "/" && search === "" && !FILE.test(pathname) && !pathname.startsWith("/.well-known/");
}

// Each sampled page's other trailing-slash form, and the pages whose twin answers 2xx with the same title.
const slashTwins: SiteExtractor = {
    id: "slash-twins",
    per: "origin",
    crawled: true,
    async extract(origin, context) {
        const swappable = context.pages.filter((page) => isSwappable(page));
        const sampled = Map.groupBy(swappable, (page) => page.group)
            .values()
            .flatMap((members) => members.slice(0, TWINS_PER_GROUP))
            .take(TWINS_MAX)
            .toArray();
        log.debug({ origin, swappable: swappable.length, sampled: sampled.length }, "slash twins sampled");
        const duplicated: string[] = [];
        for (const page of sampled) {
            const twin = new URL(page.url.href);
            twin.pathname = toggled(twin.pathname);
            try {
                const answer = await context.fetch(twin.href, { redirect: "manual" });
                const isDuplicate = answer.status >= 200 && answer.status <= 299 && mediaType(answer) === "text/html" && titleOf(answer.body) === (page.html?.title ?? "").replaceAll(/\s+/g, " ").trim();
                log.debug({ url: page.url.href, twin: twin.href, status: answer.status, isDuplicate }, "slash twin probed");
                if (isDuplicate) duplicated.push(`${page.url.href} ↔ ${twin.href}`);
            } catch (error) {
                if (!(error instanceof RobotsDisallowed)) throw error;
                log.info({ twin: twin.href, error: reason(error) }, "robots.txt withholds the slash twin");
            }
        }
        return { sampled: sampled.length, duplicated };
    },
};

// Most `rel=me` profiles one origin’s pages name that are asked to link back.
const REL_ME_MAX = 8;

// A URL without its fragment and trailing slash, so a profile’s link compares with a page.
function bare(href: string): string {
    const url = new URL(href);
    url.hash = "";
    return url.href.replace(/\/$/, "");
}

// Each `rel=me` profile on another origin, and whether its page names one of ours back with `rel=me`.
const meProfiles: SiteExtractor = {
    id: "rel-me",
    per: "origin",
    crawled: true,
    cached: false,
    async extract(origin, context) {
        const ours = new Set([`${origin}/`, ...context.pages.map((page) => page.url.href)].map((href) => bare(href)));
        const declared: Record<string, string[]> = {};
        for (const page of context.pages) {
            const hrefs = page.html?.rels.me ?? [];
            for (const href of hrefs) {
                if (!URL.canParse(href) || !/^https?:$/.test(new URL(href).protocol) || new URL(href).origin === origin) continue;
                declared[href] = [...new Set([...(declared[href] ?? []), page.url.href])];
            }
        }
        const targets = Object.keys(declared).slice(0, REL_ME_MAX);
        log.debug({ origin, declared: Object.keys(declared).length, targets: targets.length }, "rel=me profiles collected");
        if (targets.length === 0) return;
        const unverified: string[] = [];
        const unreachable: string[] = [];
        const fetched: Record<string, { status: number; at: string; cached?: true; revalidated?: true }> = {};
        for (const target of targets) {
            try {
                const answer = await context.cached(target);
                fetched[target] = { status: answer.status, at: answer.at, ...(answer.cached && { cached: answer.cached }), ...(answer.revalidated && { revalidated: answer.revalidated }) };
                const $ = load(answer.body);
                const back = $("a[rel][href], link[rel][href]")
                    .filter((_, element) => /(?:^|\s)me(?:\s|$)/i.test(String($(element).attr("rel"))))
                    .map((_, element) => String($(element).attr("href")))
                    .get();
                const isBack = back.some((href) => URL.canParse(href, answer.url) && ours.has(bare(new URL(href, answer.url).href)));
                log.debug({ origin, target, status: answer.status, links: back.length, isBack }, "rel=me profile probed");
                if (answer.status < 200 || answer.status > 299) unreachable.push(target);
                else if (!isBack) unverified.push(target);
            } catch (error) {
                if (error instanceof OfflineMiss) throw error;
                log.debug({ origin, target, error: reason(error) }, "rel=me profile unreachable");
                unreachable.push(target);
            }
        }
        return { targets, unverified, unreachable, declared: Object.fromEntries(targets.map((target) => [target, declared[target]])), fetched };
    },
};

// One finding per origin naming every `rel=me` profile whose page does not link back, filed on the pages that declare them.
const meBackLink: Make = (severity) => ({
    meta: {
        id: "links/rel-me-backlink/missing",
        severity,
        scope: "site",
        facts: ["site.origins.*.rel-me.unverified"],
        docs: "https://microformats.org/wiki/rel-me",
        title: "A rel=me profile’s HTML does not link back to the site",
        rationale: "Services such as Mastodon only verify a profile when it links back, so the visitor sees no verified badge. The profile is read as plain HTML, so a link a script adds is not seen.",
        fix: "Link each rel=me profile back to the site, marked rel=me where the profile allows it; a link a script adds after load is not seen.",
    },
    check(pages, _group, site) {
        const verdicts = judged(pages);
        const origins = Object.entries(site?.origins ?? {}).filter(([, facts]) => facts["rel-me"] !== undefined);
        if (origins.length === 0) return;
        return origins.flatMap(([subject, facts]): Finding[] => {
            const { unverified, declared, fetched } = facts["rel-me"] as { unverified: string[]; declared?: Record<string, string[]>; fetched?: Record<string, { at: string; cached?: true; revalidated?: true }> };
            log.debug({ rule: "links/rel-me-backlink/missing", subject, unverified: unverified.length }, "rel=me profiles judged");
            const profiles = unverified.filter((profile) => !verdicts.has(bare(profile)));
            if (profiles.length === 0) return [];
            const pages = [...new Set(profiles.flatMap((profile) => declared?.[profile] ?? [subject]))];
            const reads = profiles.flatMap((profile) => {
                const seen = fetched?.[profile];
                return seen ? [evidence("profiles", profile, seen, "http")] : [];
            });
            return [{ rule: "links/rel-me-backlink/missing", severity, scope: "site", url: subject, ...said("Not every rel=me profile links back to the site"), data: { [subject]: { profiles: profiles.join(", ") } }, ...(reads.length > 0 && { evidence: reads }), value: profiles, urls: pages }];
        });
    },
});

// Checks made once per origin rather than per page.
export default {
    name: "origin",
    rules: { "origin/canonical-host/mismatch": hostCanonical, "origin/www/broken": wwwBroken, "links/rel-me-backlink/missing": meBackLink },
    sites: [notFound, entry, variants, locale, encodings, favicon, revalidation, crossDomain, slashTwins, meProfiles],
    presets: {
        origin: {
            description: "Once per origin: missing pages, error pages, entry variants, language redirects, compression, favicon, revalidation, cross-domain policies",
            rules: {
                "origin/soft-404/present": {
                    fact: "site.origins.*.not-found.status",
                    expect: { enum: [404, 410] },
                    message: "a missing page answers {got}, not 404 or 410",
                    severity: "warning",
                    score: 5.8,
                    docs: "https://developers.google.com/search/docs/crawling-indexing/http-network-errors#soft-404-errors",
                    title: "Missing pages answer 200 instead of 404 or 410",
                    rationale: "Search engines index error pages as real content, and visitors and crawlers cannot tell a dead link from a live page. A random missing URL is requested once per origin.",
                    fix: "Return 404 or 410 for missing pages instead of 200 with a soft-404 body.",
                },
                "origin/error-page/disclosing": {
                    fact: "site.origins.*.not-found",
                    expect: { properties: { "content-type": { const: "text/html" }, bytes: { minimum: 1 }, trace: { const: false }, server: { not: { pattern: String.raw`\d+\.\d+` } } } },
                    when: { "site.origins.*.not-found.status": { enum: [404, 410] } },
                    message: "the not-found page is not plain HTML free of stack traces and server versions (got {got})",
                    severity: "warning",
                    score: 5,
                    docs: "https://owasp.org/www-community/Improper_Error_Handling",
                    title: "The not-found page exposes a stack trace or server version",
                    rationale: "A stack trace or a version number tells attackers exactly which software and flaws to target. Only judged when the missing-page request answers 404 or 410.",
                    fix: "Serve a plain HTML 404 page with no server version or stack trace.",
                },
                "origin/https-redirect/missing": {
                    fact: "site.origins.*.entry",
                    expect: { required: ["status", "https"], properties: { status: { enum: [301, 308] }, https: { const: true } } },
                    message: "plain http does not redirect to https in one permanent hop (got {got}); deprecated, see origin/canonical-host/mismatch",
                    severity: "off",
                    docs: "https://developer.mozilla.org/docs/Web/HTTP/Guides/Redirections",
                    title: "Plain http does not redirect to https in one permanent hop",
                    rationale: "Visitors who type or follow an http address stay unencrypted or take a detour. Superseded by the canonical-origin check and off by default.",
                    fix: "Redirect every http request to https with a 301 or 308, preserving the URL.",
                },
                "origin/canonical-host/mismatch": { severity: "warning", score: 5.6 },
                "origin/www/broken": { severity: "warning", score: 5.6 },
                "origin/entry-redirect/excessive": {
                    fact: "site.origins.*.variants.long",
                    expect: { maxItems: 0 },
                    message: "entry variants take more than one hop, or two not starting http to https on the same host: {got}",
                    severity: "warning",
                    score: 4.8,
                    docs: "https://hstspreload.org/#deployment-recommendations",
                    title: "Entry variants take more than one redirect hop",
                    rationale: "Each extra redirect adds a round trip before the page starts loading, and search engines may stop following a long chain. Judged once per origin.",
                    fix: "Redirect each variant straight to the canonical origin, or first to https on its own host and then there.",
                },
                "origin/entry-redirect/temporary": {
                    fact: "site.origins.*.variants.temporary",
                    expect: { maxItems: 0 },
                    message: "entry variants redirect with a temporary status or a meta refresh: {got}",
                    severity: "warning",
                    score: 4.6,
                    docs: "https://developers.google.com/search/docs/crawling-indexing/301-redirects#permanent-server-side",
                    title: "Entry variants redirect with a temporary status",
                    rationale: "A 302, a 307 or a meta refresh tells search engines the move is not permanent, so they keep indexing the old address. Judged once per origin.",
                    fix: "Answer every entry variant with 301 or 308, never 302, 307 or a meta refresh.",
                },
                "origin/entry-redirect-path/missing": {
                    fact: "site.origins.*.variants.dropped",
                    expect: { maxItems: 0 },
                    message: "entry variants lose the requested path or query on the way: {got}",
                    severity: "warning",
                    score: 5.4,
                    docs: "https://developer.mozilla.org/docs/Web/HTTP/Guides/Redirections",
                    title: "Entry redirects drop the requested path or query",
                    rationale: "A visitor who follows a deep link or a bookmark through http or www ends on the home page instead of the page they wanted. Judged once per origin.",
                    fix: "Carry the request path and query into the Location of every entry redirect.",
                },
                "origin/entry-redirect/insecure": {
                    fact: "site.origins.*.variants.downgraded",
                    expect: { maxItems: 0 },
                    message: "entry variants are sent from https back to plain http: {got}",
                    severity: "error",
                    score: 9,
                    docs: "https://developer.mozilla.org/docs/Web/Security/Practical_implementation_guides/TLS#http_redirections",
                    title: "A redirect sends visitors from https back to plain http",
                    rationale: "The visitor’s connection drops from encrypted to unencrypted, so anyone on the network can read or alter the page. Judged once per origin.",
                    fix: "Never redirect an https request to an http URL.",
                },
                "origin/www/unreachable": {
                    fact: "site.origins.*.variants.unresolved",
                    expect: { maxItems: 0 },
                    message: "no DNS answer for the entry host {got}; make sure that is deliberate",
                    severity: "hint",
                    score: 0.7,
                    docs: "https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes",
                    title: "The www or apex host has no DNS answer",
                    rationale: "Visitors who type the address with or without www get an error instead of the site. A hint only, since a missing variant can be deliberate.",
                    fix: "Publish an A or AAAA record for the www or apex host and redirect it to the canonical origin.",
                },
                "origin/locale-redirect/present": {
                    fact: "site.origins.*.locale.distinct",
                    expect: { const: 1 },
                    message: "/ lands on {got} different URLs depending on Accept-Language",
                    severity: "warning",
                    score: 4.4,
                    docs: "https://developers.google.com/search/docs/specialty/international/locale-adaptive-pages",
                    title: "The home page redirects by Accept-Language",
                    rationale: "Visitors and crawlers asking in different languages are sent to different URLs, so search engines may only ever see one of them. Judged once per origin.",
                    fix: "Serve the same content for every language unless the page has language-specific alternates.",
                },
                "origin/compression/missing": {
                    fact: "site.origins.*.encodings.served",
                    expect: { allOf: [{ contains: { const: "br" } }, { contains: { const: "zstd" } }, { contains: { const: "gzip" } }] },
                    when: { "site.origins.*.encodings.bytes": { minimum: 1024 }, "site.origins.*.encodings.content-type": { pattern: String.raw`^(text/|application/xhtml\+xml)` } },
                    message: "/ is served only with {got}; offer br, zstd and gzip, each to the clients that ask for it",
                    severity: "info",
                    score: 2.4,
                    docs: "https://developer.mozilla.org/docs/Web/HTTP/Headers/Accept-Encoding",
                    title: "The home page is not offered in br, zstd and gzip",
                    rationale: "Missing compression makes every visitor download more bytes, which is slowest on mobile connections. Only a text page of 1 KiB or more is judged.",
                    fix: "Configure the server to compress text responses with br, zstd and gzip.",
                },
                "origin/favicon/invalid": {
                    fact: "site.origins.*.favicon",
                    expect: { required: ["status", "content-type"], properties: { status: { minimum: 200, maximum: 299 }, "content-type": { pattern: "^image/" } } },
                    message: "/favicon.ico is not an image (got {got})",
                    severity: "info",
                    score: 2.2,
                    docs: "https://developers.google.com/search/docs/appearance/favicon-in-search",
                    title: "/favicon.ico is not an image",
                    rationale: "Browsers and crawlers request /favicon.ico by default, so an HTML error page there leaves a missing icon and wastes a request.",
                    fix: "Serve /favicon.ico as a real image (PNG, ICO, or SVG).",
                },
                "origin/revalidation/broken": {
                    fact: "site.origins.*.revalidation.repeat",
                    expect: { const: 304 },
                    when: { "site.origins.*.revalidation.validator": { type: "string" } },
                    message: "a conditional request for the seed page answers {got}, not 304 Not Modified",
                    severity: "info",
                    score: 1.8,
                    docs: "https://developer.mozilla.org/docs/Web/HTTP/Guides/Conditional_requests",
                    title: "A conditional request is not answered with 304 Not Modified",
                    rationale: "Without 304 replies every repeat visit and every crawler re-downloads the whole page. Only judged when the page carries a validator such as an ETag.",
                    fix: "Answer a request whose If-None-Match or If-Modified-Since still matches with 304 and no body.",
                },
                "origin/slash-redirect/missing": {
                    fact: "site.origins.*.slash-twins.duplicated",
                    expect: { maxItems: 0 },
                    message: "a page answers 2xx with the same title under both trailing-slash forms: {got}",
                    severity: "warning",
                    score: 5.2,
                    docs: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
                    title: "A page answers under both trailing-slash forms with the same title",
                    rationale: "Two addresses for one page split links and search ranking between them and create duplicate content. Judged once per origin.",
                    fix: "Redirect the trailing-slash form you do not use to the one you do with a 301 or 308.",
                },
                "origin/cross-domain-policy/insecure": {
                    fact: "site.origins.*.cross-domain.open",
                    expect: { maxItems: 0 },
                    message: "a cross-domain policy file lets any origin read the site as its visitor: {got}",
                    severity: "warning",
                    score: 5.2,
                    docs: "https://www.adobe.com/devnet-docs/acrobatetk/tools/AppSec/xdomain.html",
                    title: "A cross-domain policy file lets any origin read the site",
                    rationale: "A wildcard policy lets a page on any other site make Flash or Silverlight requests as the visitor and read the answers. Judged once per origin.",
                    fix: "Delete crossdomain.xml and clientaccesspolicy.xml, or list only the domains that need access.",
                },
            },
        },
    },
} satisfies Plugin;
