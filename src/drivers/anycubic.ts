// SPDX-License-Identifier: AGPL-3.0-or-later
/*
 * Anycubic em LAN Mode (Kobra X, Kobra S1/S1 Max, Kobra 3).
 * O aperto de mão local (GET /info → POST /ctrl assinado → AES-CBC) e os tópicos MQTT seguem o
 * protocolo documentado pelo projeto anycubic_ha_local (chrisfore/anycubic_ha_local, AGPL-3.0).
 * Ligue "LAN Mode" na tela da impressora (isso a tira da conta Anycubic na nuvem).
 */
import { createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import mqtt from "mqtt";
import selfsigned from "selfsigned";
import { fromAnycubic, type Status } from "../normalize";
import type { Driver, PrinterConfig } from "../types";

const INFO_PORT = 18910;
const PREFIX = "anycubic/anycubicCloud/v1";
const md5 = (s: string) => createHash("md5").update(s).digest("hex");
const rand = (alphabet: string, n: number) => Array.from(randomBytes(n), (b) => alphabet[b % alphabet.length]).join("");

export function signCtrl(token: string, ts: number, nonce: string) {
  return md5(md5(token.slice(0, 16)) + String(ts) + nonce);
}

export function decryptCtrl(infoB64: string, token: string, localToken: string): Record<string, unknown> {
  const key = Buffer.from(token.slice(16, 32));
  const iv = Buffer.alloc(16);
  Buffer.from(localToken).copy(iv, 0, 0, 16);
  const d = createDecipheriv("aes-128-cbc", key, iv);
  const out = Buffer.concat([d.update(Buffer.from(infoB64, "base64")), d.final()]);
  return JSON.parse(out.toString("utf8"));
}

type Session = { host: string; port: number; username: string; password: string; deviceId: string; modelId: string };

export async function handshake(host: string): Promise<Session> {
  const h = host.trim();
  const r = await fetch(`http://${h}:${INFO_PORT}/info`, { signal: AbortSignal.timeout(6000), redirect: "error" });
  const info = (await r.json()) as Record<string, unknown>;
  if (info.ctrlType === "cloud") throw new Error("A impressora está no modo nuvem. Ligue o LAN Mode na tela dela.");
  const token = info.token, ctrlUrl = info.ctrlInfoUrl, modelId = info.modelId;
  if (typeof token !== "string" || typeof ctrlUrl !== "string" || !modelId) throw new Error("Essa impressora não oferece a conexão LAN usada pelo Conector.");
  const ts = Date.now();
  const nonce = rand("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", 6);
  const did = rand("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 32);
  const qs = new URLSearchParams({ ts: String(ts), nonce, sign: signCtrl(token, ts, nonce), did }).toString();
  // Sempre no mesmo host informado (não segue endereço vindo da rede).
  const u = new URL(ctrlUrl);
  const path = u.pathname.startsWith("/") ? u.pathname : `/${u.pathname}`;
  const url = `http://${h}:${u.port || INFO_PORT}${path}?${u.search ? u.search.slice(1) + "&" : ""}${qs}`;
  const c = (await (await fetch(url, { method: "POST", signal: AbortSignal.timeout(6000), redirect: "error" })).json()) as { code?: number; message?: string; data?: { info?: string; token?: string } };
  if (c.code !== 200 || !c.data?.info || !c.data.token) throw new Error(`A impressora recusou a conexão${c.message ? `: ${String(c.message).slice(0, 80)}` : "."}`);
  const data = decryptCtrl(c.data.info, token, c.data.token);
  const m = String(data.broker ?? "").match(/^mqtts?:\/\/([^:/]+):(\d+)/);
  if (!m || typeof data.username !== "string" || typeof data.password !== "string" || typeof data.deviceId !== "string")
    throw new Error("Resposta inesperada da impressora.");
  return { host: h, port: Number(m[2]), username: data.username, password: data.password, deviceId: data.deviceId, modelId: String(modelId) };
}

let clientCert: { cert: string; key: string } | null = null;
function anycubicClientCert() {
  // Alguns modelos (ex.: Kobra X) pedem certificado de cliente; um autoassinado com O=AnyCubic é aceito.
  if (!clientCert) {
    const p = selfsigned.generate([{ name: "commonName", value: "snk3d-conector" }, { name: "organizationName", value: "AnyCubic" }], { days: 3650, keySize: 2048 });
    clientCert = { cert: p.cert, key: p.private };
  }
  return clientCert;
}

export function anycubic(cfg: PrinterConfig): Driver {
  let client: mqtt.MqttClient | null = null;
  let info: Record<string, unknown> = {};
  const live: { print?: Record<string, unknown>; temp?: Record<string, unknown> } = {};
  let lastAt = 0;
  let error: string | null = "Conectando…";
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  let retry: NodeJS.Timeout | null = null;
  let useCert = false;
  let session: Session | null = null;

  const query = (type: string) => {
    if (!client?.connected || !session) return;
    client.publish(`${PREFIX}/web/printer/${session.modelId}/${session.deviceId}/${type}`,
      JSON.stringify({ type, action: "query", timestamp: Date.now(), msgid: randomUUID(), data: null }));
  };

  const connect = async () => {
    if (stopped) return;
    try {
      session = await handshake(cfg.host);
      const s = session;
      const opts: mqtt.IClientOptions = {
        username: s.username, password: s.password, rejectUnauthorized: false,
        reconnectPeriod: 0, connectTimeout: 8000, clientId: `snk3d_${randomUUID().slice(0, 8)}`,
        ...(useCert ? anycubicClientCert() : {}),
      };
      // O broker é a própria impressora: conecta no host informado.
      client = mqtt.connect(`mqtts://${cfg.host.trim()}:${s.port}`, opts);
      client.on("connect", () => {
        error = null;
        client?.subscribe(`${PREFIX}/printer/public/${s.modelId}/${s.deviceId}/#`, () => { query("info"); query("tempature"); });
      });
      client.on("message", (topic, buf) => {
        let j: { data?: Record<string, unknown> | null };
        try { j = JSON.parse(buf.toString()); } catch { return; }
        const type = topic.split("/").slice(-2, -1)[0];
        if (!j.data || typeof j.data !== "object") return;
        lastAt = Date.now();
        if (type === "info") info = j.data;
        else if (type === "print" && "progress" in j.data) live.print = j.data;
        else if (type === "tempature") live.temp = j.data;
      });
      client.on("error", (e) => {
        error = e.message;
        if (!useCert && /certificate|handshake|alert/i.test(e.message)) useCert = true;
      });
      client.on("close", () => {
        client?.end(true);
        client = null;
        if (!stopped) retry = setTimeout(connect, 15_000); // credenciais podem mudar: refaz o aperto de mão
      });
    } catch (e) {
      error = e instanceof Error ? e.message : "Falha ao conectar";
      if (!stopped) retry = setTimeout(connect, 30_000);
    }
  };

  return {
    start() { stopped = false; void connect(); timer = setInterval(() => query("info"), 30_000); },
    stop() { stopped = true; if (timer) clearInterval(timer); if (retry) clearTimeout(retry); client?.end(true); },
    status(): Status {
      if (!lastAt || Date.now() - lastAt > 5 * 60_000) return { state: "offline", message: error ?? "Sem resposta" };
      return fromAnycubic(info, live);
    },
  };
}
