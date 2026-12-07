// SPDX-License-Identifier: AGPL-3.0-or-later
import { createHash, randomBytes } from "node:crypto";
import { fromPrusaLink } from "../normalize";
import type { Driver, PrinterConfig } from "../types";
import { base, pollingDriver } from "./poll";

const md5 = (s: string) => createHash("md5").update(s).digest("hex");

/** GET com chave (X-Api-Key) ou HTTP Digest (usuário "maker" + senha da tela da impressora). */
async function prusaGet(url: string, cfg: PrinterConfig): Promise<unknown | null> {
  const headers: Record<string, string> = cfg.apiKey ? { "X-Api-Key": cfg.apiKey } : {};
  let r = await fetch(url, { headers, signal: AbortSignal.timeout(4000) });
  if (r.status === 401 && cfg.password) {
    const ch = r.headers.get("www-authenticate") ?? "";
    const get = (k: string) => ch.match(new RegExp(`${k}="([^"]*)"`))?.[1] ?? "";
    const realm = get("realm"), nonce = get("nonce"), qop = get("qop");
    const user = cfg.user || "maker";
    const path = new URL(url).pathname;
    const ha1 = md5(`${user}:${realm}:${cfg.password}`);
    const ha2 = md5(`GET:${path}`);
    const cnonce = randomBytes(8).toString("hex");
    const nc = "00000001";
    const response = qop ? md5(`${ha1}:${nonce}:${nc}:${cnonce}:auth:${ha2}`) : md5(`${ha1}:${nonce}:${ha2}`);
    const auth = `Digest username="${user}", realm="${realm}", nonce="${nonce}", uri="${path}", response="${response}"` + (qop ? `, qop=auth, nc=${nc}, cnonce="${cnonce}"` : "");
    r = await fetch(url, { headers: { Authorization: auth }, signal: AbortSignal.timeout(4000) });
  }
  if (r.status === 204) return null; // sem trabalho
  if (r.status === 401 || r.status === 403) throw new Error("A impressora recusou o acesso: confira usuário/senha ou a chave.");
  if (!r.ok) throw new Error(`A impressora respondeu ${r.status}.`);
  return r.json();
}

export function prusalink(cfg: PrinterConfig): Driver {
  const root = base(cfg.host, cfg.port, 80);
  return pollingDriver(async () => {
    const st = ((await prusaGet(`${root}/api/v1/status`, cfg)) ?? {}) as Record<string, unknown>;
    let name: string | null = null;
    if (st.job) {
      const job = (await prusaGet(`${root}/api/v1/job`, cfg).catch(() => null)) as { file?: { display_name?: string; name?: string } } | null;
      name = job?.file?.display_name ?? job?.file?.name ?? null;
    }
    return fromPrusaLink(st, name);
  });
}
