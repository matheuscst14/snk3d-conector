// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Status } from "./normalize";

export type Kind = "bambu" | "anycubic" | "moonraker" | "prusalink" | "octoprint" | "elegoo";

export type PrinterConfig = {
  id: string; // id local
  kind: Kind;
  name: string;
  host: string; // IP ou nome na rede
  port?: number;
  serial?: string; // Bambu: número de série
  accessCode?: string; // Bambu: código de acesso LAN
  apiKey?: string; // OctoPrint / PrusaLink (chave)
  user?: string; // PrusaLink (usuário, normalmente "maker")
  password?: string; // PrusaLink (senha)
  snkPrinterId?: string | null; // impressora no SNK3D
};

export type Driver = {
  start(): void;
  stop(): void;
  /** Último status conhecido (offline se perdeu contato). */
  status(): Status;
};

export const KIND_LABEL: Record<Kind, string> = {
  bambu: "Bambu Lab (LAN)",
  anycubic: "Anycubic (LAN Mode)",
  moonraker: "Klipper / Moonraker",
  prusalink: "Prusa (PrusaLink)",
  octoprint: "OctoPrint",
  elegoo: "Elegoo Centauri (SDCP)",
};
