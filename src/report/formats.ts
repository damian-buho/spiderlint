// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

// The bundled report formats, named without loading their formatters.
export const REPORT_FORMATS = ["human", "json", "sarif", "checkstyle", "csv", "html", "agent"] as const;

// The formats a page collection renders in.
export const PAGE_FORMATS = ["yaml", "markdown"];
