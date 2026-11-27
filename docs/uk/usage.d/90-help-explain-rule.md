<!--
SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
SPDX-License-Identifier: AGPL-3.0-only
-->

# spiderlint explain-rule

```console
$ spiderlint explain-rule --help
Usage: spiderlint explain-rule [options] <rule>
Show a rule’s facts, expectation and fix.

Output:
  --format <format>  human or json (default: human, env: SPIDERLINT_FORMAT)
  --output <path>    write to path instead of stdout, - for stdout
                     (default: stdout)

Options for every command, see spiderlint --help:
  --config, --site, --[no-]color, --[no-]progress, --log-level

Examples:
  Explain a rule before turning it on:
    spiderlint explain-rule html/theme-color-dark/missing
```
