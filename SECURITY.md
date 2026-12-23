<!--
SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
SPDX-License-Identifier: AGPL-3.0-only
pf-cli-managed: yes
-->

[Español](docs/es/SECURITY.md) · [Українська](docs/uk/SECURITY.md)

# Security Policy

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public issues, discussions, or change requests.**

Report them by emailing **<damian.buho@proton.me>**.

Please include as much of the following as you can — it helps us triage and resolve the report faster:

- The type of issue (e.g. buffer overflow, SQL injection, cross-site scripting)
- Affected version(s)
- The impact of the issue, including how an attacker might exploit it
- Step-by-step instructions to reproduce the issue
- The location of the affected source code (tag, branch, commit, or direct URL)
- Full paths of the source file(s) related to the issue
- Any configuration required to reproduce the issue
- Relevant log files, if possible
- Proof-of-concept or exploit code, if possible

We aim to acknowledge reports within 30 days and to coordinate
disclosure once a fix is available.

## Encrypting a Report

If you would like to send us an encrypted report, follow these steps.

Import our public key:

```sh
gpg --keyserver keys.openpgp.org --recv-keys B64C122EE16C3746
```

Verify the fingerprint matches before you trust it:

```sh
gpg --fingerprint B64C122EE16C3746
```

The output must show:

```text
6F19 7084 3C9E 8406 AD70  0467 B64C 122E E16C 3746
```

Encrypt your message to us:

```sh
gpg --encrypt --armor --recipient B64C122EE16C3746 message.txt
```

## Bug Bounty

Spiderlint does not currently run a bug bounty programme. We still welcome
responsibly disclosed reports — see the contact channel above.

## Acknowledged Vulnerabilities

The following findings were reviewed and are intentionally suppressed (a fix
depends on an upstream release, or the advisory does not apply to this project):

