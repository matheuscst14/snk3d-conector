// SPDX-License-Identifier: AGPL-3.0-or-later
import { fromOctoPrint } from "../normalize";
import type { Driver, PrinterConfig } from "../types";
import { base, getJson, pollingDriver } from "./poll";

export function octoprint(cfg: PrinterConfig): Driver {
  const root = base(cfg.host, cfg.port, 80);
  const headers = { "X-Api-Key": cfg.apiKey ?? "" };
  return pollingDriver(async () => {
    const job = (await getJson(`${root}/api/job`, headers)) as Record<string, unknown>;
    // /api/printer responde 409 quando a impressora não está conectada ao OctoPrint.
    const printer = (await getJson(`${root}/api/printer`, headers).catch(() => null)) as Record<string, unknown> | null;
    return fromOctoPrint(job, printer);
  });
}
