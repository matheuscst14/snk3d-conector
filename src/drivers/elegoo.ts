// SPDX-License-Identifier: AGPL-3.0-or-later
import dgram from "node:dgram";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import { fromElegoo, type Status } from "../normalize";
import type { Driver, PrinterConfig } from "../types";

/** Descobre o MainboardID mandando "M99999" para a porta UDP 3000. */
function discover(host: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket("udp4");
    const t = setTimeout(() => { sock.close(); reject(new Error("A impressora não respondeu na rede (UDP 3000).")); }, 4000);
    sock.on("message", (buf) => {
      try {
        const j = JSON.parse(buf.toString()) as { Data?: { MainboardID?: string; Attributes?: { MainboardID?: string } } };
        const id = j.Data?.MainboardID ?? j.Data?.Attributes?.MainboardID;
        if (id) { clearTimeout(t); sock.close(); resolve(id); }
      } catch { /* ignora */ }
    });
    sock.send("M99999", 3000, host);
  });
}

/** Elegoo pelo protocolo SDCP (WebSocket na porta 3030). Sem senha. */
export function elegoo(cfg: PrinterConfig): Driver {
  let ws: WebSocket | null = null;
  let mainboard = cfg.serial ?? "";
  let last: Record<string, unknown> | null = null;
  let lastAt = 0;
  let error: string | null = "Conectando…";
  let poll: NodeJS.Timeout | null = null;
  let retry: NodeJS.Timeout | null = null;
  let stopped = false;

  const ask = () => {
    if (ws?.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({
      Id: randomUUID().replace(/-/g, ""),
      Data: { Cmd: 0, Data: {}, RequestID: randomUUID().replace(/-/g, ""), MainboardID: mainboard, TimeStamp: Math.floor(Date.now() / 1000), From: 0 },
      Topic: `sdcp/request/${mainboard}`,
    }));
  };

  const connect = async () => {
    if (stopped) return;
    try {
      if (!mainboard) mainboard = await discover(cfg.host.trim());
      ws = new WebSocket(`ws://${cfg.host.trim()}:${cfg.port ?? 3030}/websocket`, { handshakeTimeout: 6000 });
      ws.on("open", () => { error = null; ask(); });
      ws.on("message", (buf) => {
        try {
          const j = JSON.parse(buf.toString()) as { Status?: Record<string, unknown>; Data?: { Status?: Record<string, unknown> } };
          const st = j.Status ?? j.Data?.Status;
          if (st) { last = { ...(last ?? {}), ...st }; lastAt = Date.now(); }
        } catch { /* ignora */ }
      });
      ws.on("close", () => { if (!stopped) retry = setTimeout(connect, 10_000); });
      ws.on("error", (e) => { error = e.message; });
    } catch (e) {
      error = e instanceof Error ? e.message : "Falha ao conectar";
      retry = setTimeout(connect, 15_000);
    }
  };

  return {
    start() { stopped = false; void connect(); poll = setInterval(ask, 10_000); },
    stop() { stopped = true; if (poll) clearInterval(poll); if (retry) clearTimeout(retry); ws?.close(); },
    status(): Status {
      if (!last || Date.now() - lastAt > 60_000) return { state: "offline", message: error ?? "Sem resposta" };
      return fromElegoo(last);
    },
  };
}
