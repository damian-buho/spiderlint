<!--
SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
SPDX-License-Identifier: AGPL-3.0-only
-->

[Español](es/CONFIGURATION.md) · [Українська](uk/CONFIGURATION.md)

# Configuration

## Project Configuration

### Environment variables

Change any of them with `--env NAME=value`; the default is what the image ships.

| Variable | Default |
| --- | --- |
| `NODE_ENV` | `production` |
| `NODE_OPTIONS` | `--enable-source-maps` |
| `SPIDERLINT_LOG_LEVEL` | `warn` |
| `SPIDERLINT_MODE` | `cli` |
