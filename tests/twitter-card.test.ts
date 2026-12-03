// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { twitterDuplicates } from "../src/facts/html.ts";

const OG = { "og:title": "Spiderlint  checks\nsites", "og:description": "Lints every page", "og:image": "https://site.test/og.png" };

describe("twitter card duplicates", () => {
    it("lists each twitter tag equal to its og counterpart once whitespace collapses, never twitter:card", () => {
        const meta = { "twitter:card": "summary_large_image", "twitter:title": "Spiderlint checks sites", "twitter:description": "Lints every page" };
        assert.deepEqual(twitterDuplicates({ meta, property: OG }), { "twitter-duplicates": ["twitter:title", "twitter:description"] });
    });

    it("reads a twitter tag written as property too", () => {
        assert.deepEqual(twitterDuplicates({ meta: {}, property: { ...OG, "twitter:image": "https://site.test/og.png" } }), { "twitter-duplicates": ["twitter:image"] });
    });

    it("gives nothing for differing tags, a twitter tag alone, or an og tag alone", () => {
        assert.deepEqual(twitterDuplicates({ meta: { "twitter:title": "Another title" }, property: OG }), {});
        assert.deepEqual(twitterDuplicates({ meta: { "twitter:title": "Alone" }, property: {} }), {});
        assert.deepEqual(twitterDuplicates({ meta: {}, property: OG }), {});
    });
});
