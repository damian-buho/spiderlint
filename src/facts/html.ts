// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import type { CheerioCrawlingContext } from "crawlee";
import { isInScope, type Scope } from "../crawl/scope.ts";
import type { HtmlFacts, Rewritten } from "./types.ts";

// The crawler's own cheerio instance type, so the CJS and ESM typings never split.
type CheerioAPI = CheerioCrawlingContext["$"];

// Only these document types carry html.* facts and links to follow.
export const HTML_TYPES = new Set(["text/html", "application/xhtml+xml"]);

// First value wins on repeated meta names and og properties.
function firstAttribute($: CheerioAPI, selector: string, key: string): Record<string, string> {
    const out: Record<string, string> = {};
    $(selector).each((_, element) => {
        const name = String($(element).attr(key)).toLowerCase();
        out[name] ??= String($(element).attr("content"));
    });
    return out;
}

// Every `<meta name>` in order, so a repeated name keeps each `media` variant.
function metas($: CheerioAPI): HtmlFacts["metas"] {
    return $("meta[name][content]")
        .map((_, element) => {
            const media = $(element).attr("media");
            return { name: String($(element).attr("name")).toLowerCase(), content: String($(element).attr("content")), ...(media !== undefined && { media }) };
        })
        .get();
}

// Resolves every href against the page; unparsable ones are dropped.
function hrefs($: CheerioAPI, selector: string, page: URL): URL[] {
    return $(selector)
        .map((_, element) => {
            try {
                return new URL(String($(element).attr("href")), page);
            } catch {
                return;
            }
        })
        .get()
        .filter((url): url is URL => url !== undefined && /^https?:$/.test(url.protocol));
}

// The href resolved against the page, else as written.
function resolve(href: string, page: URL): string {
    try {
        return new URL(href, page).href;
    } catch {
        return href;
    }
}

const LINK_KEYS = ["rel", "type", "hreflang", "sizes", "media", "as", "crossorigin", "color"] as const;

// Rel tokens every `<a>` to an href carries, for hrefs whose every anchor carries one.
function anchorRels($: CheerioAPI, page: URL): Record<string, string[]> {
    const found = new Map<string, string[]>();
    for (const element of $("a[href]")) {
        const href = resolve(String($(element).attr("href")), page);
        const tokens = String($(element).attr("rel") ?? "")
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean);
        found.set(
            href,
            (found.get(href) ?? tokens).filter((token) => tokens.includes(token)),
        );
    }
    return Object.fromEntries([...found].filter(([href, tokens]) => tokens.length > 0 && /^https?:/.test(href)));
}

// Page regions a link policy can name, each with the ancestor selector that marks it.
export const REGIONS: Record<string, string> = { main: "main", nav: "nav", header: "header", footer: "footer", aside: "aside", article: "article", comments: '[id*="comment" i], [class*="comment" i]' };

// External hrefs linked inside each region, with the rel tokens every anchor to one there carries.
function regionRels($: CheerioAPI, page: URL, external: Set<string>): Record<string, Record<string, string[]>> {
    const regions: Record<string, Record<string, string[]>> = {};
    for (const element of $("a[href]")) {
        const href = resolve(String($(element).attr("href")), page);
        if (!external.has(href)) continue;
        const tokens = String($(element).attr("rel") ?? "")
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean);
        for (const [name, selector] of Object.entries(REGIONS)) {
            if ($(element).parents(selector).length === 0) continue;
            const region = (regions[name] ??= {});
            region[href] = (region[href] ?? tokens).filter((token) => tokens.includes(token));
        }
    }
    return regions;
}

// Every `<link>` in the head with the attributes it carries.
function headLinks($: CheerioAPI, page: URL): HtmlFacts["head"]["links"] {
    return $("head link[href]")
        .map((_, element) => {
            const link: HtmlFacts["head"]["links"][number] = { href: resolve(String($(element).attr("href")), page) };
            for (const key of LINK_KEYS) if ($(element).attr(key) !== undefined) link[key] = String($(element).attr(key));
            return link;
        })
        .get();
}

// Hrefs per rel token, over `<a>`, `<area>` and `<link>`.
function rels($: CheerioAPI, page: URL): HtmlFacts["rels"] {
    const found: Record<string, Set<string>> = {};
    for (const element of $("a[rel][href], area[rel][href], link[rel][href]")) {
        const href = resolve(String($(element).attr("href")), page);
        const tokens = String($(element).attr("rel")).toLowerCase().split(/\s+/);
        for (const token of tokens) if (token) (found[token] ??= new Set()).add(href);
    }
    return Object.fromEntries(Object.entries(found).map(([token, hrefs]) => [token, [...hrefs]]));
}

