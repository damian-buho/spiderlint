#!/usr/bin/env -S node --experimental-strip-types
// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { readFileSync } from "node:fs";
import { serve } from "@hono/node-server";
import { ConfigError } from "../config/index.ts";
import { environmentSettings } from "../config/environment.ts";
import { prepareBrowser } from "../crawl/browser.ts";
import { log } from "../logger.ts";
import { api } from "./api.ts";
import { checkClock } from "./clock.ts";
import { census, startExamples } from "./examples.ts";
import { connect, scanQueue } from "./queue.ts";
import { DEFAULT_PATH, watchSettings } from "./settings.ts";
import { startWorker } from "./worker.ts";
import { observeExamples, observeQueue, startTelemetry } from "../telemetry.ts";

const MODES = ["api", "worker", "all"];

// Downloads Chromium into the cache once, before the worker takes a job; a failure leaves browser scans failing, never the worker.
async function prepareWorkerBrowser(): Promise<void> {
    const { browserInstall = true } = environmentSettings(process.env);
    if (!browserInstall) {
        log.info({ browserInstall }, "browser not prepared");
        return;
    }
    try {
        await prepareBrowser("chromium");
        log.info({ browser: "chromium" }, "browser ready");
    } catch (error) {
        log.warn({ browser: "chromium", error: error instanceof Error ? error.message : String(error) }, "browser not ready, browser scans will fail");
    }
}

// Starts the API, the worker or both, per SPIDERLINT_MODE, until SIGTERM or SIGINT.
async function main(): Promise<void> {
    const mode = process.env.SPIDERLINT_MODE ?? "all";
    if (!MODES.includes(mode)) throw new ConfigError(`SPIDERLINT_MODE: invalid value ${mode} (expected: ${MODES.join("|")})`);
    const path = process.env.SPIDERLINT_SERVER_CONFIG ?? DEFAULT_PATH;
    const settings = watchSettings(path);
    const { redis: url, redisPasswordFile, listen, retention, workers, clockReferences } = settings.current();
    const password = redisPasswordFile ? readFileSync(redisPasswordFile, "utf8").trim() : undefined;
    log.info({ mode, path, listen, workers, redisPasswordFile }, "server starting");
    const telemetry = await startTelemetry("spiderlint");
    void checkClock(clockReferences);
    const closers: (() => Promise<unknown>)[] = [];
    if (mode !== "worker") {
        const redis = connect(url, password);
        const queue = scanQueue(redis, retention);
        observeQueue(async () => queue.getJobCounts("waiting", "active", "delayed", "prioritized"));
        observeExamples(async () => census({ redis, settings: settings.current }));
        const stopExamples = startExamples({ queue, redis, settings: settings.current });
        const server = serve({ fetch: api(queue, redis, settings.current).fetch, hostname: listen.host, port: listen.port }, (info) => log.info({ address: info.address, port: info.port }, "api listening"));
        closers.push(
            async () => stopExamples(),
            async () => new Promise((resolve) => server.close(resolve)),
            async () => queue.close(),
            async () => redis.quit(),
        );
    }
    if (mode !== "api") {
        await prepareWorkerBrowser();
        const redis = connect(url, password);
        const worker = startWorker(redis, workers, retention, settings.current);
        closers.push(
            async () => worker.close(),
            async () => redis.quit(),
        );
    }
    if (telemetry) closers.push(async () => telemetry.shutdown());
    const stop = async (signal: string) => {
        log.info({ signal, closers: closers.length }, "server stopping");
        settings.close();
        for (const close of closers) {
            try {
                await close();
            } catch (error) {
                log.warn({ error: String(error) }, "close failed");
            }
        }
        log.info({ signal }, "server stopped");
    };
    for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, (name) => void stop(name));
}

try {
    await main();
} catch (error) {
    log.fatal({ error: error instanceof Error ? error.message : String(error) }, "server not started");
    process.exitCode = error instanceof ConfigError ? 2 : 4;
}
