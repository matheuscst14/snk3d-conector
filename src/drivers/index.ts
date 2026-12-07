// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Driver, PrinterConfig } from "../types";
import { anycubic } from "./anycubic";
import { bambu } from "./bambu";
import { elegoo } from "./elegoo";
import { moonraker } from "./moonraker";
import { octoprint } from "./octoprint";
import { prusalink } from "./prusalink";

export function createDriver(cfg: PrinterConfig): Driver {
  switch (cfg.kind) {
    case "bambu": return bambu(cfg);
    case "anycubic": return anycubic(cfg);
    case "moonraker": return moonraker(cfg);
    case "prusalink": return prusalink(cfg);
    case "octoprint": return octoprint(cfg);
    case "elegoo": return elegoo(cfg);
  }
}
