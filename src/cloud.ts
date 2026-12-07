// SPDX-License-Identifier: AGPL-3.0-or-later
import { arch, hostname, platform } from "node:os";
import type { Config } from "./config";
import type { Status } from "./normalize";
import type { Kind } from "./types";

export const VERSION = "0.1.0";

async function call<T>(cfg: Config, path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(cfg.api.replace(/\/+$/, "") + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}), ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) {
    const e = new Error(j.error ?? `SNK3D respondeu ${r.status}`) as Error & { status?: number };
    e.status = r.status;
    throw e;
  }
  return j;
}

export function pair(cfg: Config, code: string) {
  return call<{ token: string; org_name: string }>(cfg, "/api/conector/parear", {
    method: "POST",
    body: JSON.stringify({ code, platform: `${platform()}-${arch()} · ${hostname()}`.slice(0, 40), version: VERSION }),
  });
}

export function listPrinters(cfg: Config) {
  return call<{ org_name: string; printers: { id: string; name: string }[] }>(cfg, "/api/conector/impressoras");
}

export function pushStatus(cfg: Config, printers: (Status & { printer_id: string; kind: Kind })[]) {
  return call<{ ok: boolean; saved: number }>(cfg, "/api/conector/status", { method: "POST", body: JSON.stringify({ version: VERSION, printers }) });
}