// Each JSON-LD block parsed; an unparsable one is `{ "@error": message }`.
function jsonld($: CheerioAPI): unknown[] {
    return $('script[type="application/ld+json"]')
        .map((_, element) => {
            try {
                return [JSON.parse($(element).text())];
            } catch (error) {
                return [{ "@error": error instanceof Error ? error.message : String(error) }];
            }
        })
        .get();
}

const CHARSET = /<meta\s[^>]*?charset\s*=\s*["']?\s*([^\s"';>]+)[^>]*>/i;

// The first `<meta>` declaring an encoding, with the byte offset where that element ends.
function charsetOf(body: string): HtmlFacts["charset"] {
    const match = CHARSET.exec(body);
    return match?.[1] ? { declared: match[1], offset: Buffer.byteLength(body.slice(0, match.index + match[0].length)) } : undefined;
}

// Visible words in `<main>`, else `<body>`, scripts and styles excluded.
function mainWords($: CheerioAPI): number {
    const root = $($("main").length > 0 ? "main" : "body")
        .first()
        .clone();
    root.find("script, style, template, noscript").remove();
    return root.text().split(/\s+/).filter(Boolean).length;
}

// A tag value with its whitespace runs collapsed to one space.
function collapsed(value: string | undefined): string | undefined {
    return value?.replaceAll(/\s+/g, " ").trim();
}

// The `twitter:*` tags X would read from their `og:*` counterpart anyway: same value once whitespace is collapsed.
export function twitterDuplicates(html: Pick<HtmlFacts, "meta" | "property">): Pick<HtmlFacts, "twitter-duplicates"> {
    const duplicates = ["title", "description", "image"].filter((key) => {
        const twitter = collapsed(html.meta[`twitter:${key}`] ?? html.property[`twitter:${key}`]);
        return twitter !== undefined && twitter === collapsed(html.property[`og:${key}`]);
    });
    return duplicates.length > 0 ? { "twitter-duplicates": duplicates.map((key) => `twitter:${key}`) } : {};
}

// Static HTML facts from the parsed document and its source; the http fetch mode is enough.
export function extractHtml($: CheerioAPI, body: string, page: URL, scope: Scope): HtmlFacts {
    const anchors = hrefs($, "a[href]", page).map((url) => url.href);
    const external = [...new Set(anchors.filter((href) => !isInScope(new URL(href), page, scope)))];
    return {
        lang: $("html").attr("lang"),
        dir: $("html").attr("dir"),
        charset: charsetOf(body),
        title: $("head > title").first().text().trim() || undefined,
        h1: $("h1")
            .map((_, element) => $(element).text().trim())
            .get(),
        canonical: $('link[rel="canonical"]').attr("href"),
        meta: firstAttribute($, "meta[name][content]", "name"),
        metas: metas($),
        "http-equiv": $("head meta[http-equiv][content]")
            .map((_, element) => ({ name: String($(element).attr("http-equiv")).toLowerCase(), content: String($(element).attr("content")) }))
            .get(),
        property: firstAttribute($, "meta[property][content]", "property"),
        head: { links: headLinks($, page) },
        hreflang: $("link[rel~='alternate'][hreflang][href]")
            .map((_, element) => ({ lang: String($(element).attr("hreflang")), href: resolve(String($(element).attr("href")), page) }))
            .get(),
        jsonld: jsonld($),
        scripts: $("script")
            .map((_, element) => {
                const source = $(element).attr("src");
                const type = $(element).attr("type");
                return { ...(source !== undefined && { src: resolve(source, page) }), ...(type !== undefined && { type }), async: $(element).is("[async]"), defer: $(element).is("[defer]"), head: $(element).closest("head").length > 0 };
            })
            .get(),
        links: {
            internal: [...new Set(anchors.filter((href) => isInScope(new URL(href), page, scope)))],
            external,
            nofollow: [...new Set(hrefs($, "a[href][rel~='nofollow']", page).map((url) => url.href))],
            sponsored: [...new Set(hrefs($, "a[href][rel~='sponsored']", page).map((url) => url.href))],
            ugc: [...new Set(hrefs($, "a[href][rel~='ugc']", page).map((url) => url.href))],
            rel: anchorRels($, page),
            regions: regionRels($, page, new Set(external)),
        },
        images: $("img")
            .map((_, element) => {
                const [alt, width, height, srcset, loading] = [$(element).attr("alt"), $(element).attr("width"), $(element).attr("height"), $(element).attr("srcset"), $(element).attr("loading")];
                const isInNoscript = $(element).closest("noscript").length > 0;
                return { src: String($(element).attr("src") ?? ""), ...(alt !== undefined && { alt }), ...(width !== undefined && { width }), ...(height !== undefined && { height }), ...(srcset !== undefined && { srcset }), ...(loading !== undefined && { loading }), ...(isInNoscript && { noscript: true as const }) };
            })
            .get(),
        rels: rels($, page),
        inputs: $("input")
            .map((_, element) => {
                const [autocomplete, inputmode] = [$(element).attr("autocomplete"), $(element).attr("inputmode")];
                return { type: String($(element).attr("type") ?? "text").toLowerCase(), ...(autocomplete !== undefined && { autocomplete }), ...(inputmode !== undefined && { inputmode }) };
            })
            .get(),
        text: mainWords($),
    };
}

// Entries by name: the served ones where the served HTML declares the name, the rendered ones where only a script adds it; a served value the render lacks is rewritten.
function byName<T>(served: T[], rendered: T[], nameOf: (entry: T) => string, tagOf: (name: string) => string, valueOf: (entry: T) => string, rewritten: Rewritten[]): T[] {
    const names = new Set(served.map((entry) => nameOf(entry)));
    for (const name of names) {
        const before = served.filter((entry) => nameOf(entry) === name).map((entry) => valueOf(entry));
        const after = rendered.filter((entry) => nameOf(entry) === name).map((entry) => valueOf(entry));
        if (before.some((value) => !after.includes(value)) && rewritten.every((entry) => entry.tag !== tagOf(name))) rewritten.push({ tag: tagOf(name), served: before, rendered: after });
    }
    return [...served, ...rendered.filter((entry) => !names.has(nameOf(entry)))];
}

// A value with its media query, as one comparable string.
const withMedia = (value: string, media: string | undefined): string => (media === undefined ? value : `${value} ${media}`);

// Rendered facts whose parse-time declarations come from the served HTML: meta, http-equiv, head links, og properties, canonical, hreflang and charset.
export function declaredHtml(served: HtmlFacts, rendered: HtmlFacts): HtmlFacts {
    const rewritten: Rewritten[] = [];
    const metas = byName(
        served.metas,
        rendered.metas,
        (meta) => meta.name,
        (name) => `<meta name="${name}">`,
        (meta) => withMedia(meta.content, meta.media),
        rewritten,
    );
    const equiv = byName(
        served["http-equiv"] ?? [],
        rendered["http-equiv"] ?? [],
        (meta) => meta.name,
        (name) => `<meta http-equiv="${name}">`,
        (meta) => meta.content,
        rewritten,
    );
    const canonical = byName(
        served.canonical === undefined ? [] : [served.canonical],
        rendered.canonical === undefined ? [] : [rendered.canonical],
        () => "canonical",
        () => '<link rel="canonical">',
        (href) => href,
        rewritten,
    );
    const links = byName(
        served.head.links,
        rendered.head.links,
        (link) => (link.rel ?? "").toLowerCase(),
        (relation) => `<link rel="${relation}">`,
        (link) => withMedia(link.href ?? "", link.media),
        rewritten,
    );
    const property = byName(
        Object.entries(served.property),
        Object.entries(rendered.property),
        ([name]) => name,
        (name) => `<meta property="${name}">`,
        ([, content]) => content,
        rewritten,
    );
    const hreflang = byName(
        served.hreflang,
        rendered.hreflang,
        (entry) => entry.lang,
        () => "",
        (entry) => entry.href,
        [],
    );
    const meta: Record<string, string> = {};
    for (const entry of metas) meta[entry.name] ??= entry.content;
    const { charset: _charset, canonical: _canonical, rewritten: _rewritten, ...kept } = rendered;
    return {
        ...kept,
        ...(served.charset && { charset: served.charset }),
        ...(canonical[0] !== undefined && { canonical: canonical[0] }),
        meta,
        metas,
        "http-equiv": equiv,
        property: Object.fromEntries(property),
        head: { links },
        hreflang,
        ...(rewritten.length > 0 && { rewritten }),
    };
}
