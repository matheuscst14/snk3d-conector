// SPDX-License-Identifier: AGPL-3.0-or-later
import { fromMoonraker } from "../normalize";
import type { Driver, PrinterConfig } from "../types";
import { base, getJson, pollingDriver } from "./poll";

const Q = "print_stats&virtual_sdcard&display_status&extruder&heater_bed";

/** Klipper com Moonraker. Porta padrão 7125 (algumas máquinas usam 80 via Mainsail/Fluidd). */
export function moonraker(cfg: PrinterConfig): Driver {
  const url = `${base(cfg.host, cfg.port, 7125)}/printer/objects/query?${Q}`;
  const headers: Record<string, string> = cfg.apiKey ? { "X-Api-Key": cfg.apiKey } : {};
  return pollingDriver(async () => {
    const j = (await getJson(url, headers)) as { result?: { status?: Record<string, unknown> } };
    return fromMoonraker(j.result?.status ?? {});
  });
}
