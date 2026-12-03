// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { setTimeout as sleep } from "node:timers/promises";

// Polls `probe` until it yields a value, failing with `what` after `tries` attempts `every` ms apart.
export async function pollFor<T>(probe: () => T | undefined | Promise<T | undefined>, what: string, tries = 1200, every = 50): Promise<T> {
    for (let attempt = 1; attempt <= tries; attempt += 1) {
        const value = await probe();
        if (value !== undefined) return value;
        await sleep(every);
    }
    throw new Error(`${what} never appeared after ${tries} polls`);
}

// Whether a process with `pid` still exists.
export function isAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}
