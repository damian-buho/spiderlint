// SPDX-FileCopyrightText: 2026 Damián Búho <damian.buho@proton.me>
//
// SPDX-License-Identifier: AGPL-3.0-only

import { spawnSync } from "node:child_process";
import { constants, createSecureServer, type ServerHttp2Session } from "node:http2";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { AddressInfo, Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer, type TlsOptions } from "node:tls";

export interface TlsFixture {
    origin: string;
    close(): Promise<void>;
}

// A self-signed localhost certificate from `openssl` for the `algorithm` options, naming an OCSP responder when `isOcsp`; undefined where `openssl` is not on PATH.
export function certificate(isOcsp = false, algorithm = ["-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1"]): { key: Buffer; cert: Buffer } | undefined {
    const directory = mkdtempSync(path.join(tmpdir(), "spiderlint-tls-"));
    const [key, cert] = [path.join(directory, "key.pem"), path.join(directory, "cert.pem")];
    try {
        const made = spawnSync("openssl", ["req", "-x509", ...algorithm, "-nodes", "-days", "30", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1", ...(isOcsp ? ["-addext", "authorityInfoAccess=OCSP;URI:http://ocsp.test/"] : []), "-keyout", key, "-out", cert], { stdio: "ignore" });
        return made.status === 0 ? { key: readFileSync(key), cert: readFileSync(cert) } : undefined;
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}

// A TLS server speaking `alpn` within `versions`, stapling `ocsp` when given, closing each connection once it is up.
export async function serveTls(alpn = ["h2", "http/1.1"], versions: Pick<TlsOptions, "minVersion" | "maxVersion" | "ciphers" | "honorCipherOrder"> = {}, ocsp?: Buffer): Promise<TlsFixture | undefined> {
    const pair = certificate(ocsp !== undefined);
    if (!pair) return undefined;
    const fixture = { origin: "", close: async () => {} };
    const server = createServer({ ...pair, ...versions, ALPNProtocols: alpn }, (socket) => socket.end());
    if (ocsp) server.on("OCSPRequest", (_certificate: Buffer, _issuer: Buffer, callback: (error: Error | undefined, response: Buffer) => void) => callback(undefined, ocsp));
    const sockets = new Set<Socket>();
    server.on("connection", (socket: Socket) => {
        sockets.add(socket);
        socket.once("close", () => sockets.delete(socket));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    fixture.origin = `https://localhost:${(server.address() as AddressInfo).port}`;
    fixture.close = () =>
        new Promise((resolve) => {
            server.close(() => resolve());
            for (const socket of sockets) socket.destroy();
        });
    return fixture;
}

// An HTTP/2 server that resets every stream with INTERNAL_ERROR before answering, as some edges refuse a crawler.
export async function serveStreamReset(): Promise<TlsFixture | undefined> {
    const pair = certificate();
    if (!pair) return undefined;
    const server = createSecureServer({ ...pair, allowHTTP1: false });
    server.on("stream", (stream) => {
        stream.on("error", () => {});
        stream.close(constants.NGHTTP2_INTERNAL_ERROR);
    });
    const sessions = new Set<ServerHttp2Session>();
    server.on("session", (session: ServerHttp2Session) => {
        sessions.add(session);
        session.once("close", () => sessions.delete(session));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return {
        origin: `https://localhost:${(server.address() as AddressInfo).port}`,
        close: () =>
            new Promise((resolve) => {
                server.close(() => resolve());
                for (const session of sessions) session.destroy();
            }),
    };
}
