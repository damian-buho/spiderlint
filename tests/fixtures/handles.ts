// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { writeSync } from "node:fs";
import { after } from "node:test";

// Seconds a test file may stay alive after its last test before its open handles fail it.
const GRACE_SECONDS = 60;

// An unref'd watchdog: it fires only while some leaked handle keeps the file's process running.
after(() => {
    setTimeout(() => {
        writeSync(2, `${process.argv[1]} still running ${GRACE_SECONDS} s after its tests, holding: ${process.getActiveResourcesInfo().join(", ")}\n`);
        process.kill(process.pid, "SIGKILL");
    }, GRACE_SECONDS * 1000).unref();
});
