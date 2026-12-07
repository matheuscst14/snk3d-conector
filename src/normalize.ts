// SPDX-License-Identifier: AGPL-3.0-or-later
/** Converte o que cada marca de impressora manda para um status único do SNK3D. */

export type State = "idle" | "printing" | "paused" | "finished" | "error" | "offline";
export type Status = {
  state: State;
  progress?: number | null;
  remaining_min?: number | null;
  job_name?: string | null;
  layer?: number | null;
  total_layers?: number | null;
  nozzle?: number | null;
  bed?: number | null;
  message?: string | null;
};

type Obj = Record<string, unknown>;
const n = (v: unknown): number | null => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(x) ? x : null;
};
const s = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const o = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const pct = (v: number | null) => (v === null ? null : Math.max(0, Math.min(100, Math.round(v * 10) / 10)));
const stripExt = (name: string | null) => (name ? name.replace(/^.*[\\/]/, "").replace(/\.(gcode|bgcode|gco|3mf|gcode\.3mf|ctb|goo)$/i, "").replace(/\.gcode$/i, "") : null);

/** Bambu Lab (LAN, MQTT): objeto `print` acumulado das mensagens. */
export function fromBambu(p: Obj): Status {
  const g = String(p.gcode_state ?? "").toUpperCase();
  const state: State =
    ["RUNNING", "PREPARE", "SLICING"].includes(g) ? "printing"
    : g === "PAUSE" ? "paused"
    : g === "FINISH" ? "finished"
    : g === "FAILED" ? "error"
    : "idle";
  const active = state === "printing" || state === "paused";
  return {
    state,
    progress: active || state === "finished" ? pct(n(p.mc_percent)) : null,
    remaining_min: active ? n(p.mc_remaining_time) : null,
    job_name: stripExt(s(p.subtask_name) ?? s(p.gcode_file)),
    layer: n(p.layer_num),
    total_layers: n(p.total_layer_num),
    nozzle: n(p.nozzle_temper),
    bed: n(p.bed_temper),
    message: state === "error" && n(p.print_error) ? `Erro ${n(p.print_error)}` : null,
  };
}

/** Klipper / Moonraker (Creality K1/K2 com Moonraker, Elegoo Neptune 4, Sovol, Voron, Anycubic com Rinkhals). */
export function fromMoonraker(status: Obj): Status {
  const ps = o(status.print_stats);
  const info = o(ps.info);
  const raw = String(ps.state ?? "");
  const state: State =
    raw === "printing" ? "printing"
    : raw === "paused" ? "paused"
    : raw === "complete" ? "finished"
    : raw === "error" ? "error"
    : "idle";
  const progress = n(o(status.virtual_sdcard).progress) ?? n(o(status.display_status).progress);
  const dur = n(ps.print_duration);
  let remaining: number | null = null;
  if (state === "printing" && progress && progress > 0.01 && dur) remaining = Math.round((dur / progress - dur) / 60);
  return {
    state,
    progress: progress === null ? null : pct(progress * 100),
    remaining_min: remaining,
    job_name: stripExt(s(ps.filename)),
    layer: n(info.current_layer),
    total_layers: n(info.total_layer),
    nozzle: n(o(status.extruder).temperature),
    bed: n(o(status.heater_bed).temperature),
    message: raw === "error" ? s(ps.message) : raw === "cancelled" ? "Impressão cancelada" : null,
  };
}

/** PrusaLink (MK4, MK3.9, Core One, XL, MINI): GET /api/v1/status (+ nome do /api/v1/job). */
export function fromPrusaLink(st: Obj, jobName?: string | null): Status {
  const printer = o(st.printer);
  const job = o(st.job);
  const raw = String(printer.state ?? "").toUpperCase();
  const state: State =
    ["PRINTING", "BUSY"].includes(raw) && Object.keys(job).length ? "printing"
    : raw === "PAUSED" ? "paused"
    : raw === "FINISHED" ? "finished"
    : ["ERROR", "ATTENTION"].includes(raw) ? "error"
    : "idle";
  const left = n(job.time_remaining);
  return {
    state,
    progress: pct(n(job.progress)),
    remaining_min: left === null ? null : Math.round(left / 60),
    job_name: stripExt(jobName ?? null),
    nozzle: n(printer.temp_nozzle),
    bed: n(printer.temp_bed),
    message: raw === "ATTENTION" ? "A impressora pede atenção" : null,
  };
}

