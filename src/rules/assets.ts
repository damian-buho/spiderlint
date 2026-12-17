// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { withUnit } from "../facts/labels.ts";
import type { Facts, ResourceFacts } from "../facts/types.ts";
import { log } from "../logger.ts";
import { inEnglish, said } from "./message.ts";
import type { Finding, Make } from "./types.ts";

// Slow 4G, the tier a rule runs at when no preset names one.
const DEFAULT_SPEED = 1_600_000;

// Milliseconds one file may take to transfer, the budget a preset or the owner sets.
const DEFAULT_BUDGET = 500;

interface WeightSettings {
    // Bits per second the tier moves.
    speed?: number;
    // Milliseconds a file may take.
    budget?: number;
}

type Kind = "script" | "style";

// A rule’s byte limit and the speed and budget it is derived from.
function budgetOf(settings: unknown = {}): { limit: number; speed: number; budget: number } {
    const { speed, budget } = settings as WeightSettings;
    const rate = typeof speed === "number" && speed > 0 ? speed : DEFAULT_SPEED;
    const time = typeof budget === "number" && budget >= 0 ? budget : DEFAULT_BUDGET;
    return { limit: Math.floor((rate * time) / 8000), speed: rate, budget: time };
}

// A speed as a reader writes it.
function moved(speed: number): string {
    if (speed >= 1_000_000_000) return `${speed / 1_000_000_000} Gbps`;
    return speed >= 1_000_000 ? `${speed / 1_000_000} Mbps` : `${speed / 1000} kbps`;
}

// The page’s distinct resources of `kind` over `limit`, heaviest first.
function heavy(page: Facts, kind: Kind, limit: number): ResourceFacts[] {
    const distinct = new Map((page.resources ?? []).filter((resource) => resource.kind === kind).map((resource) => [resource.url, resource]));
    return distinct
        .values()
        .filter((resource) => (resource.http?.size.body ?? 0) > limit)
        .toArray()
        .toSorted((a, b) => (b.http?.size.body ?? 0) - (a.http?.size.body ?? 0));
}

// A file’s transferred size as human output writes bytes.
const sized = (bytes: number): string => withUnit("http.size.body", bytes, inEnglish);

// One rule per kind: a page loading a script or style sheet over its weight limit.
function weightRule(id: string, kind: Kind, noun: string): Make {
    return (severity, settings) => {
        const { limit, speed, budget } = budgetOf(settings);
        return {
            meta: {
                id,
                severity,
                scope: "page",
                facts: ["resources"],
                docs: "https://web.dev/articles/performance-budgets-101",
                title: `A page loads a ${noun} over the weight limit`,
                rationale: `Every ${noun} a page loads is parsed and kept in memory, so one heavy file delays rendering and interaction for every visitor, most on a phone. The limit is ${budget} ms of transfer at ${moved(speed)}, ${sized(limit)}, and only files above it count. A preset picks the tier’s speed, and the owner may override \`expect.speed\` or \`expect.budget\` in a ruleset.`,
                fix: `Split the ${noun}, load part of it only where it is used, or compress and minify it until each file is below the weight limit.`,
            },
            check(page: Facts) {
                const over = heavy(page, kind, limit);
                log.debug({ rule: id, url: page.url.href, limit, over: over.length }, "asset weight judged");
                if (over.length === 0) return;
                const biggest = over[0]?.http?.size.body ?? 0;
                const finding: Finding = {
                    rule: id,
                    severity,
                    scope: "page",
                    url: page.url.href,
                    group: page.group,
                    ...said(`a page loads a ${noun} above the weight limit`),
                    data: { [page.url.href]: { size: { fact: "http.size.body", value: biggest }, limit: { fact: "http.size.body", value: limit } } },
                    locations: over.map((resource) => `${resource.url} ${sized(resource.http?.size.body ?? 0)} (limit ${sized(limit)})`),
                    value: biggest,
                };
                return [finding];
            },
        };
    };
}

export const assetsRules: Record<string, Make> = {
    "assets/script-weight/large": weightRule("assets/script-weight/large", "script", "script"),
    "assets/style-weight/large": weightRule("assets/style-weight/large", "style", "style sheet"),
};
