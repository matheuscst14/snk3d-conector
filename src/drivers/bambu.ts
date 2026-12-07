// SPDX-License-Identifier: AGPL-3.0-or-later
import mqtt from "mqtt";
import { fromBambu, type Status } from "../normalize";
import type { Driver, PrinterConfig } from "../types";

/**
 * Bambu Lab pela rede local (MQTT na porta 8883, usuário "bblp", senha = código de acesso LAN).
 * Precisa do "Modo LAN" ou do "Modo desenvolvedor" ligado na impressora (firmwares de 2025 em diante).
 */
export function bambu(cfg: PrinterConfig): Driver {
  let client: mqtt.MqttClient | null = null;
  let print: Record<string, unknown> = {};
  let lastMsg = 0;
  let error: string | null = "Conectando…";
  let timer: NodeJS.Timeout | null = null;
  const serial = (cfg.serial ?? "").trim().toUpperCase();
  const pushall = () =>
    client?.publish(`device/${serial}/request`, JSON.stringify({ pushing: { sequence_id: String(Date.now()), command: "pushall" } }));

  return {
    start() {
      client = mqtt.connect(`mqtts://${cfg.host.trim()}:${cfg.port ?? 8883}`, {
        username: "bblp",
        password: (cfg.accessCode ?? "").trim(),
        rejectUnauthorized: false, // a impressora usa certificado próprio
        reconnectPeriod: 10_000,
        connectTimeout: 8_000,
        clientId: `snk3d_${Math.random().toString(16).slice(2, 10)}`,
      });
      client.on("connect", () => {
        error = null;
        client?.subscribe(`device/${serial}/report`, () => pushall());
      });
      client.on("message", (_t, buf) => {
        try {
          const msg = JSON.parse(buf.toString()) as { print?: Record<string, unknown> };
          if (msg.print) { print = { ...print, ...msg.print }; lastMsg = Date.now(); }
        } catch { /* mensagem que não é JSON */ }
      });
      client.on("error", (e) => {
        error = /Not authorized|Bad username/i.test(e.message) ? "Código de acesso recusado: confira na tela da impressora." : e.message;
      });
      client.on("offline", () => { error = error ?? "Sem conexão com a impressora."; });
      // A impressora só manda o que mudou; um pushall de vez em quando mantém tudo completo.
      timer = setInterval(pushall, 5 * 60_000);
    },
    stop() {
      if (timer) clearInterval(timer);
      client?.end(true);
      client = null;
    },
    status(): Status {
      if (!lastMsg || Date.now() - lastMsg > 3 * 60_000 && !client?.connected) return { state: "offline", message: error ?? "Sem resposta" };
      return fromBambu(print);
    },
  };
}