/** OctoPrint: GET /api/job + GET /api/printer. */
export function fromOctoPrint(job: Obj, printer: Obj | null): Status {
  const raw = String(job.state ?? "");
  const flags = o(o(printer?.state).flags);
  const state: State =
    flags.error || /error/i.test(raw) ? "error"
    : flags.paused || /paus/i.test(raw) ? "paused"
    : flags.printing || /printing|finishing/i.test(raw) ? "printing"
    : /offline|closed/i.test(raw) ? "offline"
    : "idle";
  const prog = o(job.progress);
  const left = n(prog.printTimeLeft);
  const temp = o(printer?.temperature);
  return {
    state,
    progress: pct(n(prog.completion)),
    remaining_min: left === null ? null : Math.round(left / 60),
    job_name: stripExt(s(o(o(job.job).file).display) ?? s(o(o(job.job).file).name)),
    nozzle: n(o(temp.tool0).actual),
    bed: n(o(temp.bed).actual),
    message: state === "error" ? s(job.error) ?? raw : null,
  };
}

/** Elegoo SDCP (Centauri Carbon e linha Saturn/Mars): mensagem com `Status`. */
export function fromElegoo(st: Obj): Status {
  const cur = Array.isArray(st.CurrentStatus) ? (st.CurrentStatus as unknown[]).map(Number) : [n(st.CurrentStatus) ?? 0];
  const pi = o(st.PrintInfo);
  const code = n(pi.Status) ?? 0;
  const busy = cur.some((c) => c !== 0);
  const state: State =
    [5, 6].includes(code) ? "paused"
    : code === 9 || code === 16 ? "finished"
    : busy && code !== 0 && code !== 8 ? "printing"
    : "idle";
  const layer = n(pi.CurrentLayer);
  const total = n(pi.TotalLayer);
  const progress = n(pi.Progress) ?? (layer !== null && total ? (layer / total) * 100 : null);
  const curT = n(pi.CurrentTicks);
  const totT = n(pi.TotalTicks);
  // Ticks vêm em segundos na Centauri Carbon e em milissegundos em firmwares mais antigos.
  const scale = totT !== null && totT > 1e6 ? 1000 : 1;
  const remaining = curT !== null && totT ? Math.max(0, Math.round((totT - curT) / scale / 60)) : null;
  return {
    state,
    progress: state === "idle" ? null : pct(progress),
    remaining_min: state === "printing" || state === "paused" ? remaining : null,
    job_name: stripExt(s(pi.Filename)),
    layer,
    total_layers: total,
    nozzle: n(st.TempOfNozzle),
    bed: n(st.TempOfHotbed),
    message: n(pi.ErrorNumber) ? `Erro ${n(pi.ErrorNumber)}` : null,
  };
}

/** Anycubic em LAN Mode (Kobra X, Kobra S1, Kobra 3): `info` + relatórios `print`/`tempature`. */
export function fromAnycubic(info: Obj, live: { print?: Obj; temp?: Obj }): Status {
  const proj = { ...o(info.project), ...(live.print && "progress" in live.print ? live.print : {}) };
  const temp = { ...o(info.temp), ...(live.temp ?? {}) };
  const ps = String(proj.state ?? "");
  const top = String(info.state ?? "");
  const pausedFlag = n(proj.pause) === 1;
  const state: State =
    ps === "paused" || ps === "pausing" || pausedFlag ? "paused"
    : ["printing", "preheating", "auto_leveling", "vibrating", "flow_calibrating", "resuming", "resumed", "updated"].includes(ps) ? "printing"
    : ps === "finished" ? "finished"
    : ps === "stoped" || ps === "stopping" ? "idle"
    : top === "busy" && Object.keys(proj).length ? "printing"
    : "idle";
  const active = state === "printing" || state === "paused";
  return {
    state,
    progress: active || state === "finished" ? pct(n(proj.progress)) : null,
    remaining_min: active ? n(proj.remain_time) : null,
    job_name: stripExt(s(proj.filename)),
    layer: n(proj.curr_layer),
    total_layers: n(proj.total_layers),
    nozzle: n(temp.curr_nozzle_temp),
    bed: n(temp.curr_hotbed_temp),
  };
}
