// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import type { PrinterConfig } from "./types";

export type Config = {
  api: string;
  token: string | null;
  orgName: string | null;
  printers: PrinterConfig[];
};

export function configDir() {
  if (process.env.SNK3D_CONECTOR_DIR) return process.env.SNK3D_CONECTOR_DIR;
  const p = platform();
  if (p === "win32") return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "SNK3D Conector");
  if (p === "darwin") return join(homedir(), "Library", "Application Support", "SNK3D Conector");
  return join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "snk3d-conector");
}

const file = () => join(configDir(), "config.json");
export const DEFAULT_API = process.env.SNK3D_API ?? "https://snk3d.vercel.app";

export function loadConfig(): Config {
  try {
    const c = JSON.parse(readFileSync(file(), "utf8")) as Partial<Config>;
    return { api: c.api || DEFAULT_API, token: c.token ?? null, orgName: c.orgName ?? null, printers: Array.isArray(c.printers) ? c.printers : [] };
  } catch {
    return { api: DEFAULT_API, token: null, orgName: null, printers: [] };
  }
}

/** Grava só neste computador (as senhas das impressoras nunca vão para a nuvem). */
export function saveConfig(c: Config) {
  mkdirSync(configDir(), { recursive: true });
  const tmp = file() + ".tmp";
  writeFileSync(tmp, JSON.stringify(c, null, 2), { mode: 0o600 });
  renameSync(tmp, file());
}
