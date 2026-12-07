import { describe, expect, it } from "vitest";
import { fromAnycubic, fromBambu, fromElegoo, fromMoonraker, fromOctoPrint, fromPrusaLink } from "./normalize";

describe("normalizadores", () => {
  it("Bambu", () => {
    const st = fromBambu({ gcode_state: "RUNNING", mc_percent: 42, mc_remaining_time: 75, subtask_name: "Vaso.3mf", layer_num: 50, total_layer_num: 120, nozzle_temper: 219.6, bed_temper: 55 });
    expect(st).toMatchObject({ state: "printing", progress: 42, remaining_min: 75, job_name: "Vaso", layer: 50, nozzle: 219.6 });
    expect(fromBambu({ gcode_state: "FINISH", mc_percent: 100 }).state).toBe("finished");
    expect(fromBambu({ gcode_state: "IDLE" }).progress).toBeNull();
  });
  it("Moonraker", () => {
    const st = fromMoonraker({ print_stats: { state: "printing", filename: "pecas/chaveiro.gcode", print_duration: 1800, info: { current_layer: 10, total_layer: 40 } }, virtual_sdcard: { progress: 0.25 }, extruder: { temperature: 210 }, heater_bed: { temperature: 60 } });
    expect(st).toMatchObject({ state: "printing", progress: 25, remaining_min: 90, job_name: "chaveiro", layer: 10, bed: 60 });
    expect(fromMoonraker({ print_stats: { state: "complete" } }).state).toBe("finished");
    expect(fromMoonraker({ print_stats: { state: "cancelled" } }).message).toMatch(/cancelada/);
  });
  it("PrusaLink", () => {
    const st = fromPrusaLink({ printer: { state: "PRINTING", temp_nozzle: 215, temp_bed: 60 }, job: { id: 3, progress: 61, time_remaining: 1200 } }, "Suporte.bgcode");
    expect(st).toMatchObject({ state: "printing", progress: 61, remaining_min: 20, job_name: "Suporte" });
    expect(fromPrusaLink({ printer: { state: "IDLE" } }).state).toBe("idle");
  });
  it("OctoPrint", () => {
    const st = fromOctoPrint({ state: "Printing", job: { file: { name: "a.gcode" } }, progress: { completion: 12.345, printTimeLeft: 3600 } }, { state: { flags: { printing: true } }, temperature: { tool0: { actual: 200 }, bed: { actual: 50 } } });
    expect(st).toMatchObject({ state: "printing", progress: 12.3, remaining_min: 60, job_name: "a", nozzle: 200 });
    expect(fromOctoPrint({ state: "Offline" }, null).state).toBe("offline");
  });
  it("Elegoo SDCP", () => {
    const st = fromElegoo({ CurrentStatus: [1], PrintInfo: { Status: 13, CurrentLayer: 30, TotalLayer: 120, CurrentTicks: 600, TotalTicks: 3000, Filename: "Benchy.gcode" }, TempOfNozzle: 220, TempOfHotbed: 60 });
    expect(st).toMatchObject({ state: "printing", progress: 25, remaining_min: 40, job_name: "Benchy" });
    expect(fromElegoo({ CurrentStatus: [0], PrintInfo: { Status: 0 } }).state).toBe("idle");
    expect(fromElegoo({ CurrentStatus: [1], PrintInfo: { Status: 6 } }).state).toBe("paused");
  });
  it("Anycubic LAN", () => {
    const st = fromAnycubic({ state: "busy", project: { state: "printing", progress: 10, remain_time: 90, filename: "Enrolador.gcode", curr_layer: 5, total_layers: 200 }, temp: { curr_nozzle_temp: 210, curr_hotbed_temp: 60 } }, { print: { progress: 33, remain_time: 70 } });
    expect(st).toMatchObject({ state: "printing", progress: 33, remaining_min: 70, job_name: "Enrolador", nozzle: 210 });
    expect(fromAnycubic({ state: "free", project: { state: "stoped" } }, {}).state).toBe("idle");
    expect(fromAnycubic({ state: "busy", project: { state: "paused" } }, {}).state).toBe("paused");
  });
});
