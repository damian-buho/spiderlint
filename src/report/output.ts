// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { closeSync, fchmodSync, fsyncSync, openSync, realpathSync, renameSync, rmSync, statSync, writeSync } from "node:fs";
import path from "node:path";
import { log } from "../logger.ts";

// A one-document output that could not be written; exit 7.
export class OutputError extends Error {}

// Kernel file systems that hold no ordinary files, by mount point.
const KERNEL: Record<string, string> = { "/proc": "proc", "/sys": "sysfs" };

// The plain words for a common error code and the fix for it, as systemlint gives them.
const EXPLAINED: Record<string, [string, (directory: string) => string]> = {
    ENOENT: ["it does not exist", (directory) => `Run mkdir -p ${directory}, or pick another path.`],
    EACCES: ["permission denied", () => "Pick a directory you can write, or run with sudo."],
    EPERM: ["permission denied", () => "Pick a directory you can write, or run with sudo."],
    EROFS: ["the file system is read-only", () => "Pick a path on a writable file system."],
    EISDIR: ["the name is a directory", () => "Name a file, or - for stdout."],
};

// Prints `text` for none or `-`, else writes it to `file` through a temporary sibling and a rename; a new file gets `mode`, a replaced one keeps its own.
export function emit(file: string | undefined, text: string, mode = 0o600): void {
    if (file === undefined || file === "-") {
        console.log(text);
        return;
    }
    const name = path.basename(file);
    const directory = path.dirname(file);
    const kept = keptMode(file);
    const temporary = path.join(directory, `.${name}.${process.pid}.tmp`);
    log.debug({ file, mode: (kept ?? mode).toString(8), isKept: kept !== undefined }, "output chosen");
    try {
        const descriptor = openSync(temporary, "wx", mode);
        try {
            if (kept !== undefined) fchmodSync(descriptor, kept);
            writeSync(descriptor, `${text}\n`);
            fsyncSync(descriptor);
        } finally {
            closeSync(descriptor);
        }
        renameSync(temporary, file);
    } catch (error) {
        rmSync(temporary, { force: true });
        throw new OutputError(explain(name, directory, error as NodeJS.ErrnoException));
    }
}

// The permission bits of the regular file at `file`, undefined when there is none.
function keptMode(file: string): number | undefined {
    try {
        const stats = statSync(file);
        return stats.isFile() ? stats.mode & 0o777 : undefined;
    } catch {
        return undefined;
    }
}

// `Can’t write NAME into DIRECTORY: what.` and the fix for a common kind.
function explain(name: string, directory: string, error: NodeJS.ErrnoException): string {
    let real = directory;
    try {
        real = realpathSync(directory);
    } catch {
        log.debug({ directory }, "output directory does not resolve");
    }
    const kernel = Object.entries(KERNEL).find(([mount]) => real === mount || real.startsWith(`${mount}/`));
    if (kernel) return `Can’t write ${name} into ${directory}: it is on ${kernel[1]}, a kernel file system that holds no ordinary files. Pick a directory on a regular file system.`;
    const [what, fix] = EXPLAINED[error.code ?? ""] ?? [error.message, () => ""];
    log.debug({ name, directory, code: error.code }, "output not written");
    return `Can’t write ${name} into ${directory}: ${what}.${fix(directory) ? ` ${fix(directory)}` : ""}`;
}
