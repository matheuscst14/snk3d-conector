// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * SNK3D Conector — roda num computador da oficina, conversa com as impressoras pela rede local
 * e manda o andamento das impressões para o SNK3D. Painel local em http://127.0.0.1:7878
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { exec } from "node:child_process";
import { randomUUID } from "node:crypto";
import { listPrinters, pair, pushStatus, VERSION } from "./cloud";
import { loadConfig, saveConfig, configDir } from "./config";
import { createDriver } from "./drivers";
import type { Driver, Kind, PrinterConfig } from "./types";
import { KIND_LABEL } from "./types";
import { PAGE } from "./ui";

const PORT = Number(process.env.SNK3D_CONECTOR_PORT ?? 7878);
const cfg = loadConfig();
const drivers = new Map<string, Driver>();
let snkPrinters: { id: string; name: string }[] = [];
let lastPush: { at: number; ok: boolean; msg: string } | null = null;

function startDriver(p: PrinterConfig) {
  drivers.get(p.id)?.stop();
  const d = createDriver(p);
  drivers.set(p.id, d);
  d.start();
}
cfg.printers.forEach(startDriver);

async function refreshSnk() {
  if (!cfg.token) return;
  try {
    const r = await listPrinters(cfg);
    snkPrinters = r.printers;
    if (r.org_name && r.org_name !== cfg.orgName) { cfg.orgName = r.org_name; saveConfig(cfg); }
  } catch (e) {
    if ((e as { status?: number }).status === 401) { cfg.token = null; saveConfig(cfg); }
  }
}

async function push() {
  if (!cfg.token) return;
  const list = cfg.printers
    .filter((p) => p.snkPrinterId)
    .map((p) => ({ printer_id: p.snkPrinterId!, kind: p.kind as Kind, ...(drivers.get(p.id)?.status() ?? { state: "offline" as const }) }));
  try {
    const r = await pushStatus(cfg, list);
    lastPush = { at: Date.now(), ok: true, msg: `${r.saved} impressora(s) enviada(s)` };
  } catch (e) {
    lastPush = { at: Date.now(), ok: false, msg: e instanceof Error ? e.message : "Falha ao enviar" };
    if ((e as { status?: number }).status === 401) { cfg.token = null; saveConfig(cfg); }
  }
}
setInterval(push, 10_000);
setInterval(refreshSnk, 5 * 60_000);
void refreshSnk();

// ---------- painel local ----------
const json = (res: ServerResponse, code: number, body: unknown) => {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};
const readBody = (req: IncomingMessage) =>
  new Promise<Record<string, unknown>>((resolve) => {
    let data = "";
    req.on("data", (c) => { data += c; if (data.length > 100_000) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch { resolve({}); } });
  });

const KINDS = Object.keys(KIND_LABEL) as Kind[];
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function publicPrinter(p: PrinterConfig) {
  const { accessCode, apiKey, password, ...rest } = p;
  return { ...rest, hasAccessCode: !!accessCode, hasApiKey: !!apiKey, hasPassword: !!password, status: drivers.get(p.id)?.status() ?? { state: "offline" } };
}

const server = createServer(async (req, res) => {
  const host = (req.headers.host ?? "").toLowerCase();
  // Só atende pelo próprio endereço local (protege contra sites tentando falar com o painel).
  if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return json(res, 403, { error: "host" });
  const url = new URL(req.url ?? "/", `http://${host}`);
  if (url.pathname === "/" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'" });
    return res.end(PAGE);
  }
  if (!url.pathname.startsWith("/api/")) return json(res, 404, { error: "não encontrado" });
  if (req.headers["x-snk3d"] !== "1") return json(res, 403, { error: "cabeçalho" });

  if (url.pathname === "/api/state" && req.method === "GET")
    return json(res, 200, { version: VERSION, paired: !!cfg.token, orgName: cfg.orgName, api: cfg.api, dir: configDir(), snkPrinters, printers: cfg.printers.map(publicPrinter), lastPush, kinds: KIND_LABEL });

  if (url.pathname === "/api/pair" && req.method === "POST") {
    const b = await readBody(req);
    try {
      const r = await pair(cfg, str(b.code, 20));
      cfg.token = r.token; cfg.orgName = r.org_name; saveConfig(cfg);
      await refreshSnk();
      return json(res, 200, { ok: true });
    } catch (e) { return json(res, 400, { error: e instanceof Error ? e.message : "Falha" }); }
  }
  if (url.pathname === "/api/unpair" && req.method === "POST") {
    cfg.token = null; cfg.orgName = null; snkPrinters = []; saveConfig(cfg);
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/api/printers" && req.method === "POST") {
    const b = await readBody(req);
    const kind = KINDS.includes(b.kind as Kind) ? (b.kind as Kind) : null;
    const hostName = str(b.host, 100);
    if (!kind || !hostName || !/^[\w.\-:[\]]+$/.test(hostName)) return json(res, 400, { error: "Escolha a marca e informe o IP da impressora." });
    const id = str(b.id, 40) || randomUUID();
    const old = cfg.printers.find((p) => p.id === id);
    const port = Number(b.port) > 0 && Number(b.port) < 65536 ? Number(b.port) : undefined;
    const p: PrinterConfig = {
      id, kind, host: hostName, port,
      name: str(b.name, 60) || KIND_LABEL[kind],
      serial: str(b.serial, 60) || undefined,
      user: str(b.user, 40) || undefined,
      accessCode: str(b.accessCode, 100) || old?.accessCode,
      apiKey: str(b.apiKey, 200) || old?.apiKey,
      password: str(b.password, 200) || old?.password,
      snkPrinterId: str(b.snkPrinterId, 40) || null,
    };
    cfg.printers = old ? cfg.printers.map((x) => (x.id === id ? p : x)) : [...cfg.printers, p];
    saveConfig(cfg);
    startDriver(p);
    return json(res, 200, { ok: true, id });
  }
  const del = url.pathname.match(/^\/api\/printers\/([\w-]+)$/);
  if (del && req.method === "DELETE") {
    drivers.get(del[1])?.stop();
    drivers.delete(del[1]);
    cfg.printers = cfg.printers.filter((p) => p.id !== del[1]);
    saveConfig(cfg);
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: "não encontrado" });
});

server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EADDRINUSE") {
    console.log(`O Conector já está aberto. Painel: http://127.0.0.1:${PORT}`);
    openBrowser();
    process.exit(0);
  }
  throw e;
});

function openBrowser() {
  if (process.env.SNK3D_NO_BROWSER) return;
  const u = `http://127.0.0.1:${PORT}`;
  const cmd = process.platform === "win32" ? `start "" "${u}"` : process.platform === "darwin" ? `open "${u}"` : `xdg-open "${u}"`;
  exec(cmd, () => {});
}

server.listen(PORT, "127.0.0.1", () => {
  console.log(`SNK3D Conector ${VERSION}`);
  console.log(`Painel: http://127.0.0.1:${PORT}  (deixe esta janela aberta)`);
  console.log(`Configuração em: ${configDir()}`);
  openBrowser();
});

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { drivers.forEach((d) => d.stop()); process.exit(0); });
