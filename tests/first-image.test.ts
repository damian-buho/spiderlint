// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { load } from "cheerio";
import { extractHtml, firstImageFacts } from "../src/facts/html.ts";
import type { HtmlImage } from "../src/facts/types.ts";

const page = new URL("https://site.test/posts/hello/");
const image = (patch: Partial<HtmlImage>): HtmlImage => ({ src: "/image.png", ...patch });

describe("first image selection", () => {
    it("skips chrome, tiny and vector images, and prefers the first image in main", () => {
        const selected = firstImageFacts([image({ src: "/icon.png", width: "16", height: "16", loading: "lazy", regions: ["header"] }), image({ src: "/vector.svg", loading: "lazy" }), image({ src: "/outside.png", loading: "lazy" }), image({ src: "/hero.png", width: "1200", height: "600", regions: ["main"] })], page);
        assert.equal(selected?.src, "/hero.png");
    });

    it("uses the first main image even when an eligible image precedes main", () => {
        const selected = firstImageFacts([image({ src: "/outside.png" }), image({ src: "/main.png", regions: ["main"] })], page);
        assert.equal(selected?.src, "/main.png");
    });

    it("falls back to the first eligible image when main has none", () => {
        const selected = firstImageFacts([image({ src: "/outside.png" }), image({ src: "/icon.png", width: "1", height: "1", regions: ["main"] })], page);
        assert.equal(selected?.src, "/outside.png");
    });

    it("returns no image when every image is a chrome icon", () => {
        assert.equal(firstImageFacts([image({ src: "/icon.svg", regions: ["footer"] })], page), undefined);
    });

    it("prefers the browser LCP image over static order", () => {
        const images = [image({ src: "/first.png" }), image({ src: "/hero.png", loading: "lazy" })];
        const selected = firstImageFacts(images, page, { src: "/hero.png" });
        assert.equal(selected?.src, "/hero.png");
    });

    it("matches a rendered currentSrc when the LCP element used srcset", () => {
        const images = [image({ src: "/fallback.png" }), image({ src: "/hero-400.png", srcset: "/hero-400.png 400w, /hero-800.png 800w" })];
        const selected = firstImageFacts(images, page, { currentSrc: "https://site.test/hero-800.png" });
        assert.equal(selected?.src, "/hero-400.png");
    });

    it("uses the LCP index among images the browser rendered", () => {
        const images = [image({ src: "/noscript.png", noscript: true }), image({ src: "/first.png" }), image({ src: "/hero.png", loading: "lazy" })];
        const selected = firstImageFacts(images, page, { index: 1 });
        assert.equal(selected?.src, "/hero.png");
    });

    it("keeps an in-content header hero instead of treating it as site chrome", () => {
        const selected = firstImageFacts([image({ src: "/hero.png", loading: "lazy", regions: ["header", "main"] })], page);
        assert.equal(selected?.src, "/hero.png");
    });

    it("does not enumerate images inside inert templates", () => {
        const $ = load(`<!doctype html><html><body><template><img src="/template.png"></template><main><img src="/hero.png"></main></body></html>`) as unknown as Parameters<typeof extractHtml>[0];
        const html = extractHtml($, "", page, "origin");
        assert.deepEqual(
            html.images.map((entry) => entry.src),
            ["/hero.png"],
        );
    });
});
