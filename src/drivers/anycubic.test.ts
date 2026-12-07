import { createCipheriv } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptCtrl, signCtrl } from "./anycubic";

describe("Anycubic LAN", () => {
  it("assina como md5(md5(token[:16]) + ts + nonce)", () => {
    expect(signCtrl("0123456789abcdefXXXXXXXXXXXXXXXX", 1000, "abc")).toMatch(/^[0-9a-f]{32}$/);
    expect(signCtrl("0123456789abcdefAAAA", 1, "n")).toBe(signCtrl("0123456789abcdefBBBB", 1, "n"));
  });
  it("abre a resposta cifrada", () => {
    const token = "0123456789abcdef" + "KKKKKKKKKKKKKKKK";
    const local = "IVIVIVIVIVIVIVIV";
    const c = createCipheriv("aes-128-cbc", Buffer.from(token.slice(16, 32)), Buffer.from(local));
    const enc = Buffer.concat([c.update(JSON.stringify({ broker: "mqtts://1.2.3.4:9883", username: "u", password: "p", deviceId: "d" })), c.final()]).toString("base64");
    expect(decryptCtrl(enc, token, local)).toMatchObject({ username: "u", deviceId: "d" });
  });
});