| ID | Reason |
| --- | --- |
| [CVE-2026-33671](https://nvd.nist.gov/vuln/detail/CVE-2026-33671) | blocked by upstream |
| [CVE-2026-123158](https://nvd.nist.gov/vuln/detail/CVE-2026-123158) | not affected on Ubuntu, sshd on musl without PAM only (ubuntu.com/security/CVE-2026-123158) |
| [CVE-2026-127109](https://nvd.nist.gov/vuln/detail/CVE-2026-127109) | blocked by upstream |
| [CVE-2026-133245](https://nvd.nist.gov/vuln/detail/CVE-2026-133245) | blocked upstreamx |
| [CVE-2026-140118](https://nvd.nist.gov/vuln/detail/CVE-2026-140118) | blocked by upstream |
| [CVE-2026-140119](https://nvd.nist.gov/vuln/detail/CVE-2026-140119) | blocked by upstream |
| [CVE-2026-140229](https://nvd.nist.gov/vuln/detail/CVE-2026-140229) | blocked by upstream |
| [CVE-2026-140230](https://nvd.nist.gov/vuln/detail/CVE-2026-140230) | blocked by upstream |
| [CVE-2026-140231](https://nvd.nist.gov/vuln/detail/CVE-2026-140231) | blocked by upstream |
| [CVE-2026-140234](https://nvd.nist.gov/vuln/detail/CVE-2026-140234) | blocked by upstream |
| [CVE-2026-140235](https://nvd.nist.gov/vuln/detail/CVE-2026-140235) | blocked by upstream |
| [CVE-2026-140236](https://nvd.nist.gov/vuln/detail/CVE-2026-140236) | blocked by upstream |
| [CVE-2026-140238](https://nvd.nist.gov/vuln/detail/CVE-2026-140238) | blocked by upstream |
| [CVE-2026-140239](https://nvd.nist.gov/vuln/detail/CVE-2026-140239) | blocked by upstream |
| [CVE-2026-140240](https://nvd.nist.gov/vuln/detail/CVE-2026-140240) | blocked by upstream |
| [CVE-2026-140241](https://nvd.nist.gov/vuln/detail/CVE-2026-140241) | blocked by upstream |
| [CVE-2026-140242](https://nvd.nist.gov/vuln/detail/CVE-2026-140242) | blocked by upstream |
| [CVE-2026-140244](https://nvd.nist.gov/vuln/detail/CVE-2026-140244) | blocked by upstream |
| [CVE-2026-140245](https://nvd.nist.gov/vuln/detail/CVE-2026-140245) | blocked by upstream |
| [CVE-2026-140246](https://nvd.nist.gov/vuln/detail/CVE-2026-140246) | blocked by upstream |
| [CVE-2026-140247](https://nvd.nist.gov/vuln/detail/CVE-2026-140247) | blocked by upstream |
| [CVE-2026-140248](https://nvd.nist.gov/vuln/detail/CVE-2026-140248) | blocked by upstream |
| [CVE-2026-140249](https://nvd.nist.gov/vuln/detail/CVE-2026-140249) | blocked by upstream |
| [CVE-2026-140250](https://nvd.nist.gov/vuln/detail/CVE-2026-140250) | blocked by upstream |
| [CVE-2026-140251](https://nvd.nist.gov/vuln/detail/CVE-2026-140251) | blocked by upstream |
| [CVE-2026-140252](https://nvd.nist.gov/vuln/detail/CVE-2026-140252) | blocked by upstream |
| [CVE-2026-141399](https://nvd.nist.gov/vuln/detail/CVE-2026-141399) | blocked by upstream |
| [CVE-2026-141400](https://nvd.nist.gov/vuln/detail/CVE-2026-141400) | blocked by upstream |
| [CVE-2026-141401](https://nvd.nist.gov/vuln/detail/CVE-2026-141401) | blocked by upstream |
| [CVE-2026-145158](https://nvd.nist.gov/vuln/detail/CVE-2026-145158) | blocked by upstream |
| [CVE-2026-145164](https://nvd.nist.gov/vuln/detail/CVE-2026-145164) | blocked by upstream |
| [CVE-2026-145165](https://nvd.nist.gov/vuln/detail/CVE-2026-145165) | blocked by upstream |
| [CVE-2026-145166](https://nvd.nist.gov/vuln/detail/CVE-2026-145166) | blocked by upstream |
| [CVE-2026-145167](https://nvd.nist.gov/vuln/detail/CVE-2026-145167) | blocked by upstream |
| [CVE-2026-145168](https://nvd.nist.gov/vuln/detail/CVE-2026-145168) | blocked by upstream |
| [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942) | blocked by upstream |
| [GHSA-3wwj-8j6r-q339](https://github.com/advisories/GHSA-3wwj-8j6r-q339) | blocked by upstream |
| [GHSA-4pf9-5fpx-xmr6](https://github.com/advisories/GHSA-4pf9-5fpx-xmr6) | blocked by upstream |
| [GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4) | blocked by upstream |
| [GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj) | blocked by upstream |
| [GHSA-5qxq-cgm8-6j7r](https://github.com/advisories/GHSA-5qxq-cgm8-6j7r) | blocked by upstream |
| [GHSA-6wwr-g865-f46r](https://github.com/advisories/GHSA-6wwr-g865-f46r) | blocked by upstream |
| [GHSA-7c32-79xj-j3jp](https://github.com/advisories/GHSA-7c32-79xj-j3jp) | blocked by upstream |
| [GHSA-9hmx-4f52-v64x](https://github.com/advisories/GHSA-9hmx-4f52-v64x) | blocked by upstream |
| [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff) | blocked by upstream |
| [GHSA-25mm-r35j-6hgm](https://github.com/advisories/GHSA-25mm-r35j-6hgm) | blocked by upstream |
| [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf) | blocked by upstream |
| [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr) | blocked by upstream |
| [GHSA-72fp-85cc-g945](https://github.com/advisories/GHSA-72fp-85cc-g945) | blocked by upstream |
| [GHSA-98v3-7xjr-fg83](https://github.com/advisories/GHSA-98v3-7xjr-fg83) | blocked by upstream |
| [GHSA-343g-5v7x-x325](https://github.com/advisories/GHSA-343g-5v7x-x325) | blocked by upstream |
| [GHSA-9239-v992-p74f](https://github.com/advisories/GHSA-9239-v992-p74f) | blocked by upstream |
| [GHSA-c2c7-rcm5-vvqj](https://github.com/advisories/GHSA-c2c7-rcm5-vvqj) | blocked by upstream |
| [GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762) | blocked by upstream |
| [GHSA-fc4x-77cm-c82f](https://github.com/advisories/GHSA-fc4x-77cm-c82f) | blocked by upstream |
| [GHSA-ffhw-4r4q-5cwv](https://github.com/advisories/GHSA-ffhw-4r4q-5cwv) | blocked by upstream |
| [GHSA-gvrf-jx37-rjv5](https://github.com/advisories/GHSA-gvrf-jx37-rjv5) | blocked by upstream |
| [GHSA-hqgx-p3r3-2cfg](https://github.com/advisories/GHSA-hqgx-p3r3-2cfg) | blocked by upstream |
| [GHSA-jmj2-9c5q-vw73](https://github.com/advisories/GHSA-jmj2-9c5q-vw73) | blocked by upstream |
| [GHSA-mhqm-9wj8-w7r4](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) | blocked by upstream |
| [GHSA-mpg7-vg3p-wc3m](https://github.com/advisories/GHSA-mpg7-vg3p-wc3m) | blocked by upstream |
| [GHSA-ph3c-p786-j4rp](https://github.com/advisories/GHSA-ph3c-p786-j4rp) | blocked by upstream |
| [GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) | blocked by upstream |
| [GHSA-qv2w-fc3h-pm27](https://github.com/advisories/GHSA-qv2w-fc3h-pm27) | blocked by upstream |
| [GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w) | blocked by upstream |
| [GHSA-rgjp-p5j7-w36x](https://github.com/advisories/GHSA-rgjp-p5j7-w36x) | blocked by upstream |
| [GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84) | blocked upstream |
| [GHSA-wpwg-r92p-fjjh](https://github.com/advisories/GHSA-wpwg-r92p-fjjh) | blocked by upstream |
| [GHSA-xm6h-2993-3ch9](https://github.com/advisories/GHSA-xm6h-2993-3ch9) | blocked by upstream |
| [KSV-0021](https://avd.aquasec.com/misconfig/ksv-0021) | by design, generated charts run in group 0 so b19 images start under any uid |
| [KSV-0116](https://avd.aquasec.com/misconfig/ksv-0116) | by design, generated charts run in group 0 so b19 images start under any uid |
