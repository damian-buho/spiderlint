// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import type { Formatter, Plugin } from "../plugins/types.ts";
import { formatAgent } from "./agent.ts";
import { formatCheckstyle } from "./checkstyle.ts";
import { formatCsv } from "./csv.ts";
import { formatHtml } from "./html.ts";
import { formatHuman } from "./human.ts";
import { formatJson } from "./json.ts";
import { formatSarif } from "./sarif.ts";
import type { REPORT_FORMATS } from "./formats.ts";

// The bundled report formats.
export default {
    name: "report",
    formatters: { human: formatHuman, json: formatJson, sarif: formatSarif, checkstyle: formatCheckstyle, csv: formatCsv, html: formatHtml, agent: formatAgent } satisfies Record<(typeof REPORT_FORMATS)[number], Formatter>,
} satisfies Plugin;
