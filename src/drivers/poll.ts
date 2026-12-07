// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Status } from "../normalize";
import type { Driver } from "../types";

/** Driver que consulta a impressora por HTTP a cada `everyMs`. */
export function pollingDriver(read: () => Promise<Status>, everyMs = 5000): Driver {
  let last: Status = { state: "offline", message: "Conectando…" };
  let timer: NodeJS.Timeout | null = null;
  let fails = 0;
  const tick = async () => {
    try {
      last = await read();
      fails = 0;
    } catch (e) {
      fails++;
      if (fails >= 2) last = { state: "offline", message: e instanceof Error ? e.message.slice(0, 160) : "Sem resposta" };
    }
  };
  return {
    start() { void tick(); timer = setInterval(tick, everyMs); },
    stop() { if (timer) clearInterval(timer); timer = null; },
    status: () => last,
  };
}

export async function getJson(url: string, headers: Record<string, string> = {}, timeoutMs = 4000): Promise<unknown> {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (r.status === 401 || r.status === 403) throw new Error("A impressora recusou o acesso: confira a chave/senha.");
  if (!r.ok) throw new Error(`A impressora respondeu ${r.status}.`);
  return r.json();
}

export const base = (host: string, port?: number, def = 80) => {
  const h = host.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return /:\d+$/.test(h) ? `http://${h}` : `http://${h}${port && port !== def ? `:${port}` : def !== 80 ? `:${def}` : ""}`;
};
