<!--
SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
SPDX-License-Identifier: AGPL-3.0-only
pf-cli-managed: yes
-->

<!-- textlint-disable terminology,common-misspellings -->
[English](../../SECURITY.md) · [Українська](../uk/SECURITY.md)

# Política de seguridad

## Cómo informar de una vulnerabilidad

**No informes de vulnerabilidades de seguridad a través de incidencias, debates o solicitudes de cambio públicos.**

Hazlo escribiendo a **<damian.buho@proton.me>**.

Incluye toda la información que puedas de la siguiente lista; nos ayuda a clasificar y resolver el informe más rápido:

- El tipo de problema (p. ej. desbordamiento de búfer, inyección SQL, cross-site scripting)
- La versión o versiones afectadas
- El impacto del problema, incluido cómo podría explotarlo un atacante
- Instrucciones paso a paso para reproducir el problema
- La ubicación del código fuente afectado (etiqueta, rama, commit o URL directa)
- Las rutas completas de los archivos fuente relacionados con el problema
- Cualquier configuración necesaria para reproducir el problema
- Archivos de registro relevantes, si es posible
- Código de prueba de concepto o de explotación, si es posible

Procuramos acusar recibo de los informes en un plazo de 30 días y coordinar
la divulgación en cuanto exista una corrección.

## Cifrar un informe

Si quieres enviarnos un informe cifrado, sigue estos pasos.

Importa nuestra clave pública:

```sh
gpg --keyserver keys.openpgp.org --recv-keys B64C122EE16C3746
```

Verifica que la huella coincide antes de confiar en ella:

```sh
gpg --fingerprint B64C122EE16C3746
```

La salida debe mostrar:

```text
6F19 7084 3C9E 8406 AD70  0467 B64C 122E E16C 3746
```

Cifra tu mensaje para nosotros:

```sh
gpg --encrypt --armor --recipient B64C122EE16C3746 message.txt
```

## Programa de recompensas

Spiderlint no ofrece actualmente un programa de recompensas. Aun así
agradecemos los informes divulgados de forma responsable — consulta el canal de
contacto anterior.

## Vulnerabilidades reconocidas

Los siguientes hallazgos fueron revisados y se suprimen de forma intencionada
(la corrección depende de una versión posterior del proyecto base o el aviso no
aplica a este proyecto):

| ID | Motivo |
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

<!-- textlint-enable -->
