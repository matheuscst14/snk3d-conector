// Gera o executável único do Conector (Node SEA) para o sistema atual.
import { execFileSync } from "node:child_process";
import { copyFileSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { platform, arch } from "node:os";

const win = platform() === "win32";
const mac = platform() === "darwin";
const out = `dist/snk3d-conector-${win ? "windows" : mac ? "mac" : "linux"}-${arch()}${win ? ".exe" : ""}`;
writeFileSync("dist/sea-config.json", JSON.stringify({ main: "dist/conector.cjs", output: "dist/sea-prep.blob", disableExperimentalSEAWarning: true }));
execFileSync(process.execPath, ["--experimental-sea-config", "dist/sea-config.json"], { stdio: "inherit" });
rmSync(out, { force: true });
copyFileSync(process.execPath, out);
if (mac) execFileSync("codesign", ["--remove-signature", out]);
const args = [out, "NODE_SEA_BLOB", "dist/sea-prep.blob", "--sentinel-fuse", "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2"];
if (mac) args.push("--macho-segment-name", "NODE_SEA");
execFileSync(process.execPath, ["node_modules/postject/dist/cli.js", ...args], { stdio: "inherit" });
if (mac) execFileSync("codesign", ["--sign", "-", out]);
if (!win) chmodSync(out, 0o755);
console.log("Gerado:", out);
